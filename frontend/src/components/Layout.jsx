import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const AdminIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
    <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
  </svg>
);
const UsersIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);
const BookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
  </svg>
);
const CalendarIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);
const ChartIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
    <line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>
  </svg>
);
const AttendanceIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
  </svg>
);
const SettingsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M19.07 19.07l-1.41-1.41M4.93 19.07l1.41-1.41M12 2v2M12 20v2M2 12h2M20 12h2"/>
  </svg>
);
const HomeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);
const CameraIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
  </svg>
);
const ReportIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
  </svg>
);
const PersonIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
  </svg>
);
const BellIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
  </svg>
);
const LogoutIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
  </svg>
);

const navConfig = {
  admin: [
    { to: '/admin#overview', label: 'Overview', icon: <AdminIcon /> },
    { to: '/admin#departments', label: 'Departments', icon: <HomeIcon /> },
    { to: '/admin#teachers', label: 'Teachers', icon: <UsersIcon /> },
    { to: '/admin#students', label: 'Students', icon: <PersonIcon /> },
    { to: '/admin#subjects', label: 'Subject Allocation', icon: <BookIcon /> },
    { to: '/admin#classrooms', label: 'Classrooms', icon: <HomeIcon /> },
    { to: '/admin#timetable', label: 'Timetable Matrix', icon: <CalendarIcon /> },
    { to: '/admin#events', label: 'Events & Holidays', icon: <CalendarIcon /> },
    { to: '/admin#leaves', label: 'Leave Management', icon: <AttendanceIcon /> },
    { to: '/admin#reports', label: 'Reports', icon: <ReportIcon /> },
    { to: '/admin#analytics', label: 'Analytics', icon: <ChartIcon /> },
  ],
  teacher: [
    { to: '/teacher#dashboard', label: 'Dashboard', icon: <AdminIcon /> },
    { to: '/teacher#timetable', label: 'Timetable Matrix', icon: <CalendarIcon /> },
    { to: '/teacher#reports', label: 'Attendance Reports', icon: <ReportIcon /> },
    { to: '/teacher/attendance', label: 'Take Attendance', icon: <CameraIcon /> },
  ],
  student: [
    { to: '/student#dashboard', label: 'Dashboard', icon: <AdminIcon /> },
    { to: '/student#timetable', label: 'Timetable Matrix', icon: <CalendarIcon /> },
    { to: '/student#reports', label: 'Download Reports', icon: <ReportIcon /> },
    { to: '/student#leave', label: 'Apply Leave', icon: <AttendanceIcon /> },
    { to: '/student/face-register', label: 'Profile & Face AI', icon: <PersonIcon /> },
  ],
};

