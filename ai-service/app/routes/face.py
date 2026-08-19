import json
import logging
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from typing import List, Optional
from app.services.face_detection import FaceDetector
from app.services.face_recognition import FaceRecognizer
from app.services.face_quality import FaceQualityChecker
from app.services.anti_spoof import get_liveness_detector
from app.utils.video import decode_image_bytes, extract_frames_from_video
from app.services.embedding_cache import get_embedding_cache
from app.config import config

logger = logging.getLogger(__name__)

router = APIRouter()
detector = FaceDetector()
recognizer = FaceRecognizer()

@router.post('/register')
async def register_face(
    images: List[UploadFile] = File(...),
    studentId: Optional[str] = Form(None),
):
    """
    Registers a student by processing face images.
    Strict enrollment requirements:
    1. EXACTLY ONE person must be visible in the camera frame/photo.
    2. No duplicate face similarity detected matching any other registered student.
    """
    try:
        if not images or len(images) == 0:
            logger.warning("Registration failed: No images uploaded")
            raise HTTPException(status_code=400, detail='Please upload at least 1-2 face images from different angles')

        valid_face_objects = []
        
        for idx, img in enumerate(images):
            if idx >= config.MAX_IMAGES:
                break # Process up to MAX_IMAGES
                
            data = await img.read()
            image = decode_image_bytes(data)
            if image is None:
                raise HTTPException(status_code=400, detail=f"Photo {idx+1} could not be decoded. Please upload valid image files.")
                
            faces = detector.detect_faces(image)
            
            # STRICT REQUIREMENT: EXACTLY ONE PERSON IN FRAME
            if len(faces) == 0:
                logger.warning(f"Registration photo {idx+1}: No face detected.")
                raise HTTPException(
                    status_code=400,
                    detail=f"No face detected in photo {idx+1}. Exactly one clear face must be visible in the camera frame during enrollment."
                )
                
            if len(faces) > 1:
                logger.warning(f"Registration photo {idx+1}: Multiple faces ({len(faces)}) detected.")
                raise HTTPException(
                    status_code=400,
                    detail=f"Multiple faces ({len(faces)}) detected in photo {idx+1}. STRICT RULE: EXACTLY ONE person must be visible in the camera frame during face registration."
                )
                
            face = faces[0]
            
            # Quality Validation
            if not FaceQualityChecker.validate_quality(face, image):
                logger.warning(f"Registration photo {idx+1}: Failed quality check.")
                raise HTTPException(
                    status_code=400,
                    detail=f"Photo {idx+1} failed quality check (low lighting, blur, or extreme angle). Please look directly at the camera with clear lighting."
                )
                
            valid_face_objects.append(face)

        if len(valid_face_objects) < 1:
            logger.warning("Registration failed: Could not detect high-quality face.")
            raise HTTPException(status_code=400, detail='Could not detect high-quality face. Ensure good lighting, no blur, and face visibility.')

        # Generate 512-D normalized embeddings
        embeddings = recognizer.register_embeddings(valid_face_objects)
        if not embeddings:
            raise HTTPException(status_code=400, detail='Failed to generate facial embeddings. Please try capturing photos again.')

        # DUPLICATE FACE CHECK: Compare with all registered student embeddings
        duplicate_match = recognizer.check_duplicate_face(
            new_embeddings=embeddings,
            exclude_student_id=studentId,
            threshold=0.45
        )
        if duplicate_match:
            matched_name = duplicate_match.get('name') or 'Another Registered Student'
            matched_usn = duplicate_match.get('usn') or ''
            confidence = duplicate_match.get('confidence', 0)
            usn_info = f" (USN: {matched_usn})" if matched_usn else ""
            err_msg = (
                f"Duplicate face detected! This face matches already-registered student '{matched_name}'"
                f"{usn_info} with {confidence}% similarity. Registration rejected: Each person can only be registered once."
            )
            logger.warning(err_msg)
            raise HTTPException(status_code=409, detail=err_msg)

        logger.info(f"Successfully generated {len(embeddings)} embeddings for registration.")
        return {'embeddings': embeddings, 'count': len(embeddings)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error during face registration: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Face registration error: {str(e)}")


@router.post('/recognize')
async def recognize_faces(
    video: UploadFile = File(...),
    embeddings: str = Form(...),
):
    """
    Recognizes faces from a video using the RetinaFace + ArcFace pipeline.

    Strategy:
    1. Parse the `embeddings` JSON sent by the Node.js backend (always reliable —
       comes directly from the correct local MongoDB through the Node.js backend).
    2. Build the embedding matrix from the request payload as the PRIMARY source.
    3. Supplement with RAM cache only if cache has more embeddings (i.e. extra students).
    4. This ensures recognition always works even when the AI service cache is stale
       or connected to a different database.
    """
    try:
        student_embeddings = json.loads(embeddings)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail='Invalid student embeddings format')

    try:
        video_bytes = await video.read()
        frames = extract_frames_from_video(video_bytes)

        if not frames:
            logger.error("Failed to extract frames from uploaded video.")
            raise HTTPException(status_code=400, detail='Could not extract frames from video')

        import numpy as np

        # --- PRIMARY: Build embedding matrix from request payload ---
        all_embs = []
        idx_map = []
        valid_students = 0
        for student in student_embeddings:
            student_embs = student.get('embeddings', [])
            for emb in student_embs:
                if len(emb) == 512:  # Only accept 512-D ArcFace embeddings
                    all_embs.append(emb)
                    idx_map.append({
                        'studentId': student.get('studentId', ''),
                        'name': student.get('name', ''),
                        'usn': student.get('usn', ''),
                        'section': str(student.get('section', '')),
                    })
            if student_embs:
                valid_students += 1

        if all_embs:
            embeddings_matrix = np.array(all_embs, dtype=np.float32)
            # Normalize for cosine similarity
            norms = np.linalg.norm(embeddings_matrix, axis=1, keepdims=True)
            norms[norms == 0] = 1
            embeddings_matrix = embeddings_matrix / norms
            index_to_student = idx_map
            logger.info(f"Using request embeddings: {len(all_embs)} embeddings from {valid_students} students.")
        else:
            # --- FALLBACK: Try RAM cache if request payload had no valid 512-D embeddings ---
            cache = get_embedding_cache()
            embeddings_matrix, index_to_student = cache.get_vectorized_data()
            logger.warning(f"Request embeddings had no valid 512-D vectors. Falling back to cache ({embeddings_matrix.shape[0]} embeddings).")

        result = recognizer.recognize_in_frames_with_matrix(frames, embeddings_matrix, index_to_student)

        logger.info(f"Recognition complete. Recognized: {len(result['recognized'])}, Unknown: {result['unknownCount']}")
        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error during face recognition: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal server error during face recognition.")


