import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import toast from 'react-hot-toast';

const S = {
  card: { background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
  label: { display: 'block', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 },
  select: { width: '100%', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: '#0f172a', outline: 'none' },
  input: { width: '100%', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: '#0f172a', outline: 'none' },
  btn: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', border: 'none' },
  th: { padding: '10px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#ffffff', background: '#1e293b', borderRight: '1px solid #334155', whiteSpace: 'nowrap' },
  td: { padding: '10px 12px', fontSize: 12, color: '#374151', borderBottom: '1px solid #f1f5f9', borderRight: '1px solid #f1f5f9' },
};

const MONTHS = [
  { v: '1', l: 'January' }, { v: '2', l: 'February' }, { v: '3', l: 'March' },
  { v: '4', l: 'April' }, { v: '5', l: 'May' }, { v: '6', l: 'June' },
  { v: '7', l: 'July' }, { v: '8', l: 'August' }, { v: '9', l: 'September' },
  { v: '10', l: 'October' }, { v: '11', l: 'November' }, { v: '12', l: 'December' },
];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i);

export default function Reports() {
  const { lastUpdate } = useSocket() || {};

  // Filter state
  const [department, setDepartment]   = useState('');
  const [semester, setSemester]       = useState('');
  const [section, setSection]         = useState('');
  const [subject, setSubject]         = useState('');
  const [filterMode, setFilterMode]   = useState('month'); // 'month' | 'range'
  const [month, setMonth]             = useState(String(new Date().getMonth() + 1));
  const [year, setYear]               = useState(String(currentYear));
  const [fromDate, setFromDate]       = useState('');
  const [toDate, setToDate]           = useState('');

  // Dropdown data
  const [departmentsList, setDepartmentsList] = useState([]);
  const [semestersList, setSemestersList]     = useState([]);
  const [sectionsList, setSectionsList]       = useState([]);
  const [subjectsList, setSubjectsList]       = useState([]);

  // Report data
  const [reportData, setReportData]   = useState([]);
  const [loading, setLoading]         = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Load departments
  useEffect(() => {
    api.get('/common/departments').then((r) => setDepartmentsList(r.data || [])).catch(() => {});
  }, [lastUpdate]);

  // Load semesters when dept changes
  useEffect(() => {
    if (department) {
      api.get(`/common/semesters?department=${department}`).then((r) => setSemestersList(r.data || [])).catch(() => {});
    } else {
      setSemestersList([]); setSemester(''); setSectionsList([]); setSection(''); setSubjectsList([]); setSubject('');
    }
  }, [department, lastUpdate]);

  // Load sections when dept+semester changes
  useEffect(() => {
    if (department && semester) {
      api.get(`/common/sections?department=${department}&semester=${semester}`).then((r) => setSectionsList(r.data || [])).catch(() => {});
    } else {
      setSectionsList([]); setSection('');
    }
  }, [department, semester, lastUpdate]);

  // Load subjects assigned to this teacher (optionally filtered by dept+semester)
  useEffect(() => {
    const params = new URLSearchParams();
    if (department) params.append('department', department);
    if (semester)   params.append('semester', semester);
    api.get(`/common/subjects?${params.toString()}`).then((r) => setSubjectsList(r.data || [])).catch(() => {});
  }, [department, semester, lastUpdate]);

  // Auto-fetch preview
  useEffect(() => {
    fetchReportPreview();
  }, [department, semester, section, subject, filterMode, month, year, fromDate, toDate, lastUpdate]);

  const buildParams = () => {
    const params = new URLSearchParams();
    if (department) params.append('department', department);
    if (semester)   params.append('semester', semester);
    if (section)    params.append('section', section);
    if (subject)    params.append('subject', subject);
    if (filterMode === 'month') {
      params.append('month', month);
      params.append('year', year);
    } else {
      if (fromDate) params.append('from', fromDate);
      if (toDate)   params.append('to', toDate);
    }
    return params.toString();
  };

  const fetchReportPreview = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/reports/preview?${buildParams()}`);
      setReportData(res.data.rows || []);
    } catch (err) {
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  const downloadFile = async (url, filename, mimeType) => {
    setDownloading(true);
    try {
      const res = await api.get(`${url}?${buildParams()}`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: mimeType }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success(`${filename} downloaded!`);
    } catch (err) {
      toast.error('Export failed');
    } finally {
      setDownloading(false);
    }
  };

  const periodLabel = () => {
    if (filterMode === 'month') {
      const mn = MONTHS.find(m => m.v === month);
      return `${mn?.l || ''}_${year}`;
    }
    return fromDate && toDate ? `${fromDate}_to_${toDate}` : 'Report';
  };

  const handleExportExcel = () => downloadFile(
    '/reports/excel',
    `KLE_Attendance_Register_${periodLabel()}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );

  const handleExportPDF = () => downloadFile(
    '/reports/pdf',
    `KLE_Attendance_Register_${periodLabel()}.pdf`,
    'application/pdf'
  );

  const presentCount = reportData.filter(r => r.status === 'present').length;
  const absentCount  = reportData.filter(r => r.status === 'absent').length;
  const pct = reportData.length > 0 ? Math.round((presentCount / reportData.length) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#e2e8f0', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            📄 Attendance Register
          </h1>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Export daily attendance register — dates are actual class dates only
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExportPDF} disabled={downloading} style={{ ...S.btn, background: '#ef4444', color: 'white', opacity: downloading ? 0.6 : 1 }}>
            📥 Export PDF
          </button>
          <button onClick={handleExportExcel} disabled={downloading} style={{ ...S.btn, background: '#16a34a', color: 'white', opacity: downloading ? 0.6 : 1 }}>
            📊 Export Excel
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      {reportData.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {[
            { label: 'Total Records', val: reportData.length, color: '#7c3aed' },
            { label: 'Present', val: presentCount, color: '#10b981' },
            { label: 'Absent', val: absentCount, color: '#ef4444' },
            { label: 'Attendance %', val: `${pct}%`, color: '#f59e0b' },
          ].map(s => (
            <div key={s.label} style={{ ...S.card, textAlign: 'center', padding: 16 }}>
              <div style={{ fontSize: 26, fontWeight: 900, color: s.color }}>{s.val}</div>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Configuration */}
      <div style={S.card}>
        <h2 style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 16 }}>Report Filters</h2>

        {/* Row 1: Dept / Semester / Section / Subject */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 14 }}>
          <div>
            <label style={S.label}>Department</label>
            <select style={S.select} value={department} onChange={e => { setDepartment(e.target.value); setSemester(''); setSection(''); setSubject(''); }}>
              <option value="">All Departments</option>
              {departmentsList.map(d => (
                <option key={d._id} value={d._id}>{d.name} ({d.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label style={S.label}>Semester</label>
            <select style={S.select} value={semester} onChange={e => { setSemester(e.target.value); setSection(''); }} disabled={!department}>
              <option value="">All Semesters</option>
              {semestersList.map(s => (
                <option key={s._id} value={s._id}>Semester {s.number}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={S.label}>Division / Section</label>
            <select style={S.select} value={section} onChange={e => setSection(e.target.value)} disabled={!semester}>
              <option value="">All Sections</option>
              {sectionsList.map(s => (
                <option key={s._id} value={s._id}>Section {s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={S.label}>Subject</label>
            <select style={S.select} value={subject} onChange={e => setSubject(e.target.value)}>
              <option value="">All Subjects</option>
              {subjectsList.map(s => (
                <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Date filter mode + inputs */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap' }}>
          <div>
            <label style={S.label}>Date Filter</label>
            <select style={{ ...S.select, width: 160 }} value={filterMode} onChange={e => setFilterMode(e.target.value)}>
              <option value="month">Month / Year</option>
              <option value="range">Custom Date Range</option>
            </select>
          </div>

          {filterMode === 'month' ? (
            <>
              <div>
                <label style={S.label}>Month</label>
                <select style={{ ...S.select, width: 140 }} value={month} onChange={e => setMonth(e.target.value)}>
                  {MONTHS.map(m => <option key={m.v} value={m.v}>{m.l}</option>)}
                </select>
              </div>
              <div>
                <label style={S.label}>Year</label>
                <select style={{ ...S.select, width: 110 }} value={year} onChange={e => setYear(e.target.value)}>
                  {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label style={S.label}>From Date</label>
                <input type="date" style={{ ...S.input, width: 160 }} value={fromDate} onChange={e => setFromDate(e.target.value)} />
              </div>
              <div>
                <label style={S.label}>To Date</label>
                <input type="date" style={{ ...S.input, width: 160 }} value={toDate} onChange={e => setToDate(e.target.value)} />
              </div>
            </>
          )}

          <button
            onClick={fetchReportPreview}
            style={{ ...S.btn, background: '#4f46e5', color: 'white', padding: '8px 20px' }}
          >
            🔍 Preview
          </button>
        </div>
      </div>


      {/* Data Table */}
      <div style={S.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
          <h2 style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', margin: 0 }}>Preview — Session Records</h2>
          <span style={{ background: '#eff6ff', color: '#1d4ed8', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 99, border: '1px solid #bfdbfe' }}>
            {reportData.length} records
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⚙️</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Loading report data...</div>
          </div>
        ) : reportData.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📋</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#64748b' }}>No attendance records found</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Select filters and take attendance sessions to see records here
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 800 }}>
              <thead>
                <tr>
                  {['USN', 'Name', 'Dept', 'Sem', 'Section', 'Subject', 'Date', 'Time', 'Confidence', 'Status'].map(h => (
                    <th key={h} style={S.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportData.map((row, idx) => (
                  <tr key={idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ ...S.td, fontFamily: 'monospace', fontWeight: 700 }}>{row.usn || 'N/A'}</td>
                    <td style={{ ...S.td, fontWeight: 600, color: '#0f172a' }}>{row.name}</td>
                    <td style={S.td}>{row.dept}</td>
                    <td style={S.td}>{row.semester}</td>
                    <td style={S.td}>{row.section}</td>
                    <td style={{ ...S.td, color: '#4f46e5', fontWeight: 600 }}>{row.subject}</td>
                    <td style={S.td}>{row.date}</td>
                    <td style={{ ...S.td, fontFamily: 'monospace', fontSize: 11 }}>{row.time}</td>
                    <td style={{ ...S.td, textAlign: 'center' }}>{row.confidence ? `${row.confidence}%` : 'N/A'}</td>
                    <td style={S.td}>
                      <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: 99, fontSize: 10, fontWeight: 700,
                        background: row.status === 'present' ? '#dcfce7' : '#fee2e2',
                        color: row.status === 'present' ? '#15803d' : '#b91c1c',
                      }}>
                        {(row.status || '').toUpperCase()}
                      </span>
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
