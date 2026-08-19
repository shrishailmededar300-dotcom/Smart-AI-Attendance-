import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { formatTime12Hour } from '../../utils/timeFormat';
import TimetableMatrix from '../../components/TimetableMatrix';
import Reports from './Reports';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend
} from 'recharts';

const S = {
  card: {
    background: '#161f2e',
    border: '1px solid #1e2d40',
    borderRadius: 12,
    padding: 20,
  },
  label: { fontSize: 11, color: '#4a6080', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 },
  val: { fontSize: 28, fontWeight: 800, color: '#e2e8f0', lineHeight: 1.1 },
  section: { fontSize: 13, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 },
};

const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const getTabFromHash = () => {
    const h = location.hash.replace('#', '');
    if (h === 'timetable') return 'timetable';
    if (h === 'reports') return 'reports';
    return 'dashboard';
  };
  const [activeTab, setActiveTab] = useState(getTabFromHash());

  useEffect(() => {
    setActiveTab(getTabFromHash());
  }, [location.hash]);

  const [todayClasses, setTodayClasses] = useState([]);
  const [weeklyClasses, setWeeklyClasses] = useState([]);
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);

  // Timetable Matrix tab state
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedSem, setSelectedSem] = useState('7');
  const [timetableData, setTimetableData] = useState([]);

  const fetchDashboardData = () => {
    api.get('/attendance/today-classes').then((r) => setTodayClasses(r.data)).catch(() => {});
    api.get('/attendance/weekly-classes').then((r) => setWeeklyClasses(r.data)).catch(() => {});
    api.get('/attendance/history').then((r) => setHistory(r.data.slice(0, 10))).catch(() => {});
    api.get('/admin/events').then((r) => setEvents(r.data)).catch(() => {});
    api.get('/common/departments').then((r) => {
      setDepartments(r.data);
      if (r.data.length > 0 && !selectedDept) setSelectedDept(r.data[0]._id);
    }).catch(() => {});
  };

  const fetchTimetableMatrix = (dept = selectedDept, sem = selectedSem) => {
    let url = '/admin/timetable';
    const params = [];
    if (dept) params.push(`department=${dept}`);
    if (sem) params.push(`semester=${sem}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    api.get(url).then((r) => setTimetableData(r.data)).catch(() => {});
  };

  useEffect(() => { fetchDashboardData(); }, []);

  useEffect(() => {
    if (selectedDept || selectedSem) {
      fetchTimetableMatrix(selectedDept, selectedSem);
    }
  }, [selectedDept, selectedSem]);

  const getClassStatus = (startTime, endTime) => {
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    const parse = (t) => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const s = parse(startTime), e = parse(endTime);
    if (cur >= s && cur <= e) return 'active';
    if (cur < s) return 'upcoming';
    return 'done';
  };

  // Build weekly attendance chart data from actual session history
  const weeklyChartData = DAY_NAMES.slice(1, 7).map((day, i) => {
    const dayIdx = i + 1;
    const matchingSessions = history.filter(s => new Date(s.date).getDay() === dayIdx);
    let present = 0, absent = 0;
    matchingSessions.forEach(s => {
      present += s.records?.filter(r => r.status === 'present').length || 0;
      absent += s.records?.filter(r => r.status === 'absent').length || 0;
    });
    return { day, present, absent };
  });

  // Build subject attendance data from history
  const subjectMap = {};
  history.forEach(s => {
    const name = s.subject?.name || 'Unknown';
    const present = s.records?.filter(r => r.status === 'present').length || 0;
    const total = s.records?.length || 0;
    if (!subjectMap[name]) subjectMap[name] = { present: 0, total: 0 };
    subjectMap[name].present += present;
    subjectMap[name].total += total;
  });
  const subjectChartData = Object.entries(subjectMap).slice(0, 4).map(([name, d]) => ({
    name: name.length > 14 ? name.slice(0, 12) + '..' : name,
    pct: d.total > 0 ? Math.round((d.present / d.total) * 100) : 0,
  }));

  // Real DB-based stats
  const totalStudents = todayClasses.reduce((acc, c) => acc + (c.expectedCount || 0), 0);
  const presentToday = history.length > 0 ? (history[0]?.records?.filter(r => r.status === 'present').length || 0) : 0;
  const absentToday = totalStudents > presentToday ? totalStudents - presentToday : 0;
  const attendancePct = totalStudents > 0 ? Math.round((presentToday / totalStudents) * 100) : (history.length > 0 ? 100 : 0);

  // Donut data for class performance
  const donutData = [
    { name: 'Present', value: attendancePct, color: '#10b981' },
    { name: 'Absent', value: totalStudents > 0 ? Math.round((absentToday / totalStudents) * 100) : 0, color: '#ef4444' },
  ];

  const COLORS = ['#10b981','#ef4444','#f59e0b'];

  const today = new Date();
  const todayStr = today.toLocaleDateString('en-US', { weekday:'long', month:'short', day:'numeric', year:'numeric' });

  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      {activeTab === 'reports' ? (
        <Reports />
      ) : activeTab === 'timetable' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 14, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>🗓️</span> Class Timetable Matrix (Faculty View)
            </div>

            {/* Department Selector */}
            {departments.length > 0 && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>1. Select Department:</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {departments.map((d) => (
                    <button
                      key={d._id}
                      onClick={() => setSelectedDept(d._id)}
                      style={{
                        padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: selectedDept === d._id ? 800 : 600,
                        border: selectedDept === d._id ? '1px solid #7c3aed' : '1px solid #2d3f55',
                        background: selectedDept === d._id ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
                        color: selectedDept === d._id ? '#fff' : '#7a8fa6', cursor: 'pointer',
                      }}
                    >
                      {d.name} ({d.code})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Semester Selector */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>2. Select Assigned Semester:</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  onClick={() => setSelectedSem('all')}
                  style={{
                    padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: selectedSem === 'all' ? 800 : 600,
                    border: selectedSem === 'all' ? '1px solid #7c3aed' : '1px solid #2d3f55',
                    background: selectedSem === 'all' ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
                    color: selectedSem === 'all' ? '#fff' : '#7a8fa6', cursor: 'pointer',
                  }}
                >
                  All Assigned Semesters
                </button>
                {(() => {
                  const semSet = new Set();
                  (weeklyClasses || []).forEach(c => {
                    if (c.semester?.number) semSet.add(c.semester.number);
                  });
                  const list = Array.from(semSet).sort((a, b) => a - b);
                  const displaySems = list.length > 0 ? list : [1, 2, 3, 4, 5, 6, 7, 8];
                  return displaySems.map((semNum) => (
                    <button
                      key={semNum}
                      onClick={() => setSelectedSem(String(semNum))}
                      style={{
                        padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: String(selectedSem) === String(semNum) ? 800 : 600,
                        border: String(selectedSem) === String(semNum) ? '1px solid #7c3aed' : '1px solid #2d3f55',
                        background: String(selectedSem) === String(semNum) ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
                        color: String(selectedSem) === String(semNum) ? '#fff' : '#7a8fa6', cursor: 'pointer',
                      }}
                    >
                      Semester {semNum}
                    </button>
                  ));
                })()}
              </div>
            </div>
          </div>

          <TimetableMatrix timetable={timetableData} editable={false} />
        </div>
      ) : (
        <>
          {/* Header */}
          <div style={{ marginBottom: 22 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>Teacher Dashboard</h1>
            <p style={{ fontSize: 13, color: '#4a6080', marginTop: 4 }}>Welcome back, {user?.name} 👋</p>
          </div>

          {/* Stat Cards Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, marginBottom: 22 }}>
        {[
          { label: "Today's Classes", value: todayClasses.length, icon: '📅', color: '#7c3aed', bg: 'rgba(124,58,237,0.15)' },
          { label: 'Total Students', value: totalStudents, icon: '👥', color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
          { label: 'Present Today', value: presentToday, icon: '✅', color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
          { label: 'Absent Today', value: absentToday, icon: '❌', color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
          { label: 'Attendance %', value: `${attendancePct}.0%`, icon: '📊', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', big: true },
        ].map((s) => (
          <div key={s.label} style={{ ...S.card, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10, background: s.bg,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0
            }}>{s.icon}</div>
            <div>
              <div style={S.label}>{s.label}</div>
              <div style={{ ...S.val, fontSize: s.big ? 22 : 26, color: s.color }}>{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 340px', gap: 16 }}>
        {/* Today's Schedule */}
        <div style={S.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={S.section}>Today's Schedule</span>
            <Link to="/teacher/attendance" style={{ fontSize: 11, color: '#4a6080', textDecoration: 'none' }}>Take Class Attendance ›</Link>
          </div>
          {todayClasses.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px 0', color: '#4a6080', fontSize: 13 }}>
              No classes scheduled today
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {todayClasses.map((c) => {
                const status = getClassStatus(c.startTime, c.endTime);
                const sectionIds = Array.isArray(c.sections) ? c.sections.map(s => s._id || s) : (c.sections ? [c.sections._id || c.sections] : []);
                return (
                  <div key={c._id} style={{
                    background: '#1a2538', borderRadius: 10, padding: '12px 14px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    borderLeft: `3px solid ${status === 'active' ? '#10b981' : status === 'upcoming' ? '#3b82f6' : '#2d3f55'}`,
                  }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#4a6080', marginBottom: 3 }}>
                        {formatTime12Hour(c.startTime)} - {formatTime12Hour(c.endTime)}
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: '#e2e8f0' }}>{c.subject?.name || 'Class Session'}</div>
                      <div style={{ fontSize: 11, color: '#4a6080', marginTop: 2 }}>
                        {c.department?.code} • Sem {c.semester?.number} • Room {c.classroom?.roomNumber || '301'} • Sec {c.sections?.map(s => s.name || s).join(', ') || 'A'}
                      </div>
                    </div>
                    <Link
                      to="/teacher/attendance"
                      state={{
                        departmentId: c.department?._id || c.department,
                        semesterId: c.semester?._id || c.semester,
                        sectionIds: sectionIds,
                        subjectId: c.subject?._id || c.subject,
                      }}
                      style={{
                        background: status === 'active' ? 'linear-gradient(135deg,#7c3aed,#4f46e5)' : 'linear-gradient(135deg,#2563eb,#1d4ed8)',
                        color: 'white',
                        border: 'none', borderRadius: 8, padding: '7px 12px',
                        fontSize: 11, fontWeight: 700, cursor: 'pointer', textDecoration: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Start Attendance Session
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Attendance Overview Chart */}
        <div style={S.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={S.section}>Attendance Overview (This Week)</span>
            <span style={{ fontSize: 11, background: '#1a2538', border: '1px solid #1e2d40', padding: '3px 10px', borderRadius: 6, color: '#7a8fa6' }}>This Week</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={weeklyChartData}>
              <defs>
                <linearGradient id="tPresent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#7c3aed" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="tAbsent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3"/>
              <XAxis dataKey="day" tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false}/>
              <Tooltip contentStyle={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 8, fontSize: 12, color: '#e2e8f0' }}/>
              <Area type="monotone" dataKey="present" stroke="#7c3aed" fill="url(#tPresent)" strokeWidth={2} dot={{ fill: '#7c3aed', r: 3 }}/>
              <Area type="monotone" dataKey="absent" stroke="#ef4444" fill="url(#tAbsent)" strokeWidth={2} dot={{ fill: '#ef4444', r: 3 }}/>
            </AreaChart>
          </ResponsiveContainer>
          {/* Quick Actions below chart */}
          <div style={{ borderTop: '1px solid #1e2d40', paddingTop: 14, marginTop: 8 }}>
            <div style={{ fontSize: 12, color: '#4a6080', marginBottom: 10, fontWeight: 600 }}>Quick Actions</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {[
                { icon: '??', label: 'Take Attendance', to: '/teacher/attendance' },
                { icon: '??', label: 'View Students', to: '/teacher' },
                { icon: '??', label: 'Reports', to: '/teacher' },
                { icon: '??', label: 'Export Data', to: '/teacher' },
              ].map(q => (
                <Link key={q.label} to={q.to} style={{
                  background: '#1a2538', border: '1px solid #1e2d40', borderRadius: 8,
                  padding: '8px 14px', fontSize: 11, color: '#7a8fa6', textDecoration: 'none',
                  display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600,
                  transition: 'all 0.15s',
                }}>{q.icon} {q.label}</Link>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Recent Attendance Sessions */}
          <div style={S.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ ...S.section, marginBottom: 0 }}>Recent Attendance Sessions</span>
              <span style={{ fontSize: 11, color: '#7c3aed', cursor: 'pointer' }}>View All</span>
            </div>
            {history.length === 0 ? (
              <p style={{ color: '#4a6080', fontSize: 12 }}>No sessions yet</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {history.slice(0, 3).map((s, i) => {
                  const present = s.records?.filter(r => r.status === 'present').length || 0;
                  const total = s.records?.length || 0;
                  return (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#e2e8f0' }}>{s.subject?.name || 'Subject'}</div>
                        <div style={{ fontSize: 11, color: '#4a6080', marginTop: 2 }}>
                          {new Date(s.date).toLocaleDateString()} · 🕒 {s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : (s.createdAt ? new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live')} · Room {s.classroom?.roomNumber || '101'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, color: '#10b981', background: 'rgba(16,185,129,0.1)', padding: '2px 8px', borderRadius: 99, fontWeight: 700 }}>Completed</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>{present}/{total}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Class Performance Donut */}
          <div style={S.card}>
            <div style={{ ...S.section, marginBottom: 8 }}>Class Performance (This Month)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <PieChart width={100} height={100}>
                <Pie data={donutData} cx={45} cy={45} innerRadius={28} outerRadius={44} dataKey="value" startAngle={90} endAngle={-270}>
                  {donutData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} strokeWidth={0}/>
                  ))}
                </Pie>
                <text x={50} y={46} textAnchor="middle" dominantBaseline="middle" fill="#e2e8f0" fontSize={16} fontWeight={800}>{attendancePct}%</text>
                <text x={50} y={60} textAnchor="middle" dominantBaseline="middle" fill="#4a6080" fontSize={9}>Attendance</text>
              </PieChart>
              <div style={{ flex: 1 }}>
                {donutData.map((d, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: d.color }}/>
                      <span style={{ fontSize: 11, color: '#7a8fa6' }}>{d.name}</span>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: d.color }}>{d.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subject Attendance Bar */}
      {subjectChartData.length > 0 && (
        <div style={{ ...S.card, marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={S.section}>Subject Wise Attendance</span>
            <span style={{ fontSize: 11, color: '#7c3aed', cursor: 'pointer' }}>View All Subjects ?</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {subjectChartData.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 130, fontSize: 12, color: '#7a8fa6', fontWeight: 500, flexShrink: 0 }}>{s.name}</div>
                <div style={{ flex: 1, height: 8, background: '#1e2d40', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${s.pct}%`, background: s.pct >= 75 ? 'linear-gradient(90deg,#7c3aed,#3b82f6)' : 'linear-gradient(90deg,#ef4444,#f59e0b)', borderRadius: 99, transition: 'width 0.6s ease' }}/>
                </div>
                <div style={{ width: 44, textAlign: 'right', fontSize: 12.5, fontWeight: 700, color: s.pct >= 75 ? '#10b981' : '#ef4444' }}>{s.pct}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
    )}
    </div>
  );
}
