import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';

export default function Register() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [sections, setSections] = useState([]);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '', usn: '', email: '', mobile: '', password: '',
    department: '', semester: '', section: '', otp: '',
  });

  useEffect(() => {
    api.get('/common/departments').then((r) => setDepartments(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (form.department) {
      api.get(`/common/semesters?department=${form.department}`).then((r) => setSemesters(r.data)).catch(() => {});
    }
  }, [form.department]);

  useEffect(() => {
    if (form.department && form.semester) {
      api.get(`/common/sections?department=${form.department}&semester=${form.semester}`).then((r) => setSections(r.data)).catch(() => {});
    }
  }, [form.department, form.semester]);

  const update = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const sendOTP = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register/send-otp', { email: form.email });
      setInfoMsg(data.message || 'Verification OTP sent to your email address. Please enter the 6-digit OTP code below.');
      update('otp', ''); // Keep OTP field empty so user must fill manually
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const verifyAndRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register/verify', form);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      navigate('/student/face-register');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-950 via-emerald-900 to-slate-900 p-4">
      <div className="w-full max-w-xl bg-white/95 backdrop-blur-xl p-8 rounded-3xl shadow-2xl border border-white/20">
        <div className="text-center mb-6">
          <span className="inline-block p-3 bg-emerald-100 text-emerald-700 rounded-2xl text-2xl mb-2">🎓</span>
          <h1 className="text-3xl font-extrabold text-gray-900">Student Portal Registration</h1>
          <p className="text-sm text-gray-500 mt-1">Create your student account to register your multi-angle face embeddings</p>
        </div>

        {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-2xl mb-5 text-sm font-semibold">{error}</div>}
        {infoMsg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl mb-5 text-sm font-bold">{infoMsg}</div>}

        {step === 1 ? (
          <form onSubmit={(e) => { e.preventDefault(); sendOTP(); }} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Full Name</label>
                <input className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" placeholder="e.g. Ananya Sharma" value={form.name} onChange={(e) => update('name', e.target.value)} required />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">USN Number</label>
                <input className="w-full px-4 py-2.5 border rounded-xl text-sm font-mono uppercase focus:ring-2 focus:ring-emerald-500 focus:outline-none font-bold" placeholder="1CS21001" value={form.usn} onChange={(e) => update('usn', e.target.value)} required />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Mobile Number</label>
                <input className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" placeholder="9876543210" value={form.mobile} onChange={(e) => update('mobile', e.target.value)} required />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Email Address</label>
                <input type="email" className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" placeholder="student@college.edu" value={form.email} onChange={(e) => update('email', e.target.value)} required />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Password</label>
                <input type="password" className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none" placeholder="••••••••" value={form.password} onChange={(e) => update('password', e.target.value)} required />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Department</label>
                <select className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-gray-800 bg-white" value={form.department} onChange={(e) => update('department', e.target.value)} required>
                  <option value="" className="text-gray-900">Select Dept</option>
                  {departments.map((d) => <option key={d._id} value={d._id} className="text-gray-900">{d.name} ({d.code})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Semester</label>
                <select className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-gray-800 bg-white" value={form.semester} onChange={(e) => update('semester', e.target.value)} required>
                  <option value="" className="text-gray-900">Select Semester</option>
                  {semesters.map((s) => <option key={s._id} value={s._id} className="text-gray-900">Semester {s.number}</option>)}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Section</label>
                <select className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold text-gray-800 bg-white" value={form.section} onChange={(e) => update('section', e.target.value)} required>
                  <option value="" className="text-gray-900">Select Section</option>
                  {sections.map((s) => <option key={s._id} value={s._id} className="text-gray-900">Section {s.name}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" className="w-full bg-emerald-600 text-white font-extrabold py-3 rounded-2xl hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-50" disabled={loading}>
              {loading ? 'Generating Verification OTP...' : 'Send Verification OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyAndRegister} className="space-y-4">
            <div className="text-center p-4 bg-emerald-50 rounded-2xl">
              <p className="text-sm text-emerald-900 font-medium">Verification OTP sent for <strong>{form.email}</strong></p>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 uppercase mb-2 text-center">Enter 6-Digit OTP</label>
              <input className="w-full px-4 py-3 border-2 border-emerald-300 rounded-2xl text-center text-3xl font-mono tracking-widest font-extrabold focus:ring-2 focus:ring-emerald-500 focus:outline-none" maxLength={6} value={form.otp} onChange={(e) => update('otp', e.target.value)} required />
            </div>
            <button type="submit" className="w-full bg-emerald-600 text-white font-extrabold py-3.5 rounded-2xl hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-50" disabled={loading}>
              {loading ? 'Verifying & Registering...' : 'Verify OTP & Continue to Face Registration'}
            </button>
            <button type="button" className="w-full border border-gray-300 text-gray-700 font-bold py-2.5 rounded-2xl hover:bg-gray-50" onClick={() => setStep(1)}>
              ← Back to Details
            </button>
          </form>
        )}

        <div className="mt-6 text-center border-t pt-4">
          <p className="text-sm text-gray-500">
            Already have an account? <Link to="/login/student" className="text-emerald-600 font-extrabold hover:underline">Student Sign In</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
