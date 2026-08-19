import time
import logging
import threading
import numpy as np
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure
from app.config import config

logger = logging.getLogger(__name__)

class EmbeddingCache:
    """Thread-safe Singleton for caching student embeddings in RAM."""
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super(EmbeddingCache, cls).__new__(cls)
                    cls._instance._initialize()
        return cls._instance

    def _initialize(self):
        self.client = None
        self.db = None
        self.collection = None
        self.cache = []
        self.embeddings_matrix = np.empty((0, 512), dtype=np.float32)
        self.index_to_student = []
        self.last_refresh_time = 0
        self._refresh_lock = threading.Lock()
        
        try:
            self.client = MongoClient(
                config.MONGODB_URI,
                tlsAllowInvalidCertificates=True,
                serverSelectionTimeoutMS=10000
            )
            try:
                self.db = self.client.get_default_database()
            except Exception:
                self.db = self.client[config.MONGODB_DB]
            # Mongoose stores User documents in the 'users' collection (auto-pluralized)
            self.collection = self.db['users']
            # verify connection
            self.client.admin.command('ping')
            logger.info(f"Successfully connected to MongoDB ({self.db.name}) for Embedding Cache.")
            self.refresh_cache()
        except ConnectionFailure as e:
            logger.error(f"MongoDB connection failed: {str(e)}")
        except Exception as e:
            logger.error(f"Error initializing Embedding Cache: {str(e)}")

    def refresh_cache(self, force: bool = False):
        """Fetches latest embeddings from MongoDB into RAM cache."""
        with self._refresh_lock:
            current_time = time.time()
            if not force and (current_time - self.last_refresh_time) < config.CACHE_REFRESH_TIME:
                return # Cache is fresh enough
            
            if self.collection is None:
                logger.error("Cannot refresh cache: MongoDB collection not initialized.")
                return

            try:
                # Query the 'users' collection for students with registered face embeddings.
                # Mongoose stores embeddings under 'faceEmbeddings' on the User model.
                students = list(self.collection.find(
                    {
                        'role': 'student',
                        'faceRegistered': True,
                        'faceEmbeddings': {'$exists': True, '$not': {'$size': 0}}
                    },
                    {'_id': 1, 'name': 1, 'usn': 1, 'section': 1, 'faceEmbeddings': 1}
                ))
                
                # Build vectorized matrix for blazing-fast cosine similarity
                all_embs = []
                idx_to_student = []
                
                for student in students:
                    # Map _id → studentId string (matches what Node.js sends in the embeddings payload)
                    student_id_str = str(student['_id'])
                    for emb in student.get('faceEmbeddings', []):
                        all_embs.append(emb)
                        idx_to_student.append({
                            'studentId': student_id_str,
                            'name': student.get('name', ''),
                            'usn': student.get('usn', ''),
                            'section': str(student.get('section', '')),
                        })
                
                if all_embs:
                    self.embeddings_matrix = np.array(all_embs, dtype=np.float32)
                    # Normalize rows for reliable cosine similarity via dot product
                    norms = np.linalg.norm(self.embeddings_matrix, axis=1, keepdims=True)
                    norms[norms == 0] = 1
                    self.embeddings_matrix = self.embeddings_matrix / norms
                    self.index_to_student = idx_to_student
                else:
                    self.embeddings_matrix = np.empty((0, 512), dtype=np.float32)
                    self.index_to_student = []
                
                self.cache = students
                self.last_refresh_time = current_time
                logger.info(f"Embedding cache refreshed. Loaded {len(students)} students with {len(all_embs)} total embeddings.")
            except Exception as e:
                logger.error(f"Failed to refresh embedding cache: {str(e)}")

    def get_vectorized_data(self) -> tuple[np.ndarray, list]:
        """Returns the numpy matrix of all embeddings and the mapping to student info."""
        # Auto-refresh if stale
        if time.time() - self.last_refresh_time > config.CACHE_REFRESH_TIME:
            threading.Thread(target=self.refresh_cache, args=(False,)).start()
        
        return self.embeddings_matrix, self.index_to_student

# Global accessor
def get_embedding_cache() -> EmbeddingCache:
    return EmbeddingCache()


