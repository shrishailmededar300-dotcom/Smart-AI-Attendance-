import logging
import threading
import insightface
import os
import requests
requests.packages.urllib3.disable_warnings()
os.environ['CURL_CA_BUNDLE'] = ''

from app.config import config

logger = logging.getLogger(__name__)

class InsightFaceEngine:
    """Singleton pattern to ensure InsightFace model is loaded exactly once."""
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super(InsightFaceEngine, cls).__new__(cls)
                    cls._instance._initialize_model()
        return cls._instance

    def _initialize_model(self):
        try:
            logger.info(f"Loading InsightFace model: {config.MODEL_NAME} with {config.PROVIDER}...")
            # Load buffalo_l which contains RetinaFace (detection) and ArcFace (recognition)
            self.app = insightface.app.FaceAnalysis(
                name=config.MODEL_NAME, 
                root='~/.insightface', 
                providers=[config.PROVIDER, 'CPUExecutionProvider']
            )
            self.app.prepare(ctx_id=0, det_size=(640, 640))
            
            # Model warm-up
            import numpy as np
            dummy_img = np.zeros((640, 640, 3), dtype=np.uint8)
            self.app.get(dummy_img)
            
            logger.info("InsightFace model loaded and warmed up successfully.")
        except Exception as e:
            logger.error(f"Failed to load InsightFace model: {str(e)}")
            raise RuntimeError("InsightFace model initialization failed") from e

    def get_model(self):
        return self.app

# Create a global instance accessor
def get_ai_engine() -> InsightFaceEngine:
    return InsightFaceEngine()
