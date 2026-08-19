import cv2
import numpy as np
from typing import List
import tempfile
import os


def decode_image_bytes(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError('Could not decode image')
    return image


def extract_frames_from_video(file_bytes: bytes, max_frames: int = 30) -> List[np.ndarray]:
    # First attempt to decode directly as a single image (JPEG/PNG/WEBP)
    try:
        image = decode_image_bytes(file_bytes)
        if image is not None:
            return [image]
    except Exception:
        pass

    # Otherwise decode as a video stream using TemporaryFile
    with tempfile.NamedTemporaryFile(suffix='.webm', delete=False) as tmp:
        tmp.write(file_bytes)
        tmp_path = tmp.name

    try:
        cap = cv2.VideoCapture(tmp_path)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
        step = max(1, total_frames // max_frames)

        frames = []
        idx = 0
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
            if idx % step == 0:
                frames.append(frame)
            idx += 1
            if len(frames) >= max_frames:
                break
        cap.release()

        # If OpenCV VideoCapture could not extract frames, try decoding as image one last time
        if not frames:
            try:
                img = decode_image_bytes(file_bytes)
                if img is not None:
                    return [img]
            except Exception:
                pass

        return frames
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
