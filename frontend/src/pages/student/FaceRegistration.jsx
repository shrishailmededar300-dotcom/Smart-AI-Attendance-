import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import CameraCapture from '../../components/CameraCapture';

export default function FaceRegistration() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleCapture = async (images) => {
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      images.forEach((blob, i) => formData.append('images', blob, `face_${i}.jpg`));

      const { data } = await api.post('/attendance/face/register', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessage(`Face registered successfully with ${data.count} embeddings.`);
      setTimeout(() => navigate('/student'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-2">Face Registration</h1>
      <p className="text-gray-400 mb-4">Capture 2–5 face photos from different angles for AI attendance recognition.</p>

      <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 20 }}>⚠️</span>
        <div style={{ fontSize: 13, color: '#fca5a5' }}>
          <strong>STRICT ENROLLMENT REQUIREMENT:</strong> Exactly <strong>ONE</strong> person must be visible in the camera frame. Photos with multiple people or duplicate faces already registered in the system will be automatically rejected.
        </div>
      </div>

      {message && <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-3.5 rounded-xl mb-4 font-semibold">{message}</div>}
      {error && <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-3.5 rounded-xl mb-4 font-semibold">{error}</div>}
      {loading && <p className="text-center text-indigo-400 font-semibold mb-4 animate-pulse">Analyzing face & validating biometric uniqueness...</p>}

      <CameraCapture mode="images" maxImages={10} onCaptureComplete={handleCapture} />
    </div>
  );
}
