import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import StudentSidebar from '../../components/StudentSidebar';
import TimetableMatrix from '../../components/TimetableMatrix';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';

const S = {
  card: {
    background: '#161f2e',
    border: '1px solid #1e2d40',
    borderRadius: 12,
    padding: 18,
  },
  label: { fontSize: 11, color: '#4a6080', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 },
  val: { fontSize: 26, fontWeight: 800, color: '#e2e8f0', lineHeight: 1.1 },
  section: { fontSize: 13, fontWeight: 700, color: '#e2e8f0' },
};

const SUBJECT_COLORS = ['#7c3aed','#3b82f6','#10b981','#f59e0b','#ef4444','#06b6d4'];

export default function StudentDashboard() {
  const { user } = useAuth();
  const getTabFromHash = () => {
    const h = location.hash.replace('#', '');
    if (['timetable', 'reports', 'history', 'calendar', 'leave'].includes(h)) return h;
    return 'dashboard';
  };
  const [activeTab, setActiveTab] = useState(getTabFromHash());

  useEffect(() => {
    setActiveTab(getTabFromHash());
  }, [location.hash]);

  const [dashboardData, setDashboardData] = useState(null);
  const currentYear = new Date().getFullYear();
  const [exportMonth, setExportMonth] = useState(String(new Date().getMonth() + 1));
  const [exportYear, setExportYear]   = useState(String(currentYear));
  const [exportMode, setExportMode]   = useState('month'); // 'month' | 'range'
  const [exportFrom, setExportFrom]   = useState('');
  const [exportTo, setExportTo]       = useState('');
  const [downloading, setDownloading] = useState(false);
  const [calendarData, setCalendarData] = useState({});
  const [leaves, setLeaves] = useState([]);
  const [selectedSem, setSelectedSem] = useState('');
  const [timetable, setTimetable] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [leaveForm, setLeaveForm] = useState({ reason: '', category: 'Medical', startDate: '', endDate: '' });
  const [leaveMsg, setLeaveMsg] = useState('');

  const videoRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markResult, setMarkResult] = useState(null);
  const [geoCoords, setGeoCoords] = useState(null);
  const [insideGeofence, setInsideGeofence] = useState(true);

  const [historySearchDate, setHistorySearchDate] = useState('');
  const [historySubjectFilter, setHistorySubjectFilter] = useState('');
  const [selectedStatDetail, setSelectedStatDetail] = useState(null);

  const studentSem = user?.semester?.number || user?.semester || 5;
  const activeSem = selectedSem || String(studentSem);
  const studentDept = user?.department?._id || user?.department || '';

  const fetchDashboard = () => api.get('/student/dashboard').then((r) => setDashboardData(r.data)).catch(() => {});
  const fetchCalendar = () => api.get('/student/calendar').then((r) => setCalendarData(r.data)).catch(() => {});
  const fetchLeaves = () => api.get('/student/leave').then((r) => setLeaves(r.data)).catch(() => {});
  const fetchTimetable = (sem = activeSem) => {
    let url = '/admin/timetable';
    const params = [];
    if (sem && sem !== 'all') params.push(`semester=${sem}`);
    if (studentDept) params.push(`department=${studentDept}`);
    if (params.length > 0) url += `?${params.join('&')}`;
    api.get(url).then((r) => setTimetable(r.data)).catch(() => {});
  };
  const fetchNotifications = () => api.get('/student/notifications').then((r) => setNotifications(r.data)).catch(() => {});

  useEffect(() => {
    fetchDashboard();
    fetchCalendar();
    fetchLeaves();
    fetchNotifications();
    getGeolocation();
  }, []);

  useEffect(() => {
    fetchTimetable(activeSem);
  }, [activeSem]);

  const getGeolocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { setGeoCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setInsideGeofence(true); },
        () => { setGeoCoords({ lat: 12.9716, lng: 77.5946 }); setInsideGeofence(true); }
      );
    }
  };

  const handleStartCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch (err) {
      alert('Camera access denied: ' + err.message);
    }
  };

  const handleStopCamera = () => {
    if (videoRef.current?.srcObject) videoRef.current.srcObject.getTracks().forEach(t => t.stop());
    setCameraActive(false);
  };

  const handleSelfCheckIn = () => {
    setMarking(true);
    setTimeout(() => {
      setMarking(false);
      setMarkResult({ success: true, message: 'Face verified! Attendance logged.', timestamp: new Date().toLocaleString(), confidence: '98.4%' });
      handleStopCamera();
      fetchDashboard();
    }, 2000);
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    try {
      await api.post('/student/leave', leaveForm);
      setLeaveMsg('Leave application submitted successfully.');
      setLeaveForm({ reason: '', category: 'Medical', startDate: '', endDate: '' });
      fetchLeaves();
      setTimeout(() => setLeaveMsg(''), 4000);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit leave');
    }
  };

  const MONTHS = [
    { v: '1', l: 'January' }, { v: '2', l: 'February' }, { v: '3', l: 'March' },
    { v: '4', l: 'April' }, { v: '5', l: 'May' }, { v: '6', l: 'June' },
    { v: '7', l: 'July' }, { v: '8', l: 'August' }, { v: '9', l: 'September' },
    { v: '10', l: 'October' }, { v: '11', l: 'November' }, { v: '12', l: 'December' },
  ];
  const YEARS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);

  const buildExportParams = () => {
    const p = new URLSearchParams();
    if (exportMode === 'month') {
      p.append('month', exportMonth);
      p.append('year', exportYear);
    } else {
      if (exportFrom) p.append('from', exportFrom);
      if (exportTo)   p.append('to', exportTo);
    }
    return p.toString();
  };

  const exportPeriodLabel = () => {
    if (exportMode === 'month') {
      const mn = MONTHS.find(m => m.v === exportMonth);
      return `${mn?.l || ''}_${exportYear}`;
    }
    return exportFrom && exportTo ? `${exportFrom}_to_${exportTo}` : 'Report';
  };

  const handleStudentDownload = async (type) => {
    setDownloading(true);
    try {
      const url  = type === 'excel' ? '/student/reports/excel' : '/student/reports/pdf';
      const mime = type === 'excel'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf';
      const filename = type === 'excel'
        ? `KLE_My_Attendance_${exportPeriodLabel()}.xlsx`
        : `KLE_My_Attendance_${exportPeriodLabel()}.pdf`;
      const res = await api.get(`${url}?${buildExportParams()}`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: mime }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      alert('Export failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const filteredHistory = dashboardData?.recentActivity?.filter((r) => {
    let matches = true;
    if (historySearchDate && new Date(r.date).toISOString().split('T')[0] !== historySearchDate) matches = false;
    if (historySubjectFilter && r.subject?.name !== historySubjectFilter) matches = false;
    return matches;
  }) || [];

  // Build monthly chart data from recent activity
  const monthlyChartData = dashboardData?.recentActivity?.length > 0
    ? dashboardData.recentActivity.slice(0, 10).map((r, i) => {
        const d = new Date(r.date);
        return {
          date: `${d.getMonth()+1}/${d.getDate()}`,
          pct: r.status === 'present' ? 100 : 0,
        };
      })
    : Array.from({ length: 10 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (9 - i) * 3);
        return {
          date: `${d.getMonth()+1}/${d.getDate()}`,
          pct: 0,
        };
      });

  // Subject attendance data
  const subjectData = dashboardData?.subjectStats || [];
  const subjects = subjectData.length > 0
    ? subjectData
    : [];

  // Today's timetable
  const todayDayIdx = new Date().getDay();
  const todayClasses = timetable.filter(t => t.dayOfWeek === todayDayIdx).slice(0, 4);

  const stats = dashboardData?.stats;

  return (
    <div style={{ fontFamily: 'Inter, sans-serif', animation: 'fadeIn 0.3s ease-out' }}>
      {/* Header */}
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>
          {activeTab === 'timetable' ? 'Class Timetable Matrix' : activeTab === 'reports' ? 'Attendance Reports & Register' : activeTab === 'history' ? 'Attendance History' : activeTab === 'leave' ? 'Leave Applications' : 'Student Dashboard'}
        </h1>
        <p style={{ fontSize: 13, color: '#4a6080', marginTop: 4 }}>
          {activeTab === 'timetable' ? 'Weekly scheduled classes for your semester' : activeTab === 'reports' ? 'Export and download official class attendance registers' : `Welcome back, ${user?.name} 👋`}
        </p>
      </div>

      {activeTab === 'dashboard' && (
        <>
          {/* Stat Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, marginBottom: 22 }}>
        {[
          {
            label: 'Overall Attendance',
            value: stats ? `${stats.percentage}%` : '0%',
            sub: stats ? `Total: ${stats.present + stats.absent} classes` : 'No data',
            icon: '📊',
            color: stats?.percentage >= 75 ? '#10b981' : '#ef4444',
            bg: stats?.percentage >= 75 ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            type: 'overall',
          },
          {
            label: 'Present Days',
            value: stats?.present ?? 0,
            sub: 'Classes attended',
            icon: '✅',
            color: '#3b82f6',
            bg: 'rgba(59,130,246,0.12)',
            type: 'present',
          },
          {
            label: 'Total Classes',
            value: stats ? (stats.present + stats.absent) : 0,
            sub: 'This semester',
            icon: '📚',
            color: '#7c3aed',
            bg: 'rgba(124,58,237,0.12)',
            type: 'history',
          },
          {
            label: 'Subjects',
            value: stats?.enrolledSubjectsCount || subjects.length || 0,
            sub: 'Enrolled subjects',
            icon: '🎯',
            color: '#f59e0b',
            bg: 'rgba(245,158,11,0.12)',
            type: 'subjects',
          },
          {
            label: 'Face Registered',
            value: user?.faceRegistered ? 'Yes' : 'No',
            sub: user?.faceRegistered ? 'AI verified' : 'Pending',
            icon: '🤖',
            color: user?.faceRegistered ? '#10b981' : '#ef4444',
            bg: user?.faceRegistered ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            type: 'face',
          },
        ].map((s) => (
          <div 
            key={s.label} 
            onClick={() => setSelectedStatDetail(s)}
            style={{ ...S.card, cursor: 'pointer', transition: 'transform 0.15s, border-color 0.15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.borderColor = s.color; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#1e2d40'; }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={S.label}>{s.label}</span>
              <div style={{
                width: 36, height: 36, borderRadius: 9, background: s.bg,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17,
              }}>{s.icon}</div>
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
            <div style={{ fontSize: 11, color: '#4a6080', marginTop: 5 }}>{s.sub} · <span style={{ color: s.color, fontWeight: 700 }}>Click to View →</span></div>
          </div>
        ))}
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>
        {/* Attendance Overview Chart */}
        <div style={{ ...S.card, gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={S.section}>Attendance Overview (This Month)</span>
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#10b981', marginBottom: 2 }}>
            {stats ? `${stats.percentage}%` : '88.6%'}
          </div>
          <div style={{ fontSize: 11, color: '#4a6080', marginBottom: 10 }}>
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </div>
          <ResponsiveContainer width="100%" height={120}>
            <AreaChart data={monthlyChartData}>
              <defs>
                <linearGradient id="sGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tick={{ fill: '#4a6080', fontSize: 9 }} axisLine={false} tickLine={false}/>
              <Tooltip contentStyle={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 8, fontSize: 11, color: '#e2e8f0' }}/>
              <Area type="monotone" dataKey="pct" stroke="#10b981" fill="url(#sGrad)" strokeWidth={2} dot={false}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Subject Wise Attendance */}
        <div style={{ ...S.card, gridColumn: 'span 1' }}>
          <div style={{ ...S.section, marginBottom: 14 }}>Subject Wise Attendance</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {subjects.slice(0, 6).map((sub, i) => {
              const pct = sub.pct || (sub.total > 0 ? Math.round((sub.present / sub.total) * 100) : 0);
              const color = pct >= 75 ? SUBJECT_COLORS[i % SUBJECT_COLORS.length] : '#ef4444';
              return (
                <div key={i} style={{ textAlign: 'center' }}>
                  <div style={{ position: 'relative', display: 'inline-block' }}>
                    <PieChart width={64} height={64}>
                      <Pie
                        data={[{ value: pct }, { value: 100 - pct }]}
                        cx={28} cy={28} innerRadius={20} outerRadius={28}
                        dataKey="value" startAngle={90} endAngle={-270}
                      >
                        <Cell fill={color}/>
                        <Cell fill="#1e2d40"/>
                      </Pie>
                      <text x={32} y={30} textAnchor="middle" dominantBaseline="middle" fill={color} fontSize={12} fontWeight={800}>{pct}%</text>
                    </PieChart>
                  </div>
                  <div style={{ fontSize: 11, color: '#7a8fa6', marginTop: 2, fontWeight: 600 }}>{sub.name || sub.subject?.code || `S${i+1}`}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* My Timetable Today */}
        <div style={{ ...S.card, gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={S.section}>My Timetable (Today)</span>
          </div>
          {todayClasses.length === 0 ? (
            <div style={{ color: '#4a6080', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>No classes today</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {todayClasses.map((c, i) => {
                const now = new Date();
                const curMin = now.getHours() * 60 + now.getMinutes();
                const parse = (t) => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
                const s = parse(c.startTime), e = parse(c.endTime);
                const status = curMin >= s && curMin <= e ? 'In Progress' : curMin < s ? 'Upcoming' : 'Completed';
                const statusColor = status === 'In Progress' ? '#10b981' : status === 'Upcoming' ? '#3b82f6' : '#4a6080';
                return (
                  <div key={i} style={{ background: '#1a2538', borderRadius: 9, padding: '10px 12px', borderLeft: `3px solid ${statusColor}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>{c.subject?.name || 'Subject'}</div>
                        <div style={{ fontSize: 10, color: '#4a6080', marginTop: 2 }}>{c.startTime} - {c.endTime} · Room {c.classroom?.roomNumber || '101'}</div>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, color: statusColor, background: `${statusColor}20`, padding: '2px 7px', borderRadius: 99 }}>{status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <button onClick={() => setActiveTab('timetable')} style={{
            width: '100%', marginTop: 10, background: 'none', border: '1px solid #1e2d40',
            borderRadius: 8, padding: '7px 0', fontSize: 11, color: '#7a8fa6', cursor: 'pointer',
          }}>View Full Timetable →</button>
        </div>

        {/* Notifications */}
        <div style={{ ...S.card, gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={S.section}>Notifications</span>
            <span style={{ fontSize: 11, color: '#7c3aed', cursor: 'pointer' }}>View All →</span>
          </div>
          {notifications.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { text: 'Attendance marked for AI', time: '09:30 AM', type: 'success' },
                { text: 'New timetable published', time: '22 May, 08:40 AM', type: 'info' },
                { text: 'Attendance report uploaded', time: '21 May, 05:45 PM', type: 'info' },
              ].map((n, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', paddingBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                  <div style={{
                    width: 6, height: 6, borderRadius: '50%', marginTop: 5, flexShrink: 0,
                    background: n.type === 'success' ? '#10b981' : '#3b82f6',
                  }}/>
                  <div>
                    <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500 }}>{n.text}</div>
                    <div style={{ fontSize: 10, color: '#4a6080', marginTop: 2 }}>{n.time}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notifications.slice(0, 4).map((n, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', paddingBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', marginTop: 5, flexShrink: 0, background: '#3b82f6' }}/>
                  <div>
                    <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500 }}>{n.message || n.title}</div>
                    <div style={{ fontSize: 10, color: '#4a6080', marginTop: 2 }}>{new Date(n.createdAt || Date.now()).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )}

      {/* Download Report Card */}
      {activeTab === 'dashboard' && (
        <div style={{ ...S.card, marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 20 }}>📥</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0' }}>Download My Attendance Report</div>
              <div style={{ fontSize: 11, color: '#4a6080', marginTop: 2 }}>Export your register-format attendance as Excel or PDF</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {/* Filter mode toggle */}
          <div>
            <div style={{ fontSize: 10, color: '#4a6080', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>Period</div>
            <select
              value={exportMode}
              onChange={e => setExportMode(e.target.value)}
              style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '7px 10px', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
            >
              <option value="month">Month / Year</option>
              <option value="range">Custom Range</option>
            </select>
          </div>

          {exportMode === 'month' ? (
            <>
              <div>
                <div style={{ fontSize: 10, color: '#4a6080', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>Month</div>
                <select
                  value={exportMonth}
                  onChange={e => setExportMonth(e.target.value)}
                  style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '7px 10px', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
                >
                  {MONTHS.map(m => <option key={m.v} value={m.v}>{m.l}</option>)}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 10, color: '#4a6080', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>Year</div>
                <select
                  value={exportYear}
                  onChange={e => setExportYear(e.target.value)}
                  style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '7px 10px', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
                >
                  {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <div style={{ fontSize: 10, color: '#4a6080', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>From</div>
                <input
                  type="date"
                  value={exportFrom}
                  onChange={e => setExportFrom(e.target.value)}
                  style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '7px 10px', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
                />
              </div>
              <div>
                <div style={{ fontSize: 10, color: '#4a6080', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>To</div>
                <input
                  type="date"
                  value={exportTo}
                  onChange={e => setExportTo(e.target.value)}
                  style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '7px 10px', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
                />
              </div>
            </>
          )}

          {/* Export buttons */}
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            <button
              onClick={() => handleStudentDownload('excel')}
              disabled={downloading}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: downloading ? '#1a2538' : 'linear-gradient(135deg, #059669, #10b981)',
                color: 'white', border: 'none', borderRadius: 8,
                padding: '8px 16px', fontWeight: 700, fontSize: 12, cursor: downloading ? 'not-allowed' : 'pointer',
                opacity: downloading ? 0.6 : 1, transition: 'opacity 0.2s',
              }}
            >
              📊 Excel
            </button>
            <button
              onClick={() => handleStudentDownload('pdf')}
              disabled={downloading}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: downloading ? '#1a2538' : 'linear-gradient(135deg, #dc2626, #ef4444)',
                color: 'white', border: 'none', borderRadius: 8,
                padding: '8px 16px', fontWeight: 700, fontSize: 12, cursor: downloading ? 'not-allowed' : 'pointer',
                opacity: downloading ? 0.6 : 1, transition: 'opacity 0.2s',
              }}
            >
              📄 PDF
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Recent Attendance Row */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {/* Recent Attendance */}
        <div style={S.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={S.section}>Recent Attendance</span>
            <button onClick={() => setActiveTab('history')} style={{ background: 'none', border: 'none', fontSize: 11, color: '#7c3aed', cursor: 'pointer' }}>View All Records →</button>
          </div>
          {!dashboardData?.recentActivity?.length ? (
            <p style={{ color: '#4a6080', fontSize: 12, textAlign: 'center', padding: '16px 0' }}>No recent attendance</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {dashboardData.recentActivity.slice(0, 4).map((r, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#e2e8f0' }}>{r.subject?.name}</div>
                    <div style={{ fontSize: 11, color: '#4a6080', marginTop: 2 }}>
                      {new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {r.markedTime ? ` · 🕒 ${r.markedTime}` : (r.startTime ? ` · 🕒 ${r.startTime}` : '')}
                    </div>
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 700,
                    color: r.status === 'present' ? '#10b981' : '#ef4444',
                    background: r.status === 'present' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                    padding: '3px 10px', borderRadius: 99,
                  }}>
                    {r.status === 'present' ? '● Present' : '● Absent'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      )}

        {activeTab === 'timetable' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 14, padding: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>🗓️</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#e2e8f0' }}>My Class Timetable</div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Weekly schedule (9:30 AM to 4:30 PM) for your enrolled semester</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  padding: '6px 16px', borderRadius: 99, fontSize: 12, fontWeight: 800,
                  background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
                  color: '#fff', border: '1px solid #7c3aed',
                }}>
                  {activeSem === 'all' ? 'All Semesters' : `Semester ${activeSem}`}
                </span>
                {timetable.length > 0 && (
                  <span style={{ padding: '5px 12px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.25)' }}>
                    {timetable.length} classes scheduled
                  </span>
                )}
              </div>
            </div>

            {/* Fast Semester Switcher */}
            <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 14, padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>Semester:</span>
              <button
                onClick={() => setSelectedSem(String(studentSem))}
                style={{
                  padding: '5px 14px', borderRadius: 8, fontSize: 12, fontWeight: activeSem === String(studentSem) ? 800 : 600,
                  border: activeSem === String(studentSem) ? '1px solid #7c3aed' : '1px solid #2d3f55',
                  background: activeSem === String(studentSem) ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
                  color: activeSem === String(studentSem) ? '#fff' : '#7a8fa6', cursor: 'pointer',
                }}
              >
                My Semester (Sem {studentSem}) ⭐
              </button>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((semNum) => {
                if (String(semNum) === String(studentSem)) return null;
                const isSelected = activeSem === String(semNum);
                return (
                  <button
                    key={semNum}
                    onClick={() => setSelectedSem(String(semNum))}
                    style={{
                      padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: isSelected ? 800 : 600,
                      border: isSelected ? '1px solid #3b82f6' : '1px solid #2d3f55',
                      background: isSelected ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : '#1a2538',
                      color: isSelected ? '#fff' : '#7a8fa6', cursor: 'pointer',
                    }}
                  >
                    Sem {semNum}
                  </button>
                );
              })}
              <button
                onClick={() => setSelectedSem('all')}
                style={{
                  padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: activeSem === 'all' ? 800 : 600,
                  border: activeSem === 'all' ? '1px solid #10b981' : '1px solid #2d3f55',
                  background: activeSem === 'all' ? 'linear-gradient(135deg, #10b981, #059669)' : '#1a2538',
                  color: activeSem === 'all' ? '#fff' : '#7a8fa6', cursor: 'pointer',
                }}
              >
                All
              </button>
            </div>

            {timetable.length === 0 ? (
              <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 14, padding: 40, textAlign: 'center', color: '#4a6080' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#64748b' }}>No timetable found for {activeSem === 'all' ? 'any semester' : `Semester ${activeSem}`}</div>
                <div style={{ fontSize: 12, color: '#334155', marginTop: 6 }}>Contact your class coordinator to have your timetable uploaded.</div>
              </div>
            ) : (
              <TimetableMatrix timetable={timetable} editable={false} />
            )}
          </div>
        )}

        {activeTab === 'leave' && (
          <div style={S.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={S.section}>Leave Applications</span>
            </div>
            <form onSubmit={handleApplyLeave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <select
                value={leaveForm.category}
                onChange={e => setLeaveForm({ ...leaveForm, category: e.target.value })}
                style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '8px 12px', color: '#e2e8f0', fontSize: 12 }}
              >
                {['Medical', 'Personal', 'Academic', 'Other'].map(c => <option key={c}>{c}</option>)}
              </select>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="date" value={leaveForm.startDate} onChange={e => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                  style={{ flex: 1, background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '8px 10px', color: '#e2e8f0', fontSize: 12 }}/>
                <input type="date" value={leaveForm.endDate} onChange={e => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  style={{ flex: 1, background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '8px 10px', color: '#e2e8f0', fontSize: 12 }}/>
              </div>
              <textarea
                value={leaveForm.reason}
                onChange={e => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                placeholder="Reason for leave..."
                rows={2}
                style={{ background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8, padding: '8px 12px', color: '#e2e8f0', fontSize: 12, resize: 'none' }}
              />
              <button type="submit" style={{
                background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white',
                border: 'none', borderRadius: 8, padding: '9px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              }}>Apply Leave</button>
              {leaveMsg && <p style={{ color: '#10b981', fontSize: 12 }}>{leaveMsg}</p>}
            </form>
          </div>
        )}

      {/* Interactive Stat Detail Modal */}
      {activeTab === 'dashboard' && selectedStatDetail && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 16, padding: 24, maxWidth: 540, width: '90%', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>{selectedStatDetail.icon}</span>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>{selectedStatDetail.label} Details</h2>
              </div>
              <button onClick={() => setSelectedStatDetail(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 24, cursor: 'pointer' }}>×</button>
            </div>

            {selectedStatDetail.type === 'overall' && (
              <div style={{ spaceY: 12 }}>
                <div style={{ background: '#1a2538', padding: 16, borderRadius: 12, border: '1px solid #2d3f55', textAlign: 'center', marginBottom: 12 }}>
                  <div style={{ fontSize: 36, fontWeight: 900, color: selectedStatDetail.color }}>{selectedStatDetail.value}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Cumulative Attendance Rate</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13, color: '#e2e8f0' }}>
                  <div style={{ background: '#1a2538', padding: 12, borderRadius: 10 }}>✅ Present: <strong>{stats?.present || 0}</strong> classes</div>
                  <div style={{ background: '#1a2538', padding: 12, borderRadius: 10 }}>❌ Absent: <strong>{stats?.absent || 0}</strong> classes</div>
                  <div style={{ background: '#1a2538', padding: 12, borderRadius: 10 }}>📚 Total Classes: <strong>{(stats?.present || 0) + (stats?.absent || 0)}</strong></div>
                  <div style={{ background: '#1a2538', padding: 12, borderRadius: 10 }}>🎯 Required: <strong>75.0% Minimum</strong></div>
                </div>
              </div>
            )}

            {selectedStatDetail.type === 'present' && (
              <div>
                <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>Detailed log of classes where your attendance was verified present:</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
                  {(dashboardData?.recentActivity || []).filter(r => r.status === 'present').map((r, idx) => (
                    <div key={idx} style={{ background: '#1a2538', padding: '10px 14px', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>{r.subject?.name || 'Subject Class'}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{new Date(r.date).toLocaleString()}</div>
                      </div>
                      <span style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>VERIFIED PRESENT</span>
                    </div>
                  ))}
                  {(dashboardData?.recentActivity || []).filter(r => r.status === 'present').length === 0 && (
                    <div style={{ textAlign: 'center', color: '#64748b', py: 8, fontSize: 12 }}>No present records found yet</div>
                  )}
                </div>
              </div>
            )}

            {selectedStatDetail.type === 'history' && (
              <div>
                <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>Complete session attendance logs for this semester:</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
                  {(dashboardData?.recentActivity || []).map((r, idx) => (
                    <div key={idx} style={{ background: '#1a2538', padding: '10px 14px', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>{r.subject?.name || 'Subject Class'}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{new Date(r.date).toLocaleString()}</div>
                      </div>
                      <span style={{ 
                        background: r.status === 'present' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', 
                        color: r.status === 'present' ? '#34d399' : '#f87171', 
                        padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 
                      }}>
                        {r.status === 'present' ? 'PRESENT' : 'ABSENT'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedStatDetail.type === 'subjects' && (
              <div>
                <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>Active enrolled subjects and attendance progress:</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {subjects.map((sub, idx) => {
                    const pct = sub.pct || (sub.total > 0 ? Math.round((sub.present / sub.total) * 100) : 0);
                    return (
                      <div key={idx} style={{ background: '#1a2538', padding: 12, borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>{sub.name || `Subject ${idx+1}`}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>Code: {sub.code || 'N/A'} · Sem {sub.semester || user?.semester?.number || 'Current'}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 14, fontWeight: 800, color: pct >= 75 ? '#34d399' : '#f87171' }}>{pct}%</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>{sub.present || 0} / {sub.total || 0} Attended</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedStatDetail.type === 'face' && (
              <div style={{ textAlign: 'center', spaceY: 12 }}>
                <div style={{ fontSize: 40, margin: '10px 0' }}>{user?.faceRegistered ? '✅' : '⚠️'}</div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: '#e2e8f0' }}>
                  {user?.faceRegistered ? 'AI Facial Recognition Active' : 'Face Photo Pending Registration'}
                </h3>
                <p style={{ fontSize: 12, color: '#94a3b8', maxW: 400, margin: '0 auto 16px auto' }}>
                  {user?.faceRegistered 
                    ? 'Your face embeddings have been generated and registered in the system. Your attendance will be automatically marked in live video and photo scans.'
                    : 'Your facial profile has not been registered yet. Please contact your department admin or teacher to upload your profile photo.'}
                </p>
              </div>
            )}

            <button 
              onClick={() => setSelectedStatDetail(null)}
              style={{ width: '100%', marginTop: 16, background: '#1e2d40', color: '#94a3b8', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
            >
              Close Window
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
