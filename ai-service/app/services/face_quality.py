import numpy as np
import logging
from app.config import config

logger = logging.getLogger(__name__)

class FaceQualityChecker:
    @staticmethod
    def validate_quality(face, image: np.ndarray = None) -> bool:
        """
        Validates the quality of a face using pure InsightFace metrics (det_score, bbox size, pose).
        Returns True if the face meets InsightFace quality standards, False otherwise.
        """
        try:
            # 1. InsightFace Detection Score Validation
            if face.det_score < config.MIN_DETECTION_SCORE:
                logger.warning(f"Face rejected by InsightFace: Low detection score ({face.det_score:.2f} < {config.MIN_DETECTION_SCORE})")
                return False

            # 2. InsightFace Bounding Box Size Validation
            bbox = face.bbox.astype(int)
            w = bbox[2] - bbox[0]
            h = bbox[3] - bbox[1]
            if w < config.MIN_FACE_SIZE or h < config.MIN_FACE_SIZE:
                logger.warning(f"Face rejected by InsightFace: Bounding box too small ({w}x{h} < {config.MIN_FACE_SIZE}x{config.MIN_FACE_SIZE})")
                return False

            # 3. InsightFace Head Pose Validation (Yaw / Pitch / Roll)
            if hasattr(face, 'pose') and face.pose is not None:
                pitch, yaw, roll = face.pose
                if abs(yaw) > 45 or abs(pitch) > 45 or abs(roll) > 45:
                    logger.warning(f"Face rejected by InsightFace: Pose limit exceeded (yaw:{yaw:.1f}, pitch:{pitch:.1f}, roll:{roll:.1f})")
                    return False

            return True

        except Exception as e:
            logger.error(f"Error during InsightFace quality validation: {str(e)}")
            return False