const roleMeta = {
  admin: { label: 'Admin Panel', sub: 'Super Administrator', color: '#7c3aed' },
  teacher: { label: 'Teacher Panel', sub: 'Faculty Member', color: '#3b82f6' },
  student: { label: 'Student Panel', sub: 'Enrolled Student', color: '#10b981' },
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const links = navConfig[user?.role] || [];
  const meta = roleMeta[user?.role] || {};

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });

  const initials = user?.name
    ? user.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : '??';

  const currentHash = location.hash || (user?.role === 'admin' ? '#overview' : (user?.role === 'teacher' ? '#dashboard' : '#dashboard'));

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--main-bg)' }}>
      {/* ── Single Unified Left Sidebar ── */}
      <aside style={{
        width: 230,
        minWidth: 230,
        background: 'var(--sidebar-bg)',
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid #1a2538',
        position: 'sticky',
        top: 0,
        height: '100vh',
        overflowY: 'auto',
      }}>
        {/* Logo */}
        <div style={{ padding: '20px 18px 16px', borderBottom: '1px solid #1a2538' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, boxShadow: '0 4px 12px rgba(124,58,237,0.4)',
            }}>🎓</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.01em' }}>
                KLE Tech
              </div>
              <div style={{ fontSize: 10.5, color: '#4a6080', fontWeight: 600 }}>
                Attendance System
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
          {links.map((link) => {
            const linkHash = link.to.includes('#') ? '#' + link.to.split('#')[1] : '';
            const linkPath = link.to.split('#')[0];
            const isLinkActive = linkHash
              ? location.pathname === linkPath && currentHash === linkHash
              : location.pathname === link.to;

            return (
              <a
                key={link.to}
                href={link.to}
                onClick={(e) => {
                  e.preventDefault();
                  if (link.to.includes('#')) {
                    const [path, hash] = link.to.split('#');
                    if (location.pathname !== path) {
                      navigate(link.to);
                    } else {
                      window.location.hash = hash;
                      navigate(`${path}#${hash}`, { replace: true });
                    }
                  } else {
                    navigate(link.to);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9.5px 12px',
                  borderRadius: 9,
                  fontSize: 12.5,
                  fontWeight: isLinkActive ? 700 : 500,
                  color: isLinkActive ? 'white' : '#7a8fa6',
                  background: isLinkActive ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : 'transparent',
                  boxShadow: isLinkActive ? '0 4px 14px rgba(124,58,237,0.35)' : 'none',
                  textDecoration: 'none',
                  marginBottom: 3,
                  transition: 'all 0.15s',
                  cursor: 'pointer',
                }}
              >
                <span style={{ opacity: 0.9, flexShrink: 0 }}>{link.icon}</span>
                <span>{link.label}</span>
              </a>
            );
          })}
        </nav>

        {/* User Profile Footer */}
        <div style={{
          padding: '14px 16px',
          borderTop: '1px solid #1a2538',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'rgba(22, 31, 46, 0.4)',
        }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9, flexShrink: 0,
            background: `${meta.color}22`,
            border: `1.5px solid ${meta.color}44`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 800, color: meta.color,
          }}>
            {initials}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name || 'User'}
            </div>
            <div style={{ fontSize: 10.5, color: '#4a6080' }}>{user?.usn || user?.employeeId || user?.email?.split('@')[0] || ''}</div>
          </div>
          <button onClick={handleLogout} title="Logout" style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: '#4a6080', padding: 4, borderRadius: 6,
            display: 'flex', alignItems: 'center',
            transition: 'color 0.15s',
          }}
            onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
            onMouseLeave={e => e.currentTarget.style.color = '#4a6080'}
          >
            <LogoutIcon />
          </button>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top Header */}
        <header style={{
          background: 'var(--sidebar-bg)',
          borderBottom: '1px solid #1a2538',
          padding: '0 28px',
          height: 58,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          zIndex: 40,
          flexShrink: 0,
        }}>
          <div style={{ fontSize: 13, color: '#7a8fa6', fontWeight: 600 }}>
            Smart Attendance System
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {/* Date Badge */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: '#161f2e', border: '1px solid #1e2d40',
              borderRadius: 8, padding: '5px 12px',
              fontSize: 12, color: '#7a8fa6', fontWeight: 500,
            }}>
              <CalendarIcon />
              {today}
            </div>

            {/* Notification Bell */}
            <button style={{
              background: '#161f2e', border: '1px solid #1e2d40',
              borderRadius: 8, padding: '6px 10px',
              color: '#7a8fa6', cursor: 'pointer', position: 'relative',
              display: 'flex', alignItems: 'center',
            }}>
              <BellIcon />
              <span style={{
                position: 'absolute', top: 4, right: 4,
                width: 7, height: 7, borderRadius: '50%',
                background: '#ef4444', border: '1.5px solid var(--sidebar-bg)',
              }} />
            </button>

            {/* Profile Avatar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: `${meta.color}22`,
                border: `1.5px solid ${meta.color}55`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 800, color: meta.color,
              }}>
                {initials}
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#e2e8f0', lineHeight: 1.2 }}>{user?.name || 'User'}</div>
                <div style={{ fontSize: 10.5, color: '#4a6080' }}>{meta.sub}</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page View Container */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
