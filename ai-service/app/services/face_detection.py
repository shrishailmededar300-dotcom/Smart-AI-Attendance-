import numpy as np
import logging
from typing import List, Any
from app.services.ai_engine import get_ai_engine
from app.config import config

logger = logging.getLogger(__name__)

class FaceDetector:
    """Face detection using InsightFace RetinaFace."""

    def __init__(self):
        self.engine = get_ai_engine()

    def detect_faces(self, image: np.ndarray) -> List[Any]:
        """
        Detects faces in an image using RetinaFace.
        Returns a list of InsightFace Face objects.
        """
        try:
            model = self.engine.get_model()
            faces = model.get(image)
            
            # Optionally filter by detection score
            valid_faces = []
            for face in faces:
                if face.det_score >= config.MIN_DETECTION_SCORE:
                    valid_faces.append(face)
                else:
                    logger.debug(f"Ignored face with low detection score: {face.det_score}")
                    
            return valid_faces
        except Exception as e:
            logger.error(f"Error detecting faces: {str(e)}")
            return []

    def detect_from_frame(self, frame: np.ndarray) -> int:
        """Returns the number of valid faces detected in a frame."""
        faces = self.detect_faces(frame)
        return len(faces)
