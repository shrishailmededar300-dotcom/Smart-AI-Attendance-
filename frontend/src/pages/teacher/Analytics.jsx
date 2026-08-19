import { useState, useEffect } from 'react';
import {
  ResponsiveContainer, PieChart, Pie, Cell,
  LineChart, Line, BarChart, Bar, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import api from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import toast from 'react-hot-toast';

const COLORS = ['#10b981', '#ef4444', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899'];

const S = {
  card: { background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 16, padding: 20 },
  section: { fontSize: 14, fontWeight: 800, color: '#e2e8f0', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 },
  statCard: { background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 14, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 },
  statIcon: { width: 44, height: 44, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 },
  statVal: { fontSize: 24, fontWeight: 900, lineHeight: 1 },
  statLbl: { fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2 },
  th: { padding: '10px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#ffffff', background: '#1e293b', borderRight: '1px solid #334155', whiteSpace: 'nowrap' },
  td: { padding: '10px 12px', fontSize: 12, color: '#e2e8f0', borderBottom: '1px solid #1e2d40' },
  tabBtn: (active) => ({
    padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
    background: active ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
    color: active ? '#ffffff' : '#7a8fa6',
  }),
  tooltipStyle: { background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 8, fontSize: 12, color: '#e2e8f0' },
};

export default function Analytics() {
  const { lastUpdate } = useSocket() || {};
  const [activePeriod, setActivePeriod] = useState('daily');
  const [dailyData, setDailyData] = useState(null);
  const [weeklyData, setWeeklyData] = useState([]);
  const [subjectData, setSubjectData] = useState([]);
  const [deptData, setDeptData] = useState([]);
  const [belowThreshold, setBelowThreshold] = useState([]);
  const [accuracy, setAccuracy] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalytics();
  }, [lastUpdate]);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [dRes, wRes, sRes, dpRes, bRes, aRes] = await Promise.all([
        api.get('/analytics/daily').catch(() => ({ data: null })),
        api.get('/analytics/weekly').catch(() => ({ data: { data: [] } })),
        api.get('/analytics/subject').catch(() => ({ data: { data: [] } })),
        api.get('/analytics/department').catch(() => ({ data: { data: [] } })),
        api.get('/analytics/below-threshold?threshold=75').catch(() => ({ data: { students: [] } })),
        api.get('/analytics/accuracy').catch(() => ({ data: null })),
      ]);

      setDailyData(dRes.data);
      setWeeklyData(wRes.data?.data || []);
      setSubjectData(sRes.data?.data || []);
      setDeptData(dpRes.data?.data || []);
      setBelowThreshold(bRes.data?.students || []);
      setAccuracy(aRes.data);
    } catch (err) {
      toast.error('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  };

  const pieData = [
    { name: 'Present', value: dailyData?.present || 0 },
    { name: 'Absent', value: dailyData?.absent || 0 },
  ];

  const weeklyChartData = weeklyData.map(w => ({
    day: w.day || new Date(w.date).toLocaleDateString('en-US', { weekday: 'short' }),
    Present: w.present || 0,
    Absent: w.absent || 0,
  }));

  const subjectChartData = subjectData.map(s => ({
    subject: s.subject,
    Attendance: s.percentage || 0,
  }));

  const deptChartData = deptData.map(d => ({
    department: d.department,
    Present: d.present || 0,
  }));

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
        <div style={{ fontSize: 32, marginBottom: 12 }}>⚙️</div>
        <div style={{ fontSize: 14, fontWeight: 700 }}>Loading analytics...</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#e2e8f0', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            📊 Attendance Analytics
          </h1>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Real-time charts, recognition accuracy & attendance trends
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, background: '#1a2538', padding: 4, borderRadius: 10, border: '1px solid #1e2d40' }}>
          {['daily', 'weekly', 'monthly'].map(p => (
            <button key={p} onClick={() => setActivePeriod(p)} style={S.tabBtn(activePeriod === p)}>
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {[
          { icon: '📈', label: 'Attendance Rate', val: `${dailyData?.percentage || 0}%`, color: '#7c3aed', bg: 'rgba(124,58,237,0.15)' },
          { icon: '🎯', label: 'Recognition Accuracy', val: `${accuracy?.accuracy || 0}%`, color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
          { icon: '⚡', label: 'Avg Confidence', val: `${accuracy?.avgConfidence || 0}%`, color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
          { icon: '⚠️', label: 'Below 75%', val: belowThreshold.length, color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
        ].map(s => (
          <div key={s.label} style={S.statCard}>
            <div style={{ ...S.statIcon, background: s.bg, color: s.color }}>{s.icon}</div>
            <div>
              <div style={{ ...S.statVal, color: s.color }}>{s.val}</div>
              <div style={S.statLbl}>{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Present vs Absent Pie */}
        <div style={S.card}>
          <div style={S.section}>🥧 Present vs Absent (Today)</div>
          {(dailyData?.present || 0) + (dailyData?.absent || 0) === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#4a6080', fontSize: 13 }}>
              No attendance sessions today
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={5} dataKey="value">
                  {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} strokeWidth={0} />)}
                </Pie>
                <Tooltip contentStyle={S.tooltipStyle} formatter={(val) => [`${val} students`]} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Weekly Trend */}
        <div style={S.card}>
          <div style={S.section}>📈 Weekly Attendance Trend</div>
          {weeklyChartData.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#4a6080', fontSize: 13 }}>No weekly data available</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={weeklyChartData}>
                <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3" />
                <XAxis dataKey="day" tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={S.tooltipStyle} />
                <Legend />
                <Line type="monotone" dataKey="Present" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981', r: 3 }} />
                <Line type="monotone" dataKey="Absent" stroke="#ef4444" strokeWidth={2} dot={{ fill: '#ef4444', r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Subject-wise */}
        <div style={S.card}>
          <div style={S.section}>📚 Subject-Wise Attendance %</div>
          {subjectChartData.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#4a6080', fontSize: 13 }}>No subject data available</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={subjectChartData} barSize={28}>
                <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="subject" tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={S.tooltipStyle} formatter={(v) => [`${v}%`, 'Attendance']} />
                <Bar dataKey="Attendance" fill="#7c3aed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Department-wise */}
        <div style={S.card}>
          <div style={S.section}>🏛️ Department-Wise Attendance</div>
          {deptChartData.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#4a6080', fontSize: 13 }}>No department data available</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={deptChartData}>
                <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3" />
                <XAxis dataKey="department" tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={S.tooltipStyle} />
                <Area type="monotone" dataKey="Present" stroke="#8b5cf6" fill="rgba(139,92,246,0.2)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Students Below 75% */}
      <div style={S.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #1e2d40' }}>
          <div style={S.section}>🚨 Students Below 75% Attendance</div>
          <span style={{ background: 'rgba(239,68,68,0.15)', color: '#f87171', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 99, border: '1px solid rgba(239,68,68,0.3)' }}>
            {belowThreshold.length} At-Risk
          </span>
        </div>
        {belowThreshold.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: '#10b981' }}>
            <div style={{ fontSize: 32 }}>🎉</div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 8 }}>All students above 75% threshold</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['USN', 'Student Name', 'Total Classes', 'Attended', 'Attendance %', 'Action'].map(h => (
                    <th key={h} style={S.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {belowThreshold.map((st, i) => (
                  <tr key={st.studentId} style={{ background: i % 2 === 0 ? '#161f2e' : '#1a2538' }}>
                    <td style={{ ...S.td, fontFamily: 'monospace', fontWeight: 700 }}>{st.usn || 'N/A'}</td>
                    <td style={{ ...S.td, fontWeight: 600 }}>{st.name}</td>
                    <td style={S.td}>{st.total}</td>
                    <td style={{ ...S.td, color: '#10b981', fontWeight: 700 }}>{st.present}</td>
                    <td style={S.td}>
                      <span style={{ background: 'rgba(239,68,68,0.15)', color: '#f87171', padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700 }}>
                        {st.percentage}%
                      </span>
                    </td>
                    <td style={S.td}>
                      <button
                        onClick={() => toast.success(`Warning sent to ${st.name}`)}
                        style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >
                        📩 Warn
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
