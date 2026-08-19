import json
import logging
import asyncio
import numpy as np
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import List, Dict, Set
from app.services.face_detection import FaceDetector
from app.services.face_recognition import FaceRecognizer
from app.services.anti_spoof import get_liveness_detector
from app.utils.video import decode_image_bytes
from app.services.embedding_cache import get_embedding_cache

logger = logging.getLogger(__name__)

router = APIRouter()
detector = FaceDetector()
recognizer = FaceRecognizer()
liveness_detector = get_liveness_detector()

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.marked_students: Set[str] = set()  # Track already marked students

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")

    def mark_student(self, student_id: str):
        """Mark a student as already attended"""
        self.marked_students.add(student_id)
        logger.info(f"Student {student_id} marked as attended")

    def unmark_student(self, student_id: str):
        """Unmark a student (for testing or manual override)"""
        if student_id in self.marked_students:
            self.marked_students.remove(student_id)
            logger.info(f"Student {student_id} unmarked")

    def clear_marked(self):
        """Clear all marked students (new session)"""
        self.marked_students.clear()
        logger.info("All marked students cleared")

    def is_marked(self, student_id: str) -> bool:
        """Check if student is already marked"""
        return student_id in self.marked_students

manager = ConnectionManager()

@router.websocket("/ws/realtime-detect")
async def realtime_face_detection(websocket: WebSocket):
    """
    WebSocket endpoint for real-time face detection with bounding boxes.
    
    Expected message format from client:
    {
        "image": base64_encoded_image,
        "embeddings": [...],  // Optional: student embeddings for recognition
        "session_id": "..."   // Optional: session identifier
    }
    
    Response format:
    {
        "faces": [
            {
                "box": [x1, y1, x2, y2],  // Bounding box coordinates
                "status": "recognized" | "unknown" | "marked",
                "name": "Student Name",  // For recognized/marked
                "usn": "USN123",         // For recognized/marked
                "confidence": 95.5,     // For recognized
                "is_live": true          // Anti-spoofing result
            }
        ],
        "timestamp": 1234567890
    }
    """
    await manager.connect(websocket)
    
    try:
        # Load embeddings cache for recognition
        cache = get_embedding_cache()
        embeddings_matrix, index_to_student = cache.get_vectorized_data()
        
        while True:
            # Receive frame from client
            data = await websocket.receive_text()
            message = json.loads(data)
            
            # Decode image
            image_data = message.get('image', '')
            if not image_data:
                await websocket.send_json({"error": "No image data provided"})
                continue
            
            # Decode base64 image
            import base64
            if ',' in image_data:
                image_data = image_data.split(',')[1]
            
            image_bytes = base64.b64decode(image_data)
            image = decode_image_bytes(image_bytes)
            
            if image is None:
                await websocket.send_json({"error": "Failed to decode image"})
                continue
            
            # Detect faces
            faces = detector.detect_faces(image)
            
            # Run anti-spoofing check
            liveness_result = liveness_detector.check_liveness(image, faces)
            is_live = liveness_result.get('is_live', True)
            
            # Process each detected face
            face_results = []
            
            for face in faces:
                # Get bounding box coordinates
                if hasattr(face, 'bbox'):
                    x1, y1, x2, y2 = [int(coord) for coord in face.bbox]
                else:
                    continue
                
                # Check if face is recognized
                recognized = None
                if hasattr(face, 'normed_embedding') and face.normed_embedding is not None:
                    embedding = face.normed_embedding
                    recognized = recognizer.match_face(embedding, embeddings_matrix, index_to_student)
                
                # Determine status and color
                if recognized:
                    student_id = recognized['studentId']
                    if manager.is_marked(student_id):
                        status = "marked"
                        color = "blue"
                    else:
                        status = "recognized"
                        color = "green"
                    
                    face_result = {
                        "box": [x1, y1, x2, y2],
                        "status": status,
                        "color": color,
                        "name": recognized['name'],
                        "usn": recognized.get('usn', ''),
                        "confidence": recognized['confidence'],
                        "is_live": is_live
                    }
                else:
                    status = "unknown"
                    color = "red"
                    face_result = {
                        "box": [x1, y1, x2, y2],
                        "status": status,
                        "color": color,
                        "name": "Unknown",
                        "usn": "",
                        "confidence": 0,
                        "is_live": is_live
                    }
                
                face_results.append(face_result)
            
            # Send results back to client
            import time
            response = {
                "faces": face_results,
                "timestamp": int(time.time() * 1000),
                "is_live": is_live
            }
            
            await websocket.send_json(response)
            
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        logger.info("WebSocket disconnected normally")
    except Exception as e:
        logger.error(f"WebSocket error: {str(e)}")
        manager.disconnect(websocket)


@router.post("/mark-student")
async def mark_student(student_id: str):
    """Mark a student as attended (blue box status)"""
    manager.mark_student(student_id)
    return {"status": "success", "student_id": student_id, "marked": True}


@router.post("/unmark-student")
async def unmark_student(student_id: str):
    """Unmark a student"""
    manager.unmark_student(student_id)
    return {"status": "success", "student_id": student_id, "marked": False}


@router.post("/clear-marked")
async def clear_marked():
    """Clear all marked students (new session)"""
    manager.clear_marked()
    return {"status": "success", "message": "All marked students cleared"}


@router.get("/marked-status")
async def get_marked_status():
    """Get list of all marked students"""
    return {
        "marked_students": list(manager.marked_students),
        "count": len(manager.marked_students)
    }
