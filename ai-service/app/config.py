import os
import onnxruntime as ort
from pydantic_settings import BaseSettings

def get_best_provider() -> str:
    if 'CUDAExecutionProvider' in ort.get_available_providers():
        return 'CUDAExecutionProvider'
    return 'CPUExecutionProvider'

class Settings(BaseSettings):
    # InsightFace Model Configuration
    MODEL_NAME: str = os.getenv('MODEL_NAME', 'buffalo_l')
    PROVIDER: str = os.getenv('PROVIDER', get_best_provider())
    
    # Face Quality & Detection
    MIN_FACE_SIZE: int = int(os.getenv('MIN_FACE_SIZE', '60'))
    MIN_DETECTION_SCORE: float = float(os.getenv('MIN_DETECTION_SCORE', '0.4'))
    MIN_BLUR_SCORE: float = float(os.getenv('MIN_BLUR_SCORE', '5.0'))
    SIMILARITY_THRESHOLD: float = float(os.getenv('SIMILARITY_THRESHOLD', '0.35'))
    
    # Registration limits
    MAX_IMAGES: int = int(os.getenv('MAX_IMAGES', '10'))
    
    # Caching
    CACHE_REFRESH_TIME: int = int(os.getenv('CACHE_REFRESH_TIME', '300')) # seconds
    
    # Logging
    LOG_LEVEL: str = os.getenv('LOG_LEVEL', 'INFO')
    
    # MongoDB
    MONGODB_URI: str = os.getenv('MONGODB_URI', 'mongodb://shrishailmededar:shrishail12@ac-ih5k6ot-shard-00-00.jplmrvg.mongodb.net:27017,ac-ih5k6ot-shard-00-01.jplmrvg.mongodb.net:27017,ac-ih5k6ot-shard-00-02.jplmrvg.mongodb.net:27017/test?ssl=true&replicaSet=atlas-6dix99-shard-0&authSource=admin&appName=Cluster0')
    MONGODB_DB: str = os.getenv('MONGODB_DB', 'test')
    
    class Config:
        env_file = ".env"

config = Settings()
