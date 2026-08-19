from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import face, realtime
import logging
from starlette.formparsers import MultiPartParser

# Increase python-multipart form parsing limits for large embeddings and videos
MultiPartParser.max_part_size = 100 * 1024 * 1024  # 100MB
MultiPartParser.max_file_size = 100 * 1024 * 1024  # 100MB

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize Singleton instances on application startup
    from app.services.ai_engine import get_ai_engine
    from app.services.embedding_cache import get_embedding_cache
    
    # 1. Load the InsightFace ONNX models (ArcFace/RetinaFace)
    engine = get_ai_engine()
    
    # 2. Connect to MongoDB and load embeddings into RAM cache
    cache = get_embedding_cache()
    
    yield
    
    # Graceful shutdown: release resources
    logger.info("Initiating graceful shutdown of AI Service...")
    if hasattr(cache, 'client') and cache.client:
        cache.client.close()
        logger.info("MongoDB connection closed.")
    if hasattr(engine, 'app'):
        del engine.app
        logger.info("InsightFace models released from memory.")

app = FastAPI(
    title='Smart Attendance AI Service',
    description='Face detection and recognition for attendance system',
    version='1.0.0',
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],
    allow_methods=['*'],
    allow_headers=['*'],
)

app.include_router(face.router, prefix='/api/face', tags=['Face Recognition'])
app.include_router(realtime.router, prefix='/api/realtime', tags=['Real-time Detection'])


@app.get('/health')
def health():
    return {'status': 'ok', 'service': 'smart-attendance-ai'}
