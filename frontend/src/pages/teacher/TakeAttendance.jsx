import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import CameraCapture from '../../components/CameraCapture';
import LiveFaceOverlay from '../../components/LiveFaceOverlay';
import toast from 'react-hot-toast';

export default function TakeAttendance() {
  const navigate = useNavigate();
  const locationState = useLocation().state;
  const [departments, setDepartments] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const initialSections = locationState?.sectionIds
    ? (Array.isArray(locationState.sectionIds) ? locationState.sectionIds : [locationState.sectionIds])
    : (locationState?.sectionId ? [locationState.sectionId] : []);

  const [selection, setSelection] = useState({
    department: locationState?.departmentId || '',
    semester: locationState?.semesterId || '',
    sections: initialSections,
    subject: locationState?.subjectId || '',
  });

  const [step, setStep] = useState(1);
  const [location, setLocation] = useState({ latitude: 12.9716, longitude: 77.5946 });
  const [result, setResult] = useState(null);
  const [records, setRecords] = useState([]);
  const [detectedFaces, setDetectedFaces] = useState([]);
  const [spoofError, setSpoofError] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const cameraRef = useRef(null);
  const isProcessingRef = useRef(false);
  const [activeSessionId, setActiveSessionId] = useState(null);

  useEffect(() => {
    api.get('/common/departments').then((r) => {
      setDepartments(r.data);
      if (!locationState?.departmentId && !selection.department && r.data.length > 0) {
        setSelection(prev => ({ ...prev, department: r.data[0]._id }));
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (selection.department) {
      api.get(`/common/semesters?department=${selection.department}`).then((r) => {
        setSemesters(r.data);
        if (!selection.semester && r.data.length > 0) {
          setSelection(prev => ({ ...prev, semester: r.data[0]._id }));
        }
      }).catch(() => {});
    }
  }, [selection.department]);

  useEffect(() => {
    if (selection.department && selection.semester) {
      api.get(`/common/sections?department=${selection.department}&semester=${selection.semester}`).then((r) => {
        setSections(r.data);
        if (selection.sections.length === 0 && r.data.length > 0) {
          setSelection(prev => ({ ...prev, sections: [r.data[0]._id] }));
        }
      }).catch(() => {});
      api.get(`/common/subjects?department=${selection.department}&semester=${selection.semester}`).then((r) => {
        setSubjects(r.data);
        if (!selection.subject && r.data.length > 0) {
          setSelection(prev => ({ ...prev, subject: r.data[0]._id }));
        }
      }).catch(() => {});
    }
  }, [selection.department, selection.semester]);

  const startCameraStep = () => {
    setError('');
    setSpoofError(null);
    setActiveSessionId(null);
    
    // Validation
    if (!selection.department) {
      setError('Please select a department');
      toast.error('Please select a department');
      return;
    }
    if (!selection.semester) {
      setError('Please select a semester');
      toast.error('Please select a semester');
      return;
    }
    if (!selection.sections || selection.sections.length === 0) {
      setError('Please select at least 1 section');
      toast.error('Please select at least 1 section');
      return;
    }
    if (!selection.subject) {
      setError('Please select a subject');
      toast.error('Please select a subject');
      return;
    }
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => setLocation({ latitude: 12.9716, longitude: 77.5946 })
      );
    }
    setStep(2);
  };

  const startManualSession = async (defaultStatus = 'present') => {
    setLoading(true);
    setError('');
    setSpoofError(null);
    try {
      const { data } = await api.post('/attendance/manual-session', {
        subjectId: selection.subject,
        departmentId: selection.department,
        semesterId: selection.semester,
        sectionIds: selection.sections,
        defaultStatus,
      });

      setResult(data);
      setActiveSessionId(data.sessionId);
      const normalized = (data.records || []).map((r) => ({
        ...r,
        student: r.student?._id?.toString() || r.student?.toString() || r.student,
        profilePhoto: r.profilePhoto || '',
      }));
      setRecords(normalized);
      setStep(3);
      toast.success(`Manual attendance sheet generated! (${normalized.length} students)`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate manual attendance sheet.');
      toast.error('Failed to generate sheet');
    } finally {
      setLoading(false);
    }
  };

  // Photo file upload handler for marking attendance without webcam
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!selection.department || !selection.semester || !selection.sections?.length || !selection.subject) {
      toast.error('Please select department, semester, sections, and subject first.');
      return;
    }

    setLoading(true);
    setError('');
    setSpoofError(null);

    try {
      const formData = new FormData();
      formData.append('video', file, file.name);
      formData.append(
        'metadata',
        JSON.stringify({
          sessionId: activeSessionId || undefined,
          subjectId: selection.subject,
          departmentId: selection.department,
          semesterId: selection.semester,
          sectionIds: selection.sections,
          latitude: location.latitude,
          longitude: location.longitude,
        })
      );

      const { data } = await api.post('/attendance/process', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (data.sessionId) setActiveSessionId(data.sessionId);
      setResult(data);

      const normalized = (data.records || []).map((r) => ({
        ...r,
        student: r.student?._id?.toString() || r.student?.toString() || r.student,
        profilePhoto: r.profilePhoto || '',
      }));
      setRecords(normalized);

      const rawFaces = data.detectedFaces || [];
      const formattedFaces = rawFaces.map((f) => {
        const sid = f.studentId?.toString();
        const existingRecord = normalized.find((r) => r.student?.toString() === sid);
        const isAlreadyMarked = existingRecord ? existingRecord.status === 'present' : false;

        return {
          bbox: f.bbox,
          sourceWidth: f.sourceWidth || f.source_width || 640,
          sourceHeight: f.sourceHeight || f.source_height || 360,
          status: f.status,
          name: f.name || 'Student',
          usn: f.usn || '',
          confidence: f.confidence || 0,
          alreadyMarked: isAlreadyMarked,
        };
      });

      setDetectedFaces(formattedFaces);
      setStep(3);
      toast.success(`Photo processed! ${normalized.filter((r) => r.status === 'present').length} student(s) marked present.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process uploaded photo.');
      toast.error('Photo processing failed');
    } finally {
      setLoading(false);
    }
  };

  const processContinuousFrame = async (blob) => {
    try {
      const formData = new FormData();
      formData.append('video', blob, 'attendance.jpg');
      formData.append(
        'metadata',
        JSON.stringify({
          sessionId: activeSessionId || undefined,
          subjectId: selection.subject,
          departmentId: selection.department,
          semesterId: selection.semester,
          sectionIds: selection.sections,
          latitude: location.latitude,
          longitude: location.longitude,
        })
      );

      const { data } = await api.post('/attendance/process', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setError(''); // Clear error on success

      if (data.sessionId && !activeSessionId) {
        setActiveSessionId(data.sessionId);
      }
      setResult(data);

      const normalized = (data.records || []).map((r) => ({
        ...r,
        student: r.student?._id?.toString() || r.student?.toString() || r.student,
        profilePhoto: r.profilePhoto || '',
      }));
      setRecords(normalized);

      // Build detected faces bounding box map for live overlay
      const rawFaces = data.detectedFaces || [];
      const formattedFaces = rawFaces.map((f) => {
        const sid = f.studentId?.toString();
        const existingRecord = normalized.find((r) => r.student?.toString() === sid);
        const isAlreadyMarked = existingRecord ? existingRecord.status === 'present' : false;

        return {
          bbox: f.bbox,
          sourceWidth: f.sourceWidth || f.source_width || 640,
          sourceHeight: f.sourceHeight || f.source_height || 360,
          status: f.status,
          name: f.name || 'Student',
          usn: f.usn || '',
          confidence: f.confidence || 0,
          alreadyMarked: isAlreadyMarked,
        };
      });

      setDetectedFaces(formattedFaces);
    } catch (err) {
      console.warn('Continuous frame recognition error:', err.message);
      setError(err.response?.data?.message || err.message || 'Face recognition processing failed.');
      throw err;
    }
  };

  // Flight-locked continuous camera loop (150ms fast response)
  useEffect(() => {
    if (step !== 2) return;

    let isMounted = true;
    let timeoutId = null;

    const continuousLoop = async () => {
      if (!isMounted) return;

      if (!isProcessingRef.current && cameraRef.current) {
        try {
          const blob = await cameraRef.current.getFrameBlob();
          if (blob && isMounted) {
            isProcessingRef.current = true;
            await processContinuousFrame(blob);
          }
        } catch (err) {
          console.warn('Continuous loop frame drop:', err?.message || err);
        } finally {
          isProcessingRef.current = false;
        }
      }

      if (isMounted && step === 2) {
        timeoutId = setTimeout(continuousLoop, 150);
      }
    };

    timeoutId = setTimeout(continuousLoop, 150);

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [step, activeSessionId]);

  // Single manual snapshot capture fallback
  const processCapturedFrame = async (blob) => {
    setLoading(true);
    setError('');
    setSpoofError(null);

    try {
      await processContinuousFrame(blob);
      setStep(3);
      toast.success('Attendance snapshot processed!');
    } catch (err) {
      setError(err.response?.data?.message || 'Face recognition processing failed.');
      toast.error('Processing failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleStatus = (studentId) => {
    const sid = studentId?.toString();
    setRecords((prev) =>
      prev.map((r) => {
        const rSid = r.student?.toString();
        return rSid === sid
          ? { ...r, status: r.status === 'present' ? 'absent' : 'present' }
          : r;
      })
    );
  };

  const submitAttendance = async () => {
    setLoading(true);
    try {
      await api.put(`/attendance/draft/${result.sessionId}`, { records });
      await api.post(`/attendance/submit/${result.sessionId}`);
      toast.success('Attendance session submitted successfully!');
      navigate('/teacher');
    } catch (err) {
      setError(err.response?.data?.message || 'Submit failed');
      toast.error('Submit failed');
    } finally {
      setLoading(false);
    }
  };

  const presentList = records.filter((r) => r.status === 'present');
  const absentList = records.filter((r) => r.status === 'absent');
  const unregisteredCount = detectedFaces.filter((f) => f.status === 'unknown' || !f.name || f.name === 'Unknown').length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-blue-800 text-white p-6 rounded-3xl shadow-lg flex justify-between items-center flex-wrap gap-4">
        <div>
          <span className="bg-purple-500/30 text-purple-200 text-xs px-3 py-1 rounded-full uppercase font-bold tracking-wider">
            AI Face Recognition & Photo Attendance
          </span>
          <h1 className="text-3xl font-extrabold mt-2">Take Class Attendance</h1>
          <p className="text-purple-200 text-sm mt-1">
            Real-time video detection or manual photo upload for automatic attendance marking
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-2xl text-sm font-semibold shadow-sm">
          {error}
        </div>
      )}

      {/* SPOOF DETECTED REJECTION SCREEN */}
      {spoofError && (
        <motion.div
          className="bg-rose-900 text-white p-8 rounded-3xl border-2 border-rose-500 shadow-2xl text-center space-y-4"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          <div className="text-5xl animate-bounce">🚫</div>
          <h2 className="text-2xl font-black text-rose-200 uppercase tracking-wider">
            {spoofError.title}
          </h2>
          <p className="text-rose-100 max-w-lg mx-auto text-sm font-medium">
            {spoofError.message}
          </p>
          <div className="inline-block bg-rose-950 px-4 py-2 rounded-xl text-xs font-mono border border-rose-700">
            Anti-Spoof Liveness Score: {(spoofError.score * 100).toFixed(1)}% (Threshold: 35%)
          </div>
          <div>
            <button
              onClick={() => { setSpoofError(null); setStep(2); }}
              className="btn btn-secondary bg-white text-rose-900 font-bold px-6 py-2.5 rounded-xl hover:bg-rose-50 shadow-md"
            >
              🔄 Try Again with Live Person
            </button>
          </div>
        </motion.div>
      )}

      {/* Step 1: Clean Class Selection Form */}
      {step === 1 && !spoofError && (
        <div className="bg-white dark:bg-gray-900 p-8 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm max-w-xl mx-auto space-y-5">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-3 flex items-center gap-2">
            <span>📋</span> Select Class & Subject Details
          </h2>

          <div>
            <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase mb-2 tracking-wide">Department</label>
            <select
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold text-gray-800 dark:text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none transition-all"
              value={selection.department}
              onChange={(e) => setSelection({ ...selection, department: e.target.value, semester: '', section: '', subject: '' })}
            >
              <option value="" className="text-gray-500">Select Department</option>
              {departments.map((d) => <option key={d._id} value={d._id} className="text-gray-900 dark:text-gray-100">{d.name} ({d.code})</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase mb-2 tracking-wide">Semester</label>
            <select
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold text-gray-800 dark:text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none transition-all"
              value={selection.semester}
              onChange={(e) => setSelection({ ...selection, semester: e.target.value, section: '', subject: '' })}
            >
              <option value="" className="text-gray-500">Select Semester</option>
              {semesters.map((s) => <option key={s._id} value={s._id} className="text-gray-900 dark:text-gray-100">Semester {s.number}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase mb-2 tracking-wide flex justify-between items-center">
              <span>Section(s) — Select 2 for Combine Class</span>
              {selection.sections.length >= 2 && (
                <span className="text-purple-600 dark:text-purple-400 font-extrabold normal-case">⚡ Combine Class ({selection.sections.length} Sections)</span>
              )}
            </label>
            <div className="flex flex-wrap gap-2.5">
              {sections.map((s) => {
                const isSelected = selection.sections.includes(s._id);
                return (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSelection(prev => ({
                          ...prev,
                          sections: prev.sections.filter(id => id !== s._id)
                        }));
                      } else {
                        setSelection(prev => ({
                          ...prev,
                          sections: [...prev.sections, s._id]
                        }));
                      }
                    }}
                    className={`px-4 py-2.5 rounded-xl text-sm font-extrabold border-2 transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-purple-600 border-purple-600 text-white shadow-md shadow-purple-500/20'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-purple-300'
                    }`}
                  >
                    <span>{isSelected ? '✓' : '+'}</span>
                    Section {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase mb-2 tracking-wide">Allocated Subject</label>
            <select
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold text-gray-800 dark:text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 focus:outline-none transition-all"
              value={selection.subject}
              onChange={(e) => setSelection({ ...selection, subject: e.target.value })}
            >
              <option value="" className="text-gray-500">Select Subject</option>
              {subjects.map((s) => <option key={s._id} value={s._id} className="text-gray-900 dark:text-gray-100">{s.name} ({s.code})</option>)}
            </select>
          </div>

          <div className="pt-2 space-y-3">
            <button
              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold py-3.5 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={startCameraStep}
              disabled={!selection.department || !selection.semester || !selection.sections?.length || !selection.subject || loading}
            >
              <span>📷</span> Start Live Camera Face Recognition
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-gray-200 dark:border-gray-800"></div>
              <span className="flex-shrink mx-3 text-xs text-gray-400 font-bold uppercase">OR</span>
              <div className="flex-grow border-t border-gray-200 dark:border-gray-800"></div>
            </div>

            <label className={`w-full border-2 border-dashed border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 font-extrabold py-3.5 rounded-2xl cursor-pointer transition-all flex items-center justify-center gap-2 ${
              (!selection.department || !selection.semester || !selection.sections?.length || !selection.subject || loading) ? 'opacity-50 pointer-events-none' : ''
            }`}>
              <span>🖼️</span> Manually Upload Photo to Mark Attendance
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            </label>
          </div>
        </div>
      )}

      {/* Step 2: Camera Capture with Live Face Overlay & Unregistered Counter */}
      {step === 2 && !spoofError && (
        <div className="space-y-6">
          <div className="bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 p-5 rounded-3xl flex justify-between items-center flex-wrap gap-2">
            <div>
              <p className="text-purple-900 dark:text-purple-200 font-extrabold text-base flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-purple-600 animate-pulse"></span>
                Continuous Face Recognition Active — Point Camera at Students
              </p>
              <div className="flex items-center gap-4 text-xs text-purple-700 dark:text-purple-300 mt-1 font-bold">
                <span>🟢 Present: {records.filter((r) => r.status === 'present').length} / {records.length || 0}</span>
                <span className="text-rose-600 dark:text-rose-400">🔴 Unregistered Faces: {unregisteredCount}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {records.length > 0 && (
                <button
                  onClick={() => setStep(3)}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <span>📋</span> Review & Submit ({records.filter((r) => r.status === 'present').length} Present) →
                </button>
              )}
              <button onClick={() => setStep(1)} className="text-xs font-bold text-purple-700 dark:text-purple-300 hover:underline">
                ← Back
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm relative">
            <CameraCapture
              ref={cameraRef}
              mode="video"
              autoStart={true}
              onCaptureComplete={processCapturedFrame}
              faces={detectedFaces}
            />
          </div>

          {loading && (
            <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-indigo-100 dark:border-indigo-900 text-center space-y-2 shadow-sm">
              <span className="text-3xl animate-spin inline-block">⚙️</span>
              <p className="font-extrabold text-indigo-900 dark:text-indigo-200 text-base">
                Running Anti-Spoof Liveness & Face Recognition...
              </p>
              <p className="text-xs text-indigo-600 dark:text-indigo-400">
                Checking for screen replays, printed photos, and matching face embeddings.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Results Overview with Present & Absent Student Lists */}
      {step === 3 && result && !spoofError && (
        <div className="space-y-6">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-gray-900 p-5 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm text-center">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Class Strength</p>
              <p className="text-3xl font-black text-gray-900 dark:text-white mt-1">{result.summary?.total || records.length}</p>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-5 rounded-3xl text-center">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">Present Count</p>
              <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{presentList.length}</p>
            </div>
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-5 rounded-3xl text-center">
              <p className="text-xs font-bold text-rose-700 dark:text-rose-300 uppercase tracking-wider">Absent Count</p>
              <p className="text-3xl font-black text-rose-600 dark:text-rose-400 mt-1">{absentList.length}</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-5 rounded-3xl text-center">
              <p className="text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">Unregistered / Unknown</p>
              <p className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">{result.summary?.unknownFaces || 0}</p>
            </div>
          </div>

          {/* Detailed Lists for Present and Absent Students */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* PRESENT STUDENTS LIST */}
            <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-emerald-100 dark:border-emerald-900 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 dark:border-gray-800 pb-3">
                <h2 className="text-lg font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping"></span>
                  Present Students ({presentList.length})
                </h2>
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {presentList.map((r) => (
                  <div key={r.student} className="flex justify-between items-center p-3 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 rounded-2xl hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors">
                    <div className="flex items-center gap-3">
                      {r.profilePhoto ? (
                        <img
                          src={r.profilePhoto}
                          alt={r.studentName}
                          className="w-10 h-10 rounded-full object-cover border-2 border-emerald-300 dark:border-emerald-700 shadow-sm"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-emerald-200 dark:bg-emerald-800 flex items-center justify-center text-emerald-800 dark:text-emerald-200 font-bold text-sm border-2 border-emerald-300 dark:border-emerald-700">
                          {(r.studentName || '?').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white text-sm">{r.studentName}</p>
                        <div className="flex items-center gap-2 text-xs font-mono text-gray-500 dark:text-gray-400">
                          <span>{r.usn || 'N/A'}</span>
                          {r.markedTime && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-semibold">🕒 {r.markedTime}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold px-2.5 py-1 rounded-full">
                        🟢 {r.confidence ? `${r.confidence}% Match` : 'Present'}
                      </span>
                      <button
                        onClick={() => toggleStatus(r.student)}
                        className="text-xs font-bold text-gray-400 hover:text-rose-600 underline px-1"
                        title="Mark Absent"
                      >
                        Mark Absent
                      </button>
                    </div>
                  </div>
                ))}
                {presentList.length === 0 && <p className="text-center text-gray-400 py-6 text-sm italic">No registered students recognized in photo</p>}
              </div>
            </div>

            {/* ABSENT STUDENTS LIST */}
            <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-rose-100 dark:border-rose-900 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 dark:border-gray-800 pb-3">
                <h2 className="text-lg font-bold text-rose-800 dark:text-rose-300 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-500"></span>
                  Absent Students ({absentList.length})
                </h2>
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {absentList.map((r) => (
                  <div key={r.student} className="flex justify-between items-center p-3 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 rounded-2xl hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors">
                    <div className="flex items-center gap-3">
                      {r.profilePhoto ? (
                        <img
                          src={r.profilePhoto}
                          alt={r.studentName}
                          className="w-10 h-10 rounded-full object-cover border-2 border-rose-300 dark:border-rose-700 shadow-sm grayscale opacity-70"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-rose-200 dark:bg-rose-800 flex items-center justify-center text-rose-800 dark:text-rose-200 font-bold text-sm border-2 border-rose-300 dark:border-rose-700">
                          {(r.studentName || '?').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white text-sm">{r.studentName}</p>
                        <p className="text-xs font-mono text-gray-500 dark:text-gray-400">{r.usn || 'N/A'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="bg-rose-100 dark:bg-rose-900 text-rose-800 dark:text-rose-200 text-[11px] font-bold px-2.5 py-1 rounded-full">
                        🔴 Absent
                      </span>
                      <button
                        onClick={() => toggleStatus(r.student)}
                        className="text-xs font-bold text-emerald-600 hover:text-emerald-700 underline px-1"
                        title="Mark Present"
                      >
                        Mark Present
                      </button>
                    </div>
                  </div>
                ))}
                {absentList.length === 0 && <p className="text-center text-gray-400 py-6 text-sm italic">100% Attendance! No absentees.</p>}
              </div>
            </div>
          </div>

          <div className="flex justify-between items-center pt-4">
            <button
              onClick={() => setStep(2)}
              className="btn btn-secondary px-6 py-3 text-sm"
            >
              🔄 Retake Camera Photo
            </button>
            <button
              className="btn btn-primary px-8 py-3.5 text-base shadow-lg disabled:opacity-50"
              onClick={submitAttendance}
              disabled={loading}
            >
              {loading ? 'Submitting Record...' : 'Submit Final Attendance Session'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
