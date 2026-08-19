import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const getInitialRole = () => {
    if (location.pathname.includes('teacher')) return 'teacher';
    if (location.pathname.includes('student')) return 'student';
    return 'admin';
  };

  const [activeRole, setActiveRole] = useState(getInitialRole());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRoleChange = (role) => {
    setActiveRole(role);
    setEmail('');
    setPassword('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password, activeRole);
      if (user.role === 'admin') navigate('/admin');
      else if (user.role === 'teacher') navigate('/teacher');
      else navigate('/student');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const themeConfig = {
    admin: {
      title: 'Admin Portal',
      subtitle: 'Department configuration and faculty control',
      bgGradient: 'from-slate-950 via-indigo-950 to-blue-950',
      cardBorder: 'border-blue-500/30',
      badgeBg: 'bg-blue-500/20 text-blue-300',
      buttonBg: 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20',
      icon: '🛡️',
    },
    teacher: {
      title: 'Faculty Member Portal',
      subtitle: 'Class schedules, AI video face verification, and attendance submission',
      bgGradient: 'from-slate-950 via-purple-950 to-indigo-950',
      cardBorder: 'border-purple-500/30',
      badgeBg: 'bg-purple-500/20 text-purple-300',
      buttonBg: 'bg-purple-600 hover:bg-purple-700 shadow-purple-500/20',
      icon: '👨‍🏫',
    },
    student: {
      title: 'Student Portal',
      subtitle: 'Attendance dashboard, face embeddings status, and subject breakdown',
      bgGradient: 'from-slate-950 via-emerald-950 to-teal-950',
      cardBorder: 'border-emerald-500/30',
      badgeBg: 'bg-emerald-500/20 text-emerald-300',
      buttonBg: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20',
      icon: '🎓',
    },
  };

  const currentTheme = themeConfig[activeRole];

  return (
    <div className={`min-h-screen flex flex-col justify-center items-center bg-gradient-to-br ${currentTheme.bgGradient} p-4 transition-all duration-300 relative overflow-hidden`}>
      {/* Background Subtle Glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md space-y-6 relative z-10">
        {/* Role Switcher Pills */}
        <div className="bg-white/10 backdrop-blur-xl p-1.5 rounded-2xl flex border border-white/10 shadow-2xl">
          {[
            { id: 'admin', label: 'Admin', icon: '🛡️' },
            { id: 'teacher', label: 'Teacher', icon: '👨‍🏫' },
            { id: 'student', label: 'Student', icon: '🎓' },
          ].map((r) => (
            <button
              key={r.id}
              onClick={() => handleRoleChange(r.id)}
              className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                activeRole === r.id
                  ? 'bg-white text-gray-900 shadow-lg scale-[1.02]'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <span>{r.icon}</span> {r.label}
            </button>
          ))}
        </div>

        {/* Main Glassmorphic Card */}
        <div className={`bg-white/95 backdrop-blur-2xl p-8 rounded-3xl shadow-2xl border ${currentTheme.cardBorder} space-y-6`}>
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gray-100 flex items-center justify-center text-3xl shadow-inner">
              {currentTheme.icon}
            </div>
            <span className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${currentTheme.badgeBg}`}>
              {activeRole} Access
            </span>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">{currentTheme.title}</h1>
            <p className="text-xs text-gray-500">{currentTheme.subtitle}</p>
          </div>

          {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-2xl text-xs font-bold text-center">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold text-gray-600 uppercase mb-1">
                {activeRole === 'student' ? 'User ID / USN or Email' : 'Email Address'}
              </label>
              <input
                type="text"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none bg-gray-50/50"
                placeholder={activeRole === 'student' ? 'e.g. CS2026001 or name@college.edu' : 'name@college.edu'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {activeRole === 'student' && (
                <p className="text-[10px] text-gray-400 mt-1">Credentials provided by Institution Administration</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-extrabold text-gray-600 uppercase mb-1">Password</label>
              <input
                type="password"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none bg-gray-50/50"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className={`w-full ${currentTheme.buttonBg} text-white font-extrabold py-3.5 rounded-2xl transition-all shadow-lg text-sm disabled:opacity-50`}
              disabled={loading}
            >
              {loading ? 'Authenticating...' : `Sign In to ${activeRole.toUpperCase()} Portal`}
            </button>
          </form>

          {activeRole === 'student' && (
            <div className="text-center pt-2 border-t">
              <p className="text-xs text-gray-500">
                New Student?{' '}
                <Link to="/register" className="text-emerald-600 font-extrabold hover:underline">
                  Create Student Account &amp; Register Face
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
