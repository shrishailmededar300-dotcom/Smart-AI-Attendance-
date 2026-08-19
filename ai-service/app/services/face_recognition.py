import numpy as np
import logging
from typing import List, Dict, Optional, Any
from app.config import config
from app.services.embedding_cache import get_embedding_cache

logger = logging.getLogger(__name__)

def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Vectorized cosine similarity for normalized embeddings."""
    # Since embeddings from ArcFace (normed_embedding) are already normalized, 
    # a dot product is sufficient and highly optimized.
    # We still check norms as a fallback.
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b))

class FaceRecognizer:
    def __init__(self, threshold: float = None):
        self.threshold = threshold if threshold is not None else config.SIMILARITY_THRESHOLD
        self.cache = get_embedding_cache()

    def register_embeddings(self, face_objects: List[Any]) -> List[List[float]]:
        """
        Extracts 512-D normalized embeddings from InsightFace Face objects.
        """
        embeddings = []
        for face in face_objects:
            if hasattr(face, 'normed_embedding') and face.normed_embedding is not None:
                emb = face.normed_embedding
                # ArcFace buffalo_l returns 512-D embeddings
                embeddings.append(emb.tolist())
            else:
                logger.error("Face object does not contain a normed_embedding.")
                
        # Trigger cache refresh in background since a new student was registered
        import threading
        threading.Thread(target=self.cache.refresh_cache, args=(True,)).start()
        
        return embeddings

    def check_duplicate_face(
        self,
        new_embeddings: List[List[float]],
        exclude_student_id: Optional[str] = None,
        threshold: float = 0.50,
    ) -> Optional[Dict]:
        """
        Compares new face embeddings against all registered embeddings in cache.
        Returns matching student dict if similarity >= threshold (duplicate detected), else None.
        """
        matrix, index_to_student = self.cache.get_vectorized_data()
        if matrix.shape[0] == 0:
            return None

        # Filter out current student if updating
        valid_indices = []
        for idx, stu in enumerate(index_to_student):
            if exclude_student_id and str(stu.get('studentId')) == str(exclude_student_id):
                continue
            valid_indices.append(idx)

        if not valid_indices:
            return None

        sub_matrix = matrix[valid_indices]
        sub_students = [index_to_student[i] for i in valid_indices]

        for emb in new_embeddings:
            emb_arr = np.array(emb, dtype=np.float32)
            norm = np.linalg.norm(emb_arr)
            if norm > 0:
                emb_arr = emb_arr / norm

            scores = np.dot(sub_matrix, emb_arr)
            best_idx = np.argmax(scores)
            best_score = float(scores[best_idx])

            if best_score >= threshold:
                matched_stu = sub_students[best_idx]
                return {
                    'studentId': matched_stu['studentId'],
                    'name': matched_stu.get('name', 'Unknown'),
                    'usn': matched_stu.get('usn', ''),
                    'similarity': best_score,
                    'confidence': round(best_score * 100, 2),
                }

        return None

    def match_face(
        self,
        face_embedding: np.ndarray,
        embeddings_matrix: np.ndarray,
        index_to_student: list,
    ) -> Optional[Dict]:
        if embeddings_matrix.shape[0] == 0:
            return None
            
        # Ensure face_embedding is correctly shaped (512,)
        if len(face_embedding.shape) > 1:
            face_embedding = face_embedding.flatten()
            
        # Vectorized cosine similarity (since embeddings are already normalized)
        # scores will be an array of length N (number of stored embeddings)
        scores = np.dot(embeddings_matrix, face_embedding)
        
        best_idx = np.argmax(scores)
        best_score = scores[best_idx]
        
        if best_score >= self.threshold:
            student = index_to_student[best_idx]
            return {
                'studentId': student['studentId'],
                'name': student['name'],
                'usn': student.get('usn', ''),
                'section': student.get('section', ''),
                'confidence': round(float(best_score) * 100, 2),
            }

        return None

    def recognize_in_frames_with_matrix(
        self,
        frames: List[np.ndarray],
        embeddings_matrix: np.ndarray,
        index_to_student: list,
    ) -> Dict:
        """
        Core recognition loop. Accepts a pre-built embeddings matrix and student
        index mapping. Called both internally and from the route layer.

        Returns dict with 'recognized' list and 'unknownCount'.
        Unknown count reflects distinct unknown individuals, NOT per-frame occurrences.
        """
        from app.services.face_detection import FaceDetector
        detector = FaceDetector()

        recognized_map: Dict[str, Dict] = {}
        # Track unknown face embeddings to deduplicate across frames
        unknown_embeddings: List[np.ndarray] = []
        UNKNOWN_DEDUP_THRESHOLD = 0.75  # Two unknown faces are "same person" if similarity > this
        total_faces = 0

        if embeddings_matrix.shape[0] == 0:
            logger.warning("Embedding matrix is empty — all detected faces will be Unknown.")

        detected_faces_list = []
        for frame in frames:
            frame_h, frame_w = frame.shape[:2]
            faces = detector.detect_faces(frame)
            for face in faces:
                if not hasattr(face, 'normed_embedding') or face.normed_embedding is None:
                    continue

                total_faces += 1
                embedding = face.normed_embedding
                match = self.match_face(embedding, embeddings_matrix, index_to_student)
                bbox = [int(c) for c in face.bbox] if hasattr(face, 'bbox') else [0, 0, 0, 0]

                if match:
                    match['bbox'] = bbox
                    match['sourceWidth'] = frame_w
                    match['sourceHeight'] = frame_h
                    sid = match['studentId']
                    if sid not in recognized_map or match['confidence'] > recognized_map[sid]['confidence']:
                        recognized_map[sid] = match
                        logger.info(f"Recognized student '{match['name']}' (ID: {sid}) — {match['confidence']}% confidence.")
                    detected_faces_list.append({
                        'bbox': bbox,
                        'sourceWidth': frame_w,
                        'sourceHeight': frame_h,
                        'status': 'recognized',
                        'studentId': sid,
                        'name': match['name'],
                        'usn': match.get('usn', ''),
                        'confidence': match['confidence']
                    })
                else:
                    # Check if this unknown face is already tracked (same person seen in prior frame)
                    is_duplicate = False
                    if unknown_embeddings:
                        unknown_matrix = np.array(unknown_embeddings, dtype=np.float32)
                        sims = np.dot(unknown_matrix, embedding)
                        if np.max(sims) >= UNKNOWN_DEDUP_THRESHOLD:
                            is_duplicate = True
                    if not is_duplicate:
                        unknown_embeddings.append(embedding)
                        logger.info("New unique unknown face detected.")

                    detected_faces_list.append({
                        'bbox': bbox,
                        'sourceWidth': frame_w,
                        'sourceHeight': frame_h,
                        'status': 'unknown',
                        'studentId': None,
                        'name': 'Unknown',
                        'usn': '',
                        'confidence': 0
                    })

        unknown_count = len(unknown_embeddings)
        logger.info(f"Total faces detected: {total_faces}, Recognized: {len(recognized_map)}, Unique Unknown: {unknown_count}")
        return {
            'recognized': list(recognized_map.values()),
            'unknownCount': unknown_count,
            'faces': detected_faces_list,
        }


    def recognize_in_frames(
        self,
        frames: List[np.ndarray],
    ) -> Dict:
        """
        Convenience wrapper that uses the RAM cache as the embedding source.
        """
        embeddings_matrix, index_to_student = self.cache.get_vectorized_data()
        return self.recognize_in_frames_with_matrix(frames, embeddings_matrix, index_to_student)
