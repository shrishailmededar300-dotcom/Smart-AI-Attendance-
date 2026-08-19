import { useRef, useState, useCallback, useEffect, forwardRef, useImperativeHandle } from 'react';
import LiveFaceOverlay from './LiveFaceOverlay';

const CAPTURE_ANGLES = [
  'Look straight at the camera',
  'Turn slightly left',
  'Turn slightly right',
  'Tilt head up',
  'Tilt head down',
];

const CameraCapture = forwardRef(function CameraCapture(
  { onCaptureComplete, maxImages = 25, mode = 'video', autoStart = true, faces = [] },
  ref
) {
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const [active, setActive] = useState(false);
  const [images, setImages] = useState([]);
  const [recording, setRecording] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedPreview, setCapturedPreview] = useState(null);
  const [angleIndex, setAngleIndex] = useState(0);
  const [cameraError, setCameraError] = useState('');

  const startCamera = useCallback(async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setActive(true);
    } catch (err) {
      console.error('Camera access error:', err);
      setCameraError(err.message || 'Could not access camera. Please check permissions.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setActive(false);
  }, []);

  useImperativeHandle(ref, () => ({
    getFrameBlob: () => {
      return new Promise((resolve) => {
        if (!videoRef.current || videoRef.current.readyState < 2) {
          return resolve(null);
        }
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 360;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoRef.current, 0, 0, 640, 360);
        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.6);
      });
    },
    stopCamera,
    startCamera,
    isActive: () => active,
  }));

  useEffect(() => {
    if (autoStart) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [autoStart, startCamera, stopCamera]);

  const captureSinglePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0);

    canvas.toBlob((blob) => {
      if (blob) {
        setCapturedBlob(blob);
        setCapturedPreview(URL.createObjectURL(blob));
        // Immediately trigger capture callback if in single photo mode
        if (mode === 'video') {
          onCaptureComplete(blob);
        }
      }
    }, 'image/jpeg', 0.95);
  };

  const captureImageForRegistration = useCallback(() => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) {
        setImages((prev) => {
          const next = [...prev, blob];
          if (next.length < maxImages) setAngleIndex(next.length % CAPTURE_ANGLES.length);
          return next;
        });
      }
    }, 'image/jpeg', 0.95);
  }, [maxImages]);

  const startRecording = () => {
    if (!streamRef.current) return;
    const chunks = [];
    const recorder = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      setCapturedBlob(blob);
      onCaptureComplete(blob);
    };
    recorder.start();
    setRecording(true);
    setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
        setRecording(false);
      }
    }, 8000);
  };

  const handleSubmitRegistration = () => {
    if (images.length >= 2) onCaptureComplete(images);
  };

  return (
    <div className="space-y-4">
      <div className="relative bg-white rounded-3xl overflow-hidden aspect-video max-w-2xl mx-auto shadow-2xl border border-gray-300">
        {capturedPreview ? (
          <img src={capturedPreview} alt="Captured snapshot" className="w-full h-full object-cover" />
        ) : (
          <>
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            {active && <LiveFaceOverlay videoRef={videoRef} faces={faces} />}
          </>
        )}

        {!active && !capturedPreview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/95 text-gray-900 space-y-3 p-4 text-center">
            <span className="text-4xl animate-bounce">📷</span>
            <p className="text-sm font-semibold">Webcam stream inactive</p>
            {cameraError && (
              <p className="text-xs text-rose-600 font-bold max-w-md bg-rose-50 border border-rose-200 rounded-lg p-2">
                ⚠️ {cameraError}
              </p>
            )}
            <button
              onClick={startCamera}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-lg transition-all"
            >
              Turn On Web Camera
            </button>
          </div>
        )}

        {mode === 'images' && active && images.length < maxImages && (
          <div className="absolute bottom-4 left-0 right-0 text-center">
            <span className="text-gray-900 text-xs font-bold bg-white/80 backdrop-blur-md px-4 py-1.5 rounded-full border border-gray-400">
              {CAPTURE_ANGLES[angleIndex]} ({images.length}/{maxImages})
            </span>
          </div>
        )}

        {recording && (
          <div className="absolute top-4 right-4 flex items-center gap-2 bg-rose-600 text-white px-3 py-1.5 rounded-full text-xs font-bold animate-pulse shadow-lg">
            <span className="w-2.5 h-2.5 bg-white rounded-full" /> Recording Video...
          </div>
        )}
      </div>

      <div className="flex gap-3 justify-center flex-wrap">
        {mode === 'images' ? (
          active && (
            <>
              <button
                onClick={captureImageForRegistration}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-md transition-colors"
                disabled={images.length >= maxImages}
              >
                📸 Capture Angle ({images.length}/{maxImages})
              </button>
              <button
                onClick={handleSubmitRegistration}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-md transition-colors disabled:opacity-50"
                disabled={images.length < 2}
              >
                Submit Face Embeddings
              </button>
            </>
          )
        ) : (
          <>
            {active && !recording && (
              <button
                onClick={captureSinglePhoto}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-6 py-3 rounded-2xl shadow-lg transition-all flex items-center gap-2 text-sm"
              >
                <span>📸</span> Capture Snapshot & Process Attendance
              </button>
            )}
            {active && (
              <button
                onClick={startRecording}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-3 rounded-2xl shadow-md transition-all text-sm disabled:opacity-50"
                disabled={recording}
              >
                {recording ? 'Recording 8s Video...' : '🎥 Record 8s Video'}
              </button>
            )}
            {capturedPreview && (
              <button
                onClick={() => {
                  setCapturedPreview(null);
                  setCapturedBlob(null);
                  startCamera();
                }}
                className="bg-gray-700 hover:bg-gray-800 text-white font-bold px-4 py-2.5 rounded-xl text-xs"
              >
                🔄 Retake Photo
              </button>
            )}
          </>
        )}

        {active && (
          <button
            onClick={stopCamera}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold px-4 py-2.5 rounded-xl text-xs"
          >
            Turn Off Camera
          </button>
        )}
      </div>

      {mode === 'images' && images.length > 0 && (
        <div className="flex gap-2 flex-wrap justify-center pt-2">
          {images.map((_, i) => (
            <div key={i} className="w-10 h-10 bg-emerald-100 border border-emerald-300 rounded-xl flex items-center justify-center text-xs font-bold text-emerald-800">
              #{i + 1}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export default CameraCapture;