@router.post('/refresh-cache')
async def refresh_embedding_cache():
    """
    Manually triggers a refresh of the embedding RAM cache from MongoDB.
    Useful when external backend services update student records.
    """
    try:
        cache = get_embedding_cache()
        cache.refresh_cache(force=True)
        return {"status": "success", "message": "Embedding cache refreshed successfully."}
    except Exception as e:
        logger.error(f"Error refreshing cache: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to refresh embedding cache.")


@router.post('/liveness-check')
async def liveness_check(image: UploadFile = File(...)):
    """
    Anti-Spoofing / Liveness Detection endpoint.
    Accepts a single image and checks if the face is a real person
    or a spoof attack (printed photo, phone screen, laptop screen, replay).

    Returns:
        {
            "is_live": bool,
            "spoof_score": float,  # 0=certain spoof, 1=certainly live
            "message": str,
            "face_results": [...]
        }

    This endpoint is ADDITIVE — it does not modify the recognition pipeline.
    The Node.js backend calls this BEFORE calling /recognize to gate attendance.
    """
    try:
        data = await image.read()
        img = decode_image_bytes(data)

        if img is None:
            raise HTTPException(status_code=400, detail="Could not decode image")

        # Detect faces first
        faces = detector.detect_faces(img)

        if not faces:
            logger.warning("Liveness check: no faces detected in image")
            return {
                "is_live": False,
                "spoof_score": 0.0,
                "message": "No face detected in image",
                "face_results": [],
            }

        # Run liveness analysis
        liveness_detector = get_liveness_detector()
        result = liveness_detector.check_liveness(img, faces)

        logger.info(
            f"Liveness check result: is_live={result['is_live']}, "
            f"score={result['spoof_score']}"
        )
        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error during liveness check: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal server error during liveness check.")
