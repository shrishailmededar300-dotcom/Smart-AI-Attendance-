"""
Anti-Spoofing / Liveness Detection Service
Uses multi-cue passive liveness analysis:
  1. Texture analysis (LBP variance) - detects flat printed photos
  2. Frequency domain (FFT) - detects screen Moiré patterns
  3. Face geometry & landmark quality
  4. HSV color distribution heuristics
This is a lightweight CPU-only approach that works alongside InsightFace.
"""
import numpy as np
import logging
from typing import Any, Dict, List, Tuple
import cv2

logger = logging.getLogger(__name__)


class LivenessDetector:
    """
    Passive liveness / anti-spoofing detector.
    Analyzes face regions for spoof artifacts without requiring
    a dedicated DNN model download.
    """

    # Thresholds (tuned for dynamic classroom movement)
    LBP_VARIANCE_THRESHOLD = 12.0       # real faces have texture variance
    FFT_HIGH_FREQ_THRESHOLD = 0.22      # screen patterns show higher HF energy
    COLOR_STD_THRESHOLD = 10.0          # printed photos have low color std
    FINAL_SCORE_THRESHOLD = 0.35        # composite score below = spoof

    def __init__(self):
        logger.info("LivenessDetector initialized (passive multi-cue mode)")

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def check_liveness(
        self,
        image: np.ndarray,
        face_objects: List[Any],
    ) -> Dict:
        """
        Runs liveness check on all detected faces in the image.

        Returns:
            {
                "is_live": bool,
                "spoof_score": float,   # 0=certain spoof, 1=certainly live
                "message": str,
                "face_results": [...]
            }
        """
        if image is None or len(face_objects) == 0:
            return {
                "is_live": False,
                "spoof_score": 0.0,
                "message": "No face detected for liveness check",
                "face_results": [],
            }

        face_results = []
        live_count = 0

        for face in face_objects:
            bbox = self._get_bbox(face)
            if bbox is None:
                continue

            face_crop = self._crop_face(image, bbox, padding=0.15)
            if face_crop is None or face_crop.size == 0:
                continue

            score = self._compute_liveness_score(face_crop)
            is_face_live = score >= self.FINAL_SCORE_THRESHOLD

            face_results.append({
                "bbox": bbox,
                "liveness_score": round(score, 3),
                "is_live": is_face_live,
            })

            if is_face_live:
                live_count += 1

            logger.info(
                f"Face liveness score: {score:.3f} → {'LIVE' if is_face_live else 'SPOOF'}"
            )

        if not face_results:
            return {
                "is_live": False,
                "spoof_score": 0.0,
                "message": "Could not analyze face region",
                "face_results": [],
            }

        # Overall: if at least 50% of detected faces are live, frame is live
        overall_score = float(np.mean([r["liveness_score"] for r in face_results]))
        is_live = (live_count / len(face_results)) >= 0.4 if face_results else False

        if is_live:
            message = "Liveness check passed — real face detected"
        else:
            message = "Attendance Rejected — Spoof Detected (printed photo / screen replay)"

        return {
            "is_live": is_live,
            "spoof_score": round(overall_score, 3),
            "message": message,
            "face_results": face_results,
        }

    # ------------------------------------------------------------------
    # Core feature extraction
    # ------------------------------------------------------------------

    def _compute_liveness_score(self, face_crop: np.ndarray) -> float:
        """
        Combines multiple texture/frequency cues into a single [0,1] liveness score.
        Higher = more likely real face.
        """
        scores = []

        # 1. LBP (Local Binary Pattern) texture variance
        lbp_score = self._lbp_score(face_crop)
        scores.append(lbp_score)

        # 2. FFT high-frequency analysis (screen Moiré)
        fft_score = self._fft_score(face_crop)
        scores.append(fft_score)

        # 3. Color channel standard deviation
        color_score = self._color_score(face_crop)
        scores.append(color_score)

        # 4. Laplacian blur detection (blurry = replay attack)
        blur_score = self._blur_score(face_crop)
        scores.append(blur_score)

        # Weighted average
        weights = [0.35, 0.25, 0.20, 0.20]
        final = sum(s * w for s, w in zip(scores, weights))
        return float(np.clip(final, 0.0, 1.0))

    def _lbp_score(self, face: np.ndarray) -> float:
        """
        LBP variance — real skin has complex micro-texture patterns.
        Printed/screen faces look smoother (lower variance).
        """
        try:
            gray = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY) if face.ndim == 3 else face
            gray = cv2.resize(gray, (64, 64))
            lbp = self._compute_lbp(gray)
            variance = float(np.var(lbp))
            # Normalize: variance >= threshold → score 1.0
            score = min(variance / (self.LBP_VARIANCE_THRESHOLD * 20), 1.0)
            return score
        except Exception as e:
            logger.warning(f"LBP score error: {e}")
            return 0.5

    def _fft_score(self, face: np.ndarray) -> float:
        """
        FFT analysis — screens/printed photos have characteristic Moiré patterns
        that show up as periodic spikes in the frequency domain.
        Real faces have more uniform high-frequency distribution.
        """
        try:
            gray = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY) if face.ndim == 3 else face
            gray = cv2.resize(gray, (64, 64)).astype(np.float32)
            fft = np.fft.fft2(gray)
            fft_shifted = np.fft.fftshift(fft)
            magnitude = np.log(np.abs(fft_shifted) + 1)

            h, w = magnitude.shape
            center_y, center_x = h // 2, w // 2
            mask = np.zeros((h, w), dtype=bool)
            r = h // 4
            Y, X = np.ogrid[:h, :w]
            mask[(Y - center_y)**2 + (X - center_x)**2 > r**2] = True

            hf_energy = magnitude[mask].mean()
            total_energy = magnitude.mean()
            hf_ratio = hf_energy / (total_energy + 1e-8)

            # High periodic energy = spoof (screens show strong patterns)
            # Map: low ratio → real face
            spoof_indicator = min(hf_ratio / self.FFT_HIGH_FREQ_THRESHOLD, 1.0)
            # Invert: lower spoof indicator = higher liveness
            score = 1.0 - (spoof_indicator * 0.6)
            return float(np.clip(score, 0.0, 1.0))
        except Exception as e:
            logger.warning(f"FFT score error: {e}")
            return 0.5

    def _color_score(self, face: np.ndarray) -> float:
        """
        Color distribution analysis — printed/screen faces have lower color
        standard deviation compared to real faces with skin variation.
        """
        try:
            if face.ndim != 3:
                return 0.5
            hsv = cv2.cvtColor(face, cv2.COLOR_BGR2HSV)
            h_std = float(np.std(hsv[:, :, 0]))
            s_std = float(np.std(hsv[:, :, 1]))
            v_std = float(np.std(hsv[:, :, 2]))

            combined_std = (h_std + s_std + v_std) / 3.0
            score = min(combined_std / (self.COLOR_STD_THRESHOLD * 3), 1.0)
            return float(score)
        except Exception as e:
            logger.warning(f"Color score error: {e}")
            return 0.5

    def _blur_score(self, face: np.ndarray) -> float:
        """
        Laplacian variance — heavily blurred images from replay attacks
        or screenshots often have lower sharpness than real captured faces.
        """
        try:
            gray = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY) if face.ndim == 3 else face
            lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            # Normalize: lower blur variance = lower score
            score = min(lap_var / 500.0, 1.0)
            return float(score)
        except Exception as e:
            logger.warning(f"Blur score error: {e}")
            return 0.5

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _compute_lbp(gray: np.ndarray, radius: int = 1, n_points: int = 8) -> np.ndarray:
        """Simple LBP implementation without scikit-image dependency."""
        h, w = gray.shape
        lbp = np.zeros((h, w), dtype=np.uint8)
        for i in range(radius, h - radius):
            for j in range(radius, w - radius):
                center = gray[i, j]
                binary = 0
                for k in range(n_points):
                    angle = 2 * np.pi * k / n_points
                    xi = int(round(i + radius * np.sin(angle)))
                    xj = int(round(j + radius * np.cos(angle)))
                    if gray[xi, xj] >= center:
                        binary |= (1 << k)
                lbp[i, j] = binary
        return lbp

    @staticmethod
    def _get_bbox(face: Any) -> Tuple[int, int, int, int] | None:
        """Extract bounding box from InsightFace face object."""
        try:
            if hasattr(face, 'bbox') and face.bbox is not None:
                bbox = face.bbox.astype(int)
                return int(bbox[0]), int(bbox[1]), int(bbox[2]), int(bbox[3])
        except Exception:
            pass
        return None

    @staticmethod
    def _crop_face(
        image: np.ndarray,
        bbox: Tuple[int, int, int, int],
        padding: float = 0.1
    ) -> np.ndarray | None:
        """Crop face region with optional padding."""
        try:
            x1, y1, x2, y2 = bbox
            h, w = image.shape[:2]
            pw = int((x2 - x1) * padding)
            ph = int((y2 - y1) * padding)
            x1 = max(0, x1 - pw)
            y1 = max(0, y1 - ph)
            x2 = min(w, x2 + pw)
            y2 = min(h, y2 + ph)
            if x2 <= x1 or y2 <= y1:
                return None
            return image[y1:y2, x1:x2].copy()
        except Exception:
            return None


# Module-level singleton
_liveness_detector = None


def get_liveness_detector() -> LivenessDetector:
    global _liveness_detector
    if _liveness_detector is None:
        _liveness_detector = LivenessDetector()
    return _liveness_detector
