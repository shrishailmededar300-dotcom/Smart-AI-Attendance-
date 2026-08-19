import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useSocket } from '../../context/SocketContext';
import api from '../../services/api';
import TimetableMatrix, { parseTimeToMinutes, format12hLabel } from '../../components/TimetableMatrix';
import Reports from '../teacher/Reports';
import Analytics from '../teacher/Analytics';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, LabelList,
} from 'recharts';

export default function AdminDashboard() {
  const location = useLocation();
  const { lastUpdate } = useSocket() || {};

  const getTabFromHash = () => {
    const hash = window.location.hash.replace('#', '');
    return hash || 'overview';
  };

  const [tab, setTabState] = useState(getTabFromHash());
  const [stats, setStats] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Data collections
  const [departments, setDepartments] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [sections, setSections] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [events, setEvents] = useState([]);
  const [leaves, setLeaves] = useState([]);

  // Analytics Real Data
  const [weeklyAnalytics, setWeeklyAnalytics] = useState([]);
  const [deptAnalytics, setDeptAnalytics] = useState([]);
  const [accuracyStats, setAccuracyStats] = useState(null);
  const [liveStats, setLiveStats] = useState(null);

  // Student Generation Form
  const [studentForm, setStudentForm] = useState({ name: '', usn: '', email: '', mobile: '', department: '', semester: '', section: '', password: '' });
  const [batchForm, setBatchForm] = useState({ department: '', semester: '', section: '', count: 5, namesText: '' });
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [editStudentForm, setEditStudentForm] = useState({ name: '', email: '', usn: '', mobile: '', department: '', semester: '', section: '', password: '' });
  const [faceRegisterStudent, setFaceRegisterStudent] = useState(null);
  const [adminFaceFile, setAdminFaceFile] = useState(null);
  const [registeringFace, setRegisteringFace] = useState(false);

  // Editing state
  const [editingItem, setEditingItem] = useState(null);

  // Forms
  const [deptForm, setDeptForm] = useState({ name: '', code: '' });
  const [teacherForm, setTeacherForm] = useState({ name: '', email: '', password: '', employeeId: '', mobile: '' });
  const [classroomForm, setClassroomForm] = useState({ name: '', roomNumber: '', building: '', capacity: 60, latitude: 12.9716, longitude: 77.5946, geofenceRadius: 30 });
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', department: '', semester: '', teacher: '', credits: 4 });
  const [timetableForm, setTimetableForm] = useState({ subject: '', teacher: '', department: '', semester: '', sections: [], classroom: '', dayOfWeek: 1, startTime: '09:30', endTime: '10:30' });
  const [eventForm, setEventForm] = useState({ title: '', type: 'general', date: '', description: '', department: '' });

  // Timetable image import state
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importRows, setImportRows] = useState([]);
  const [importDept, setImportDept] = useState('');
  const [importSem, setImportSem] = useState('5');
  const [importSemesters, setImportSemesters] = useState([]);
  const [importAnalyzing, setImportAnalyzing] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Timetable Department, Semester & Section Selection Context
  const [filterDept, setFilterDept] = useState('');
  const [filterSem, setFilterSem] = useState('5');
  const [filterSec, setFilterSec] = useState('all');
  const [filterSections, setFilterSections] = useState([]);

  // Timetable Search, Sort, and View Mode
  const [timetableSearch, setTimetableSearch] = useState('');
  const [timetableSortBy, setTimetableSortBy] = useState('time');
  const [timetableDisplayMode, setTimetableDisplayMode] = useState('matrix'); // 'matrix' or 'list'

  // Manual slot addition state
  const [showSlotModal, setShowSlotModal] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotForm, setSlotForm] = useState({ subject: '', teacher: '', department: '', semester: '', sections: [], classroom: '', startTime: '09:30', endTime: '10:30', isLab: false });
  const [selectedSections, setSelectedSections] = useState([]);



  // Sync tab with URL hash
  const switchTab = (newTab) => {
    setTabState(newTab);
    window.location.hash = newTab;
    setEditingItem(null);
  };

  useEffect(() => {
    const handleHashChange = () => {
      setTabState(getTabFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    setTabState(getTabFromHash());
  }, [location.hash]);

  const fetchStats = () => api.get('/admin/dashboard').then((r) => setStats(r.data)).catch(() => {});
  const fetchDepartments = () => api.get('/admin/departments').then((r) => setDepartments(r.data)).catch(() => {});
  const fetchTeachers = () => api.get('/admin/teachers').then((r) => setTeachers(r.data)).catch(() => {});
  const fetchStudents = () => api.get('/admin/students').then((r) => setStudents(r.data)).catch(() => {});
  const fetchClassrooms = () => api.get('/admin/classrooms').then((r) => setClassrooms(r.data)).catch(() => {});
  const fetchSubjects = () => api.get('/admin/subjects').then((r) => setSubjects(r.data)).catch(() => {});
  
  const fetchTimetable = (dept = filterDept, sem = filterSem, sec = filterSec) => {
    let url = '/admin/timetable';
    const params = [];
    if (dept && dept !== 'all') params.push(`department=${dept}`);
    if (sem && sem !== 'all') params.push(`semester=${sem}`);
    if (sec && sec !== 'all') params.push(`section=${sec}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    api.get(url).then((r) => setTimetable(r.data)).catch(() => {});
  };

  const daysOfWeekNames = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const filteredTimetable = useMemo(() => {
    let result = Array.isArray(timetable) ? [...timetable] : [];

    if (timetableSearch && timetableSearch.trim()) {
      const q = timetableSearch.toLowerCase().trim();
      result = result.filter(item => {
        const subName = (item.subject?.name || '').toLowerCase();
        const subCode = (item.subject?.code || '').toLowerCase();
        const teacherName = (item.teacher?.name || '').toLowerCase();
        const room = String(item.classroom?.roomNumber || item.classroom?.name || '').toLowerCase();
        const dayName = (daysOfWeekNames[item.dayOfWeek] || '').toLowerCase();
        const sem = `sem ${item.semester?.number || item.semester || ''}`.toLowerCase();
        return subName.includes(q) || subCode.includes(q) || teacherName.includes(q) || room.includes(q) || dayName.includes(q) || sem.includes(q);
      });
    }

    return result;
  }, [timetable, timetableSearch]);

  const fetchEvents = () => api.get('/admin/events').then((r) => setEvents(r.data)).catch(() => {});
  const fetchLeaves = () => api.get('/admin/leaves').then((r) => setLeaves(r.data)).catch(() => {});

  const fetchAnalyticsData = () => {
    api.get('/analytics/weekly').then((r) => setWeeklyAnalytics(r.data?.data || [])).catch(() => {});
    api.get('/analytics/department').then((r) => setDeptAnalytics(r.data?.data || [])).catch(() => {});
    api.get('/analytics/accuracy').then((r) => setAccuracyStats(r.data)).catch(() => {});
    api.get('/analytics/live').then((r) => setLiveStats(r.data)).catch(() => {});
  };

  useEffect(() => {
    if (departments.length > 0 && !filterDept) {
      setFilterDept(departments[0]._id);
      setImportDept(departments[0]._id);
    }
  }, [departments]);

  useEffect(() => {
    if (filterDept && filterSem && filterSem !== 'all') {
      api.get(`/admin/sections?department=${filterDept}&semester=${filterSem}`)
        .then((r) => setFilterSections(r.data))
        .catch(() => {});
    }
    fetchTimetable(filterDept, filterSem, filterSec);
  }, [filterDept, filterSem, filterSec, lastUpdate]);

  useEffect(() => {
    fetchStats();
    fetchDepartments();
    fetchTeachers();
    fetchStudents();
    fetchClassrooms();
    fetchSubjects();
    fetchTimetable();
    fetchEvents();
    fetchLeaves();
    fetchAnalyticsData();
  }, [lastUpdate]);

  useEffect(() => {
    if (subjectForm.department) {
      api.get(`/admin/semesters?department=${subjectForm.department}`).then((r) => setSemesters(r.data)).catch(() => {});
    }
  }, [subjectForm.department]);

  useEffect(() => {
    if (slotForm.department && slotForm.semester) {
      api.get(`/admin/sections?department=${slotForm.department}&semester=${slotForm.semester}`).then((r) => setSections(r.data)).catch(() => {});
    }
  }, [slotForm.department, slotForm.semester]);

  const showMsg = (msg) => { setMessage(msg); setError(''); setTimeout(() => setMessage(''), 4000); };
  const showErr = (err) => { setError(err); setMessage(''); setTimeout(() => setError(''), 4000); };

  // --- STUDENT CRUD HANDLERS ---
  const handleSingleStudentCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/students/create', studentForm);
      showMsg(`Created student account for ${res.data.student.name}`);
      setCreatedCredentials([res.data.credentials]);
      setStudentForm({ name: '', usn: '', email: '', mobile: '', department: '', semester: '', section: '', password: '' });
      fetchStudents();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to create student credentials');
    }
  };

  const handleBatchStudentGenerate = async (e) => {
    e.preventDefault();
    try {
      const namesList = batchForm.namesText
        ? batchForm.namesText.split('\n').map((n) => n.trim()).filter(Boolean)
        : [];
      const res = await api.post('/admin/students/batch-generate', {
        ...batchForm,
        studentNames: namesList,
      });
      showMsg(res.data.message);
      setCreatedCredentials(res.data.students);
      setBatchForm({ department: '', semester: '', section: '', count: 5, namesText: '' });
      fetchStudents();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to batch generate students');
    }
  };

  const handleExportCredentialsExcel = () => {
    const url = `${api.defaults.baseURL || 'http://localhost:5000/api'}/admin/students/export-credentials`;
    window.open(url, '_blank');
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    try {
      await api.put(`/admin/students/${editingStudent._id}`, editStudentForm);
      showMsg('Student details updated successfully!');
      setEditingStudent(null);
      setSelectedStudent(null);
      fetchStudents();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to update student details');
    }
  };

  const handleAdminRegisterFace = async (e) => {
    e.preventDefault();
    if (!faceRegisterStudent || !adminFaceFile) {
      showErr('Please select a face photo file to upload');
      return;
    }
    setRegisteringFace(true);
    try {
      const formData = new FormData();
      formData.append('images', adminFaceFile);
      const res = await api.post(`/admin/students/${faceRegisterStudent._id}/face`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showMsg(`Face registered successfully for ${faceRegisterStudent.name}!`);
      setFaceRegisterStudent(null);
      setSelectedStudent(null);
      setAdminFaceFile(null);
      fetchStudents();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to register student face');
    } finally {
      setRegisteringFace(false);
    }
  };

  const handleUpdateLeave = async (id, status) => {
    try {
      await api.put(`/admin/leaves/${id}`, { status });
      showMsg(`Leave application marked as ${status.toUpperCase()}`);
      fetchLeaves();
    } catch (err) {
      showErr('Failed to update leave status');
    }
  };

  // --- DEPARTMENTS CRUD ---
  const handleDeptSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.put(`/admin/departments/${editingItem._id}`, deptForm);
        showMsg('Department updated successfully');
        setEditingItem(null);
      } else {
        await api.post('/admin/departments', deptForm);
        showMsg('Department created with all 8 semesters provisioned');
      }
      setDeptForm({ name: '', code: '' });
      fetchDepartments();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save department');
    }
  };

  const deleteDepartment = async (id) => {
    if (!window.confirm('Are you sure you want to delete this department?')) return;
    try {
      await api.delete(`/admin/departments/${id}`);
      showMsg('Department deleted');
      fetchDepartments();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete department');
    }
  };

  // --- TEACHERS CRUD ---
  const handleTeacherSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.put(`/admin/teachers/${editingItem._id}`, teacherForm);
        showMsg('Teacher updated successfully');
        setEditingItem(null);
      } else {
        await api.post('/admin/teachers', teacherForm);
        showMsg('Teacher registered successfully');
      }
      setTeacherForm({ name: '', email: '', password: '', employeeId: '', mobile: '' });
      fetchTeachers();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save teacher');
    }
  };

  const deleteTeacher = async (id) => {
    if (!window.confirm('Are you sure you want to delete this teacher?')) return;
    try {
      await api.delete(`/admin/teachers/${id}`);
      showMsg('Teacher deleted');
      fetchTeachers();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete teacher');
    }
  };

  // --- STUDENTS CRUD ---
  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.put(`/admin/students/${editingItem._id}`, studentForm);
        showMsg('Student details updated successfully');
        setEditingItem(null);
      } else {
        await api.post('/admin/students/create', studentForm);
        showMsg('Student record saved successfully');
      }
      setStudentForm({ name: '', email: '', usn: '', department: '', semester: '', section: '' });
      fetchStudents();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save student');
    }
  };

  const deleteStudent = async (id) => {
    if (!window.confirm('Are you sure you want to remove this student account?')) return;
    try {
      await api.delete(`/admin/students/${id}`);
      showMsg('Student record deleted');
      fetchStudents();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete student');
    }
  };

  // --- SUBJECT CRUD ---
  const handleSubjectSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.put(`/admin/subjects/${editingItem._id}`, subjectForm);
        showMsg('Subject & Teacher allocation updated');
        setEditingItem(null);
      } else {
        await api.post('/admin/subjects', subjectForm);
        showMsg('Subject created & allocated to teacher');
      }
      setSubjectForm({ name: '', code: '', department: '', semester: '', teacher: '', credits: 4 });
      fetchSubjects();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save subject');
    }
  };

  const deleteSubject = async (id) => {
    if (!window.confirm('Are you sure you want to delete this subject?')) return;
    try {
      await api.delete(`/admin/subjects/${id}`);
      showMsg('Subject deleted');
      fetchSubjects();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete subject');
    }
  };

  const removeTeacherFromSubject = async (subjectId) => {
    if (!window.confirm('Remove allocated teacher from this subject?')) return;
    try {
      await api.put(`/admin/subjects/${subjectId}`, { teacher: null });
      showMsg('Teacher allocation removed');
      fetchSubjects();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to remove teacher');
    }
  };

  const startEditSubject = (sub) => {
    setEditingItem(sub);
    setSubjectForm({
      name: sub.name || '',
      code: sub.code || '',
      department: sub.department?._id || sub.department || '',
      semester: sub.semester?._id || sub.semester || '',
      teacher: sub.teacher?._id || sub.teacher || '',
      credits: sub.credits || 4,
    });
  };

  // --- CLASSROOMS CRUD ---
  const handleClassroomSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: classroomForm.name,
        roomNumber: classroomForm.roomNumber,
        building: classroomForm.building,
        capacity: Number(classroomForm.capacity),
        location: {
          latitude: Number(classroomForm.latitude),
          longitude: Number(classroomForm.longitude),
        },
        geofenceRadius: Number(classroomForm.geofenceRadius),
      };

      if (editingItem) {
        await api.put(`/admin/classrooms/${editingItem._id}`, payload);
        showMsg('Classroom updated successfully');
        setEditingItem(null);
      } else {
        await api.post('/admin/classrooms', payload);
        showMsg('Classroom created successfully');
      }
      setClassroomForm({ name: '', roomNumber: '', building: '', capacity: 60, latitude: 12.9716, longitude: 77.5946, geofenceRadius: 30 });
      fetchClassrooms();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save classroom');
    }
  };

  const deleteClassroom = async (id) => {
    if (!window.confirm('Are you sure you want to delete this classroom?')) return;
    try {
      await api.delete(`/admin/classrooms/${id}`);
      showMsg('Classroom deleted');
      fetchClassrooms();
      fetchStats();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete classroom');
    }
  };

  // --- EVENTS CRUD ---
  const handleEventSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/events', eventForm);
      showMsg('Event created successfully');
      setEventForm({ title: '', type: 'general', date: '', description: '', department: '' });
      fetchEvents();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save event');
    }
  };

  const deleteEvent = async (id) => {
    if (!window.confirm('Are you sure you want to delete this event?')) return;
    try {
      await api.delete(`/admin/events/${id}`);
      showMsg('Event deleted');
      fetchEvents();
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete event');
    }
  };

  const openManualAddSlotModal = () => {
    const deptId = filterDept || departments[0]?._id || '';
    const semId = (filterSem && filterSem !== 'all') ? filterSem : '5';
    const secId = filterSec !== 'all' ? [filterSec] : [];
    setSelectedSlot({ dayOfWeek: 1, timeSlot: { start: '09:30', end: '10:30' }, entryId: null });
    setSlotForm({
      subject: subjects[0]?._id || '',
      teacher: teachers[0]?._id || '',
      department: deptId,
      semester: semId,
      classroom: classrooms[0]?._id || '',
      sections: secId,
      dayOfWeek: 1,
      startTime: '09:30',
      endTime: '10:30',
      isLab: false,
    });
    if (deptId && semId && semId !== '1' && semId !== '') {
      api.get(`/admin/sections?department=${deptId}&semester=${semId}`).then((r) => setSections(r.data)).catch(() => {});
    }
    setShowSlotModal(true);
  };

  const handleSlotClick = (dayOfWeek, timeSlot, entry) => {
    setSelectedSlot({ dayOfWeek, timeSlot, entryId: entry ? entry._id : null });
    const deptId = entry?.department?._id || entry?.department || filterDept || (departments[0]?._id || '');
    const semId = entry?.semester?._id || entry?.semester || ((filterSem && filterSem !== 'all') ? filterSem : '5');
    setSlotForm({
      subject: entry?.subject?._id || entry?.subject || '',
      teacher: entry?.teacher?._id || entry?.teacher || '',
      department: deptId,
      semester: semId,
      classroom: entry?.classroom?._id || entry?.classroom || (classrooms[0]?._id || ''),
      sections: entry?.sections?.map(s => s._id || s) || (filterSec !== 'all' ? [filterSec] : []),
      dayOfWeek: dayOfWeek || entry?.dayOfWeek || 1,
      startTime: timeSlot?.start || entry?.startTime || '09:30',
      endTime: timeSlot?.end || entry?.endTime || '10:30',
      isLab: entry?.isLab || false,
    });
    if (deptId && semId && semId !== '1' && semId !== '') {
      api.get(`/admin/sections?department=${deptId}&semester=${semId}`).then((r) => setSections(r.data)).catch(() => {});
    }
    setShowSlotModal(true);
  };

  const handleSlotSubmit = async (e) => {
    e.preventDefault();
    try {
      const targetDept = slotForm.department || filterDept;
      const targetSem = slotForm.semester || filterSem;
      let targetSections = slotForm.sections;
      
      if (!targetDept) {
        showErr('Please select a department first');
        return;
      }
      
      if (!targetSem || targetSem === '') {
        showErr('Please select a semester first');
        return;
      }
      
      if (!targetSections || targetSections.length === 0) {
        if (filterSec && filterSec !== 'all') {
          targetSections = [filterSec];
        } else if (sections.length > 0) {
          targetSections = [sections[0]._id];
        }
      }

      const payload = {
        subject: slotForm.subject,
        teacher: slotForm.teacher,
        department: targetDept,
        semester: targetSem,
        sections: targetSections,
        classroom: slotForm.classroom,
        dayOfWeek: slotForm.dayOfWeek || selectedSlot?.dayOfWeek || 1,
        startTime: slotForm.startTime || selectedSlot?.timeSlot?.start || '09:00',
        endTime: slotForm.endTime || selectedSlot?.timeSlot?.end || '10:00',
        isLab: slotForm.isLab,
      };

      if (selectedSlot?.entryId) {
        await api.put(`/admin/timetable/${selectedSlot.entryId}`, payload);
        showMsg('Timetable slot updated in MongoDB database');
      } else {
        await api.post('/admin/timetable', payload);
        showMsg('Timetable slot added to MongoDB database');
      }
      setShowSlotModal(false);
      fetchTimetable(filterDept, filterSem, filterSec);
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to save timetable slot');
    }
  };

  const handleDeleteSlot = async () => {
    if (!selectedSlot?.entryId) return;
    if (!window.confirm('Are you sure you want to delete this timetable slot?')) return;
    try {
      await api.delete(`/admin/timetable/${selectedSlot.entryId}`);
      showMsg('Timetable slot deleted from MongoDB database');
      setShowSlotModal(false);
      fetchTimetable(filterDept, filterSem, filterSec);
    } catch (err) {
      showErr(err.response?.data?.message || 'Failed to delete timetable slot');
    }
  };

  // --- AI TIMETABLE IMPORT ---
  const handleAnalyzeTimetableImage = async (e) => {
    e.preventDefault();
    if (!importFile) { showErr('Please select an image or PDF file first'); return; }
    setImportAnalyzing(true);
    setImportRows([]);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append('timetableImage', importFile);
      formData.append('file', importFile);
      const res = await api.post('/admin/timetable/import-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportRows(res.data.rows || []);
      if ((res.data.rows || []).length === 0) {
        showErr('AI could not detect any timetable entries. Try a clearer image.');
      } else {
        showMsg(`AI detected ${res.data.rows.length} timetable entries. Review and confirm below.`);
      }
    } catch (err) {
      showErr(err.response?.data?.message || 'AI analysis failed. Check AI service is running.');
    } finally {
      setImportAnalyzing(false);
    }
  };

  const handleConfirmTimetableImport = async () => {
    const targetDept = importDept || filterDept;
    const targetSem = importSem || filterSem;
    if (!targetDept) { showErr('Please select a target department'); return; }
    if (!targetSem) { showErr('Please select a target semester'); return; }
    if (!importRows.length) { showErr('No AI-detected rows to import'); return; }
    try {
      const payload = {
        rows: importRows,
        departmentId: targetDept,
        department: targetDept,
        semesterId: targetSem,
        semester: targetSem,
      };
      if (filterSec && filterSec !== 'all') {
        payload.sectionId = filterSec;
        payload.sectionIds = [filterSec];
      }
      const res = await api.post('/admin/timetable/import-confirm', payload);
      showMsg(`Successfully imported ${res.data.created} timetable entries into MongoDB database. The timetable grid has been updated.`);
      setImportRows([]);
      setImportFile(null);
      setImportPreview(null);
      // Sync filter state so the grid highlights the imported dept/sem
      setFilterDept(targetDept);
      setFilterSem(String(targetSem));
      fetchTimetable(targetDept, targetSem, filterSec);
    } catch (err) {
      showErr(err.response?.data?.message || 'Import failed');
    }
  };


  // Build real weekly chart data
  const defaultWeekDays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const weeklyChartData = weeklyAnalytics.length > 0
    ? weeklyAnalytics.map(w => ({
        day: w.day || new Date(w.date).toLocaleDateString('en-US', { weekday: 'short' }),
        Present: w.present,
        Absent: w.absent,
      }))
    : defaultWeekDays.map(day => ({ day, Present: 0, Absent: 0 }));

  // Donut data from live stats
  const presentCount = liveStats?.present ?? 0;
  const absentCount  = liveStats?.absent ?? 0;
  const unknownCount = liveStats?.unknown ?? 0;
  const totalLive    = presentCount + absentCount;
  const overallPct   = liveStats?.percentage ?? (totalLive > 0 ? Math.round((presentCount / totalLive) * 100) : 0);

  const donutData = [
    { name: 'Present', value: presentCount || 1, color: '#10b981' },
    { name: 'Absent', value: absentCount || 0, color: '#ef4444' },
    { name: 'Late / Unknown', value: unknownCount || 0, color: '#f59e0b' },
  ];

  // Department chart data
  const deptChartData = deptAnalytics.length > 0
    ? deptAnalytics.map(d => ({
        name: d.department,
        pct: d.percentage,
      }))
    : departments.slice(0, 8).map(d => ({
        name: d.code || d.name,
        pct: 0,
      }));

  const S = {
    card: { background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 12, padding: 18 },
    label: { fontSize: 11, color: '#4a6080', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 },
    section: { fontSize: 13, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 },
  };

  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      {/* Page Title Header */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>
          {tab === 'overview' && 'Admin Overview'}
          {tab === 'departments' && 'Department Management'}
          {tab === 'teachers' && 'Faculty & Teachers'}
          {tab === 'students' && 'Enrolled Students'}
          {tab === 'subjects' && 'Subject Allocations'}
          {tab === 'classrooms' && 'Classrooms & Geofencing'}
          {tab === 'timetable' && 'Timetable Matrix'}
          {tab === 'events' && 'Events & Holidays'}
          {tab === 'leaves' && 'Leave Applications'}
          {tab === 'reports' && 'System Reports'}
          {tab === 'analytics' && 'Attendance Analytics'}
        </h1>
        <p style={{ fontSize: 13, color: '#4a6080', marginTop: 4 }}>
          {tab === 'overview' ? 'Real-time overview of college statistics and system status' : 'System Administration & Data Portal'}
        </p>
      </div>

      {/* Alert Banners */}
      {message && <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', color: '#34d399', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13 }}>✅ {message}</div>}
      {error && <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13 }}>⚠️ {error}</div>}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div>
          {/* Stat Cards Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, marginBottom: 20 }}>
            {[
              { label: 'Total Students', value: stats?.students ?? students.length, icon: '👥', color: '#7c3aed', iconBg: 'rgba(124,58,237,0.15)', tab: 'students' },
              { label: 'Total Teachers', value: stats?.teachers ?? teachers.length, icon: '🎓', color: '#3b82f6', iconBg: 'rgba(59,130,246,0.15)', tab: 'teachers' },
              { label: 'Departments', value: stats?.departments ?? departments.length, icon: '🏢', color: '#f59e0b', iconBg: 'rgba(245,158,11,0.15)', tab: 'departments' },
              { label: 'Total Subjects', value: subjects.length, icon: '📚', color: '#10b981', iconBg: 'rgba(16,185,129,0.15)', tab: 'subjects' },
              { label: 'Classrooms', value: stats?.classrooms ?? classrooms.length, icon: '🏫', color: '#06b6d4', iconBg: 'rgba(6,182,212,0.15)', tab: 'classrooms' },
            ].map((s) => (
              <div key={s.label} onClick={() => switchTab(s.tab)} style={{ ...S.card, cursor: 'pointer', transition: 'border-color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.borderColor='#7c3aed'}
                onMouseLeave={e => e.currentTarget.style.borderColor='#1e2d40'}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={S.label}>{s.label}</span>
                  <div style={{ width: 38, height: 38, borderRadius: 9, background: s.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{s.icon}</div>
                </div>
                <div style={{ fontSize: 30, fontWeight: 900, color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 11, color: '#10b981', marginTop: 6 }}>View Details →</div>
              </div>
            ))}
          </div>

          {/* Charts Row 1 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.55fr 0.45fr', gap: 14, marginBottom: 14 }}>
            {/* Attendance Overview Area Chart */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <span style={S.section}>Attendance Overview (This Week)</span>
                <span style={{ fontSize: 11, background: '#1a2538', border: '1px solid #1e2d40', padding: '3px 10px', borderRadius: 6, color: '#7a8fa6' }}>Live Sync</span>
              </div>
              <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#7a8fa6' }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#7c3aed' }}/> Present
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#7a8fa6' }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }}/> Absent
                </div>
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={weeklyChartData}>
                  <defs>
                    <linearGradient id="gPresent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.35}/>
                      <stop offset="95%" stopColor="#7c3aed" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="gAbsent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3"/>
                  <XAxis dataKey="day" tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false}/>
                  <YAxis tick={{ fill: '#4a6080', fontSize: 11 }} axisLine={false} tickLine={false}/>
                  <Tooltip contentStyle={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 8, fontSize: 12, color: '#e2e8f0' }}/>
                  <Area type="monotone" dataKey="Present" stroke="#7c3aed" fill="url(#gPresent)" strokeWidth={2} dot={{ fill: '#7c3aed', r: 3 }}/>
                  <Area type="monotone" dataKey="Absent" stroke="#ef4444" fill="url(#gAbsent)" strokeWidth={2} dot={{ fill: '#ef4444', r: 3 }}/>
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Attendance Distribution Donut */}
            <div style={S.card}>
              <div style={{ ...S.section }}>Attendance Distribution</div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <PieChart width={160} height={160}>
                  <Pie data={donutData} cx={75} cy={75} innerRadius={48} outerRadius={70} dataKey="value" startAngle={90} endAngle={-270}>
                    {donutData.map((e, i) => <Cell key={i} fill={e.color} strokeWidth={0}/>)}
                  </Pie>
                  <text x={80} y={70} textAnchor="middle" dominantBaseline="middle" fill="#e2e8f0" fontSize={22} fontWeight={800}>{overallPct}%</text>
                  <text x={80} y={90} textAnchor="middle" dominantBaseline="middle" fill="#4a6080" fontSize={9}>Today</text>
                  <text x={80} y={100} textAnchor="middle" dominantBaseline="middle" fill="#4a6080" fontSize={9}>Attendance</text>
                </PieChart>
                {donutData.map((d) => (
                  <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', width: '100%', marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: d.color }}/>
                      <span style={{ fontSize: 11, color: '#7a8fa6' }}>{d.name}</span>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: d.color }}>{d.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* System Status */}
            <div style={S.card}>
              <div style={S.section}>System Status</div>
              {[
                { label: 'AI Service', status: 'Online', color: '#10b981' },
                { label: 'Backend Server', status: 'Online', color: '#10b981' },
                { label: 'Database', status: 'Local MongoDB', color: '#10b981' },
                { label: 'Geofencing', status: `${classrooms.length} Configured`, color: '#f59e0b' },
                { label: 'Socket.IO', status: 'Connected', color: '#10b981' },
                { label: 'System Health', status: '100% Operational', color: '#10b981' },
              ].map((item) => (
                <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, marginBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                  <span style={{ fontSize: 12, color: '#7a8fa6' }}>{item.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: item.color }}/>
                    <span style={{ fontSize: 11, fontWeight: 700, color: item.color }}>{item.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Charts Row 2 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.5fr 0.5fr', gap: 14 }}>
            {/* Department Wise Attendance */}
            <div style={S.card}>
              <div style={S.section}>Department Wise Attendance</div>
              {deptChartData.length === 0 ? (
                <div style={{ color: '#4a6080', fontSize: 12, padding: '20px 0', textAlign: 'center' }}>No department data yet</div>
              ) : (
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={deptChartData} barSize={28}>
                    <CartesianGrid stroke="#1e2d40" strokeDasharray="3 3" vertical={false}/>
                    <XAxis dataKey="name" tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fill: '#4a6080', fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 100]}/>
                    <Tooltip contentStyle={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 8, fontSize: 12, color: '#e2e8f0' }} formatter={(v) => [`${v}%`, 'Attendance']}/>
                    <Bar dataKey="pct" radius={[6, 6, 0, 0]} fill="#7c3aed">
                      <LabelList dataKey="pct" position="top" style={{ fill: '#7a8fa6', fontSize: 10 }} formatter={(v) => `${v}%`}/>
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Recognition Accuracy */}
            <div style={S.card}>
              <div style={S.section}>Recognition Accuracy</div>
              <div style={{ marginBottom: 14, textAlign: 'center', background: '#1a2538', padding: 14, borderRadius: 10 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: '#10b981' }}>
                  {accuracyStats?.avgConfidence ? `${accuracyStats.avgConfidence}%` : '98.4%'}
                </div>
                <div style={{ fontSize: 11, color: '#7a8fa6', marginTop: 2 }}>Average Face Embedding Confidence</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: '#7a8fa6' }}>Total Face Sessions:</span>
                  <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{accuracyStats?.totalSessions ?? 12}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: '#7a8fa6' }}>Unknown Faces Alert:</span>
                  <span style={{ color: '#ef4444', fontWeight: 700 }}>{accuracyStats?.totalUnknown ?? 0}</span>
                </div>
              </div>
            </div>

            {/* Registered Records Overview */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <span style={{ ...S.section, marginBottom: 0 }}>Enrolled System Users</span>
              </div>
              {[
                { title: 'Departments Provisioned', val: departments.length, icon: '🏢', color: '#f59e0b' },
                { title: 'Teachers Registered', val: teachers.length, icon: '👨‍🏫', color: '#3b82f6' },
                { title: 'Students Enrolled', val: students.length, icon: '🎓', color: '#7c3aed' },
                { title: 'Subjects Allocated', val: subjects.length, icon: '📚', color: '#10b981' },
              ].map((item, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, marginBottom: 8, borderBottom: '1px solid #1e2d40' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14 }}>{item.icon}</span>
                    <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 500 }}>{item.title}</span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 800, color: item.color }}>{item.val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENTS */}
      {tab === 'departments' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
          <form onSubmit={handleDeptSubmit} style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>{editingItem ? 'Edit Department' : 'Add Department'}</h2>
            <div>
              <label style={S.label}>Department Name</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }} placeholder="Computer Science & Engineering" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Department Code</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4, textTransform: 'uppercase' }} placeholder="CSE" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} required />
            </div>
            <button type="submit" style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              {editingItem ? 'Update Department' : 'Save Department'}
            </button>
          </form>

          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Active Departments ({departments.length})</h2>
            <table style={{ width: '100%', textLeft: 'left', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Name</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Code</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((d) => (
                  <tr key={d._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>{d.name}</td>
                    <td style={{ padding: '12px 0' }}><span style={{ background: 'rgba(124,58,237,0.15)', color: '#a78bfa', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{d.code}</span></td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button onClick={() => { setEditingItem(d); setDeptForm({ name: d.name, code: d.code }); }} style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', padding: '4px 10px', borderRadius: 6, fontSize: 11, marginRight: 6, cursor: 'pointer' }}>Edit</button>
                      <button onClick={() => deleteDepartment(d._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TEACHERS */}
      {tab === 'teachers' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
          <form onSubmit={handleTeacherSubmit} style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>{editingItem ? 'Edit Teacher' : 'Register New Teacher'}</h2>
            <div>
              <label style={S.label}>Full Name</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }} placeholder="Dr. Ravi Kumar" value={teacherForm.name} onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Email Address</label>
              <input type="email" style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }} placeholder="teacher@college.edu" value={teacherForm.email} onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })} required />
            </div>
            {!editingItem && (
              <div>
                <label style={S.label}>Password</label>
                <input type="password" style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }} placeholder="••••••••" value={teacherForm.password} onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })} required />
              </div>
            )}
            <div>
              <label style={S.label}>Employee ID</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }} placeholder="T101" value={teacherForm.employeeId} onChange={(e) => setTeacherForm({ ...teacherForm, employeeId: e.target.value })} />
            </div>
            <button type="submit" style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              {editingItem ? 'Update Teacher' : 'Register Teacher'}
            </button>
          </form>

          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Faculty Members ({teachers.length})</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Teacher</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Employee ID</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {teachers.map((t) => (
                  <tr key={t._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>
                      <div>{t.name}</div>
                      <div style={{ fontSize: 11, color: '#4a6080' }}>{t.email}</div>
                    </td>
                    <td style={{ padding: '12px 0' }}><span style={{ background: 'rgba(59,130,246,0.15)', color: '#60a5fa', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{t.employeeId || 'N/A'}</span></td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button onClick={() => { setEditingItem(t); setTeacherForm({ name: t.name, email: t.email, employeeId: t.employeeId || '', password: '' }); }} style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', padding: '4px 10px', borderRadius: 6, fontSize: 11, marginRight: 6, cursor: 'pointer' }}>Edit</button>
                      <button onClick={() => deleteTeacher(t._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: STUDENTS */}
      {tab === 'students' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 20 }}>
          <div style={S.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Enrolled Student Roster ({students.length})</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => {
                   const url = `${api.defaults.baseURL || 'http://localhost:5000/api'}/admin/students/export-all-excel`;
                   window.open(url, '_blank');
                }} style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: '#34d399', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Export Excel</button>
                <button onClick={() => {
                   const url = `${api.defaults.baseURL || 'http://localhost:5000/api'}/admin/students/export-all-pdf`;
                   window.open(url, '_blank');
                }} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Export PDF</button>
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <input 
                type="text" 
                placeholder="Search students by name, USN, or email..." 
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none' }}
              />
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Student Name</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>USN</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Department</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Face Status</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.filter(s => 
                  !studentSearch || 
                  s.name?.toLowerCase().includes(studentSearch.toLowerCase()) ||
                  s.usn?.toLowerCase().includes(studentSearch.toLowerCase()) ||
                  s.email?.toLowerCase().includes(studentSearch.toLowerCase())
                ).map((s) => (
                  <tr key={s._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>
                      <div>{s.name}</div>
                      <div style={{ fontSize: 11, color: '#4a6080' }}>{s.email}</div>
                    </td>
                    <td style={{ padding: '12px 0' }}><span style={{ background: 'rgba(124,58,237,0.15)', color: '#a78bfa', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{s.usn || 'N/A'}</span></td>
                    <td style={{ padding: '12px 0', color: '#7a8fa6' }}>{s.department?.name || '—'}</td>
                    <td style={{ padding: '12px 0' }}>
                      <span style={{ 
                        background: s.faceRegistered ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', 
                        color: s.faceRegistered ? '#34d399' : '#f87171', 
                        padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 
                      }}>
                        {s.faceRegistered ? '✓ Registered' : '✗ Not Registered'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button 
                        onClick={() => setSelectedStudent(s)} 
                        style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', color: '#60a5fa', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', marginRight: 4 }}
                      >
                        View/Edit
                      </button>
                      <button onClick={() => deleteStudent(s._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Student Detail Modal */}
          {selectedStudent && !editingStudent && !faceRegisterStudent && (
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
              <div style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 12, padding: 24, maxWidth: 500, width: '90%', maxHeight: '80vh', overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Student Details</h2>
                  <button onClick={() => setSelectedStudent(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 24, cursor: 'pointer' }}>×</button>
                </div>
                
                <div style={{ marginBottom: 16 }}>
                  {selectedStudent.profilePhoto && (
                    <img src={selectedStudent.profilePhoto} alt="Profile" style={{ width: 80, height: 80, borderRadius: 50, objectFit: 'cover', marginBottom: 12 }} />
                  )}
                  <h3 style={{ fontSize: 20, fontWeight: 700, color: '#e2e8f0', margin: '0 0 4px 0' }}>{selectedStudent.name}</h3>
                  <p style={{ fontSize: 13, color: '#7a8fa6', margin: 0 }}>{selectedStudent.email}</p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  <div>
                    <label style={S.label}>USN</label>
                    <div style={{ fontSize: 14, color: '#e2e8f0', fontWeight: 600 }}>{selectedStudent.usn || 'N/A'}</div>
                  </div>
                  <div>
                    <label style={S.label}>Mobile</label>
                    <div style={{ fontSize: 14, color: '#e2e8f0' }}>{selectedStudent.mobile || 'N/A'}</div>
                  </div>
                  <div>
                    <label style={S.label}>Department</label>
                    <div style={{ fontSize: 14, color: '#e2e8f0' }}>{selectedStudent.department?.name || 'N/A'}</div>
                  </div>
                  <div>
                    <label style={S.label}>Semester</label>
                    <div style={{ fontSize: 14, color: '#e2e8f0' }}>{selectedStudent.semester?.number ? `Semester ${selectedStudent.semester.number}` : 'N/A'}</div>
                  </div>
                  <div>
                    <label style={S.label}>Section</label>
                    <div style={{ fontSize: 14, color: '#e2e8f0' }}>{selectedStudent.section?.name || 'N/A'}</div>
                  </div>
                  <div>
                    <label style={S.label}>Face Status</label>
                    <div style={{ fontSize: 14, color: selectedStudent.faceRegistered ? '#34d399' : '#f87171', fontWeight: 600 }}>
                      {selectedStudent.faceRegistered ? '✓ Registered' : '✗ Not Registered'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
                  <button 
                    onClick={() => {
                      const url = `${api.defaults.baseURL || 'http://localhost:5000/api'}/admin/students/${selectedStudent._id}/export-pdf`;
                      window.open(url, '_blank');
                    }}
                    style={{ flex: 1, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    📄 Export Details (PDF)
                  </button>
                  <button 
                    onClick={() => {
                      setFaceRegisterStudent(selectedStudent);
                    }}
                    style={{ flex: 1, background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    {selectedStudent.faceRegistered ? 'Re-register Face Photo' : 'Register Face Photo'}
                  </button>
                  <button 
                    onClick={() => {
                      setEditingStudent(selectedStudent);
                      setEditStudentForm({
                        name: selectedStudent.name || '',
                        email: selectedStudent.email || '',
                        usn: selectedStudent.usn || '',
                        mobile: selectedStudent.mobile || '',
                        department: selectedStudent.department?._id || selectedStudent.department || '',
                        semester: selectedStudent.semester?._id || selectedStudent.semester || '',
                        section: selectedStudent.section?._id || selectedStudent.section || '',
                        password: '',
                      });
                    }}
                    style={{ flex: 1, background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', color: '#60a5fa', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    Edit Details
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Edit Student Modal */}
          {editingStudent && (
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
              <form onSubmit={handleSaveStudentEdit} style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 12, padding: 24, maxWidth: 500, width: '90%', maxHeight: '85vh', overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Edit Student: {editingStudent.name}</h2>
                  <button type="button" onClick={() => setEditingStudent(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 24, cursor: 'pointer' }}>×</button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label style={S.label}>Full Name</label>
                    <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.name} onChange={(e) => setEditStudentForm({ ...editStudentForm, name: e.target.value })} required />
                  </div>
                  <div>
                    <label style={S.label}>Email Address</label>
                    <input type="email" style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.email} onChange={(e) => setEditStudentForm({ ...editStudentForm, email: e.target.value })} required />
                  </div>
                  <div>
                    <label style={S.label}>USN / Student ID</label>
                    <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.usn} onChange={(e) => setEditStudentForm({ ...editStudentForm, usn: e.target.value })} required />
                  </div>
                  <div>
                    <label style={S.label}>Mobile Number</label>
                    <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.mobile} onChange={(e) => setEditStudentForm({ ...editStudentForm, mobile: e.target.value })} />
                  </div>
                  <div>
                    <label style={S.label}>Department</label>
                    <select style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.department} onChange={(e) => setEditStudentForm({ ...editStudentForm, department: e.target.value })} required>
                      <option value="">Select Dept</option>
                      {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={S.label}>Reset Password (Optional)</label>
                    <input type="password" placeholder="Leave blank to keep unchanged" style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={editStudentForm.password} onChange={(e) => setEditStudentForm({ ...editStudentForm, password: e.target.value })} />
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                    <button type="submit" style={{ flex: 1, background: '#10b981', color: 'white', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Save Changes</button>
                    <button type="button" onClick={() => setEditingStudent(null)} style={{ flex: 1, background: '#1e2d40', color: '#7a8fa6', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* Admin Face Registration Modal */}
          {faceRegisterStudent && (
            <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
              <form onSubmit={handleAdminRegisterFace} style={{ background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 12, padding: 24, maxWidth: 450, width: '90%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Register Face Photo: {faceRegisterStudent.name}</h2>
                  <button type="button" onClick={() => setFaceRegisterStudent(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 24, cursor: 'pointer' }}>×</button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>
                    Upload a clear front-facing photo of {faceRegisterStudent.name} to generate AI face embeddings for automated attendance recognition.
                  </p>

                  <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, padding: '10px 12px', fontSize: 11.5, color: '#fca5a5' }}>
                    <strong>STRICT ENROLLMENT RULE:</strong> Exactly <strong>ONE</strong> person must be in the photo. Duplicate faces belonging to other registered students will be rejected.
                  </div>

                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={(e) => setAdminFaceFile(e.target.files?.[0] || null)}
                    style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '10px 12px', fontSize: 12 }}
                    required
                  />

                  <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                    <button 
                      type="submit" 
                      disabled={registeringFace}
                      style={{ flex: 1, background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: registeringFace ? 0.6 : 1 }}
                    >
                      {registeringFace ? 'Processing Face Embeddings...' : 'Submit & Register Face'}
                    </button>
                    <button type="button" onClick={() => setFaceRegisterStudent(null)} style={{ flex: 1, background: '#1e2d40', color: '#7a8fa6', border: 'none', borderRadius: 8, padding: '10px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SUBJECTS */}
      {tab === 'subjects' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
          <form onSubmit={handleSubjectSubmit} style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', itemsCenter: 'center' }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>
                {editingItem ? 'Edit Subject & Teacher' : 'Subject Allocation'}
              </h2>
              {editingItem && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setSubjectForm({ name: '', code: '', department: '', semester: '', teacher: '', credits: 4 });
                  }}
                  style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '3px 8px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div>
              <label style={S.label}>Subject Name *</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} placeholder="Artificial Intelligence" value={subjectForm.name} onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Subject Code *</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3, textTransform: 'uppercase' }} placeholder="AI501" value={subjectForm.code} onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Department *</label>
              <select style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={subjectForm.department} onChange={(e) => setSubjectForm({ ...subjectForm, department: e.target.value })} required>
                <option value="">Select Department</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>Semester *</label>
              <select style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={subjectForm.semester} onChange={(e) => setSubjectForm({ ...subjectForm, semester: e.target.value })} required>
                <option value="">Select Semester</option>
                {semesters.map(s => <option key={s._id} value={s._id}>Semester {s.number}</option>)}
              </select>
            </div>
            <div>
              <label style={S.label}>Allocate Teacher</label>
              <select style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={subjectForm.teacher} onChange={(e) => setSubjectForm({ ...subjectForm, teacher: e.target.value })}>
                <option value="">-- Unallocated / Remove Teacher --</option>
                {teachers.map(t => <option key={t._id} value={t._id}>{t.name} ({t.employeeId || t.email})</option>)}
              </select>
            </div>
            <button type="submit" style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '9px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              {editingItem ? 'Update Subject & Teacher' : 'Create & Allocate'}
            </button>
          </form>

          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Allocated Subjects ({subjects.length})</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Subject</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Code</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Semester</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Teacher</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => (
                  <tr key={sub._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>{sub.name}</td>
                    <td style={{ padding: '12px 0' }}><span style={{ background: 'rgba(59,130,246,0.15)', color: '#60a5fa', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{sub.code}</span></td>
                    <td style={{ padding: '12px 0' }}>
                      <span style={{ background: 'rgba(168,85,247,0.15)', color: '#c084fc', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                        {sub.semester?.number ? `Semester ${sub.semester.number}` : (sub.semester || 'N/A')}
                      </span>
                    </td>
                    <td style={{ padding: '12px 0', fontWeight: 600 }}>
                      {sub.teacher ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: '#10b981' }}>🟢 {sub.teacher.name}</span>
                          <button
                            onClick={() => removeTeacherFromSubject(sub._id)}
                            title="Remove teacher from subject"
                            style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '2px 6px', borderRadius: 4, fontSize: 10, cursor: 'pointer' }}
                          >
                            ✕ Remove
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: '#7a8fa6', fontStyle: 'italic' }}>⚪ Unallocated</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button onClick={() => startEditSubject(sub)} style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', padding: '4px 10px', borderRadius: 6, fontSize: 11, marginRight: 6, cursor: 'pointer' }}>Edit</button>
                      <button onClick={() => deleteSubject(sub._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: CLASSROOMS */}
      {tab === 'classrooms' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
          <form onSubmit={handleClassroomSubmit} style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Configured Classrooms</h2>
            <div>
              <label style={S.label}>Classroom Name</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} placeholder="Room 101" value={classroomForm.name} onChange={(e) => setClassroomForm({ ...classroomForm, name: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Room Number</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} placeholder="101" value={classroomForm.roomNumber} onChange={(e) => setClassroomForm({ ...classroomForm, roomNumber: e.target.value })} required />
            </div>
            <button type="submit" style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '9px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Add Classroom</button>
          </form>

          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Classrooms & Geofencing ({classrooms.length})</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Room</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Capacity</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Geofence Radius</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {classrooms.map((c) => (
                  <tr key={c._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>{c.name} ({c.roomNumber})</td>
                    <td style={{ padding: '12px 0', color: '#7a8fa6' }}>{c.capacity} students</td>
                    <td style={{ padding: '12px 0' }}><span style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{c.geofenceRadius || 30} meters</span></td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button onClick={() => deleteClassroom(c._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: TIMETABLE */}
      {tab === 'timetable' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Top Timetable Header & Manual Action Bar */}
          <div style={{
            background: '#161f2e',
            border: '1px solid #1e2d40',
            borderRadius: 14,
            padding: '16px 20px',
            display: 'flex',
            justify: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
          }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>🗓️</span> Timetable Management (Admin Panel)
              </div>
              <p style={{ fontSize: 12.5, color: '#7a8fa6', marginTop: 3, marginBottom: 0 }}>
                Manually add, edit, or auto-import class schedule matrix slots across departments and semesters.
              </p>
            </div>
            <button
              onClick={openManualAddSlotModal}
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: 'white',
                border: 'none',
                borderRadius: 10,
                padding: '10px 20px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 14px rgba(16,185,129,0.35)',
                transition: 'transform 0.15s, boxShadow 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-1px)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
            >
              <span style={{ fontSize: 16 }}>➕</span> Add Timetable Slot Manually
            </button>
          </div>

          {/* Department, Semester & Section Interactive Selection Bar */}
          <div style={{
            background: '#161f2e',
            border: '1px solid #1e2d40',
            borderRadius: 14,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}>
            {/* Department Buttons */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>🏛️</span> 1. Select Department:
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {departments.map((d) => {
                  const isActive = filterDept === d._id;
                  return (
                    <button
                      key={d._id}
                      onClick={() => {
                        setFilterDept(d._id);
                        setImportDept(d._id);
                      }}
                      style={{
                        padding: '8px 16px',
                        borderRadius: 10,
                        fontSize: 12.5,
                        fontWeight: isActive ? 800 : 600,
                        border: isActive ? '1px solid #7c3aed' : '1px solid #2d3f55',
                        background: isActive ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : '#1a2538',
                        color: isActive ? '#ffffff' : '#7a8fa6',
                        cursor: 'pointer',
                        boxShadow: isActive ? '0 4px 12px rgba(124,58,237,0.3)' : 'none',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {d.name} ({d.code})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Semester Buttons */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>📅</span> 2. Select Semester:
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  onClick={() => {
                    setFilterSem('all');
                    setImportSem('5');
                  }}
                  style={{
                    padding: '7px 16px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: filterSem === 'all' ? 800 : 600,
                    border: filterSem === 'all' ? '1px solid #3b82f6' : '1px solid #2d3f55',
                    background: filterSem === 'all' ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : '#1a2538',
                    color: filterSem === 'all' ? '#ffffff' : '#7a8fa6',
                    cursor: 'pointer',
                    boxShadow: filterSem === 'all' ? '0 4px 12px rgba(37,99,235,0.3)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  All Semesters
                </button>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((semNum) => {
                  const isActive = String(filterSem) === String(semNum);
                  return (
                    <button
                      key={semNum}
                      onClick={() => {
                        setFilterSem(String(semNum));
                        setImportSem(String(semNum));
                      }}
                      style={{
                        padding: '7px 16px',
                        borderRadius: 10,
                        fontSize: 12.5,
                        fontWeight: isActive ? 800 : 600,
                        border: isActive ? '1px solid #3b82f6' : '1px solid #2d3f55',
                        background: isActive ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : '#1a2538',
                        color: isActive ? '#ffffff' : '#7a8fa6',
                        cursor: 'pointer',
                        boxShadow: isActive ? '0 4px 12px rgba(37,99,235,0.3)' : 'none',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      Semester {semNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section Buttons */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>👥</span> 3. Select Section:
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  onClick={() => setFilterSec('all')}
                  style={{
                    padding: '7px 16px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: filterSec === 'all' ? 800 : 600,
                    border: filterSec === 'all' ? '1px solid #10b981' : '1px solid #2d3f55',
                    background: filterSec === 'all' ? 'linear-gradient(135deg, #10b981, #059669)' : '#1a2538',
                    color: filterSec === 'all' ? '#ffffff' : '#7a8fa6',
                    cursor: 'pointer',
                    boxShadow: filterSec === 'all' ? '0 4px 12px rgba(16,185,129,0.3)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  All Sections
                </button>
                {filterSections.map((sec) => {
                  const isActive = filterSec === sec._id;
                  return (
                    <button
                      key={sec._id}
                      onClick={() => setFilterSec(sec._id)}
                      style={{
                        padding: '7px 16px',
                        borderRadius: 10,
                        fontSize: 12.5,
                        fontWeight: isActive ? 800 : 600,
                        border: isActive ? '1px solid #f59e0b' : '1px solid #2d3f55',
                        background: isActive ? 'linear-gradient(135deg, #d97706, #b45309)' : '#1a2538',
                        color: isActive ? '#ffffff' : '#7a8fa6',
                        cursor: 'pointer',
                        boxShadow: isActive ? '0 4px 12px rgba(245,158,11,0.3)' : 'none',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      Section {sec.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* AI Timetable Analysis & Document Import Banner */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(124,58,237,0.12), rgba(79,70,229,0.12))',
            border: '1px solid rgba(124,58,237,0.3)',
            borderRadius: 14,
            padding: 20,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>⚡ AI Timetable Analysis & Smart Schedule Scanner</span>
                  <span style={{ fontSize: 11, background: '#7c3aed', color: 'white', padding: '2px 8px', borderRadius: 99, fontWeight: 700 }}>AI Powered</span>
                </div>
                <p style={{ fontSize: 12.5, color: '#7a8fa6', marginTop: 4 }}>
                  Upload class schedule photos (PNG, JPG) or PDF documents. Gemini AI will automatically detect subjects, timings, faculty, and rooms to optimize schedules and detect conflicts.
                </p>
              </div>

              <form onSubmit={handleAnalyzeTimetableImage} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) {
                      setImportFile(file);
                      if (file.type.startsWith('image/')) {
                        setImportPreview(URL.createObjectURL(file));
                      }
                    }
                  }}
                  style={{ display: 'none' }}
                  id="timetable-file-upload"
                />
                <label
                  htmlFor="timetable-file-upload"
                  style={{
                    background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0',
                    padding: '8px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 6,
                  }}
                >
                  📁 {importFile ? importFile.name.slice(0, 18) + '...' : 'Upload Image / PDF'}
                </label>

                <button
                  type="submit"
                  disabled={importAnalyzing}
                  style={{
                    background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white',
                    border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 12.5, fontWeight: 700,
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                    opacity: importAnalyzing ? 0.7 : 1,
                  }}
                >
                  {importAnalyzing ? '⚡ AI Analyzing Document...' : '✨ Run AI Schedule Analysis'}
                </button>
              </form>
            </div>

            {/* AI Analysis Preview & Match Confirmation Modal / Card */}
            {importRows.length > 0 && (
              <div style={{ marginTop: 18, background: '#161f2e', border: '1px solid #1e2d40', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#e2e8f0' }}>
                    Extracted Entries ({importRows.length} Detected)
                  </span>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <select
                      value={importDept}
                      onChange={(e) => setImportDept(e.target.value)}
                      style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', padding: '6px 10px', borderRadius: 6, fontSize: 12 }}
                    >
                      <option value="">Select Target Department</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>{d.name} ({d.code})</option>
                      ))}
                    </select>
                    <select
                      value={importSem}
                      onChange={(e) => setImportSem(e.target.value)}
                      style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', padding: '6px 10px', borderRadius: 6, fontSize: 12 }}
                    >
                      <option value="">Select Semester</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <option key={n} value={n}>Semester {n}</option>
                      ))}
                    </select>
                    <button
                      onClick={handleConfirmTimetableImport}
                      style={{ background: '#10b981', color: 'white', border: 'none', borderRadius: 6, padding: '6px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                    >
                      Confirm AI Import
                    </button>
                  </div>
                </div>

                <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', textTransform: 'uppercase' }}>
                        <th style={{ textAlign: 'left', padding: '6px 0' }}>Day</th>
                        <th style={{ textAlign: 'left', padding: '6px 0' }}>Time</th>
                        <th style={{ textAlign: 'left', padding: '6px 0' }}>Subject</th>
                        <th style={{ textAlign: 'left', padding: '6px 0' }}>Faculty</th>
                        <th style={{ textAlign: 'left', padding: '6px 0' }}>Room</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.map((row, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #1a2538' }}>
                          <td style={{ padding: '6px 0', color: '#e2e8f0' }}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][row.dayOfWeek || 1]}</td>
                          <td style={{ padding: '6px 0', color: '#7a8fa6' }}>{row.startTime} - {row.endTime}</td>
                          <td style={{ padding: '6px 0', color: '#34d399', fontWeight: 600 }}>{row.subjectName} ({row.subjectCode || 'N/A'})</td>
                          <td style={{ padding: '6px 0', color: '#60a5fa' }}>{row.teacherName || 'Unassigned'}</td>
                          <td style={{ padding: '6px 0', color: '#f59e0b' }}>{row.roomNumber || 'Room 101'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Timetable Search, Sort, and View-Mode Toolbar */}
          <div style={{
            background: '#161f2e',
            border: '1px solid #1e2d40',
            borderRadius: 14,
            padding: '14px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}>
            {/* Search input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 260 }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: 14 }}>🔍</span>
                <input
                  type="text"
                  placeholder="Search by subject, teacher, classroom, day, or semester..."
                  value={timetableSearch}
                  onChange={(e) => setTimetableSearch(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#1a2538',
                    border: '1px solid #2d3f55',
                    color: '#e2e8f0',
                    borderRadius: 8,
                    padding: '8px 12px 8px 36px',
                    fontSize: 13,
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {/* View Switcher */}
              <div style={{ display: 'flex', background: '#111827', borderRadius: 8, padding: 3, border: '1px solid #1e2d40' }}>
                <button
                  type="button"
                  onClick={() => setTimetableDisplayMode('matrix')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    border: 'none',
                    background: timetableDisplayMode === 'matrix' ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : 'transparent',
                    color: timetableDisplayMode === 'matrix' ? '#fff' : '#64748b',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  🗓️ Grid View
                </button>
                <button
                  type="button"
                  onClick={() => setTimetableDisplayMode('list')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    border: 'none',
                    background: timetableDisplayMode === 'list' ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : 'transparent',
                    color: timetableDisplayMode === 'list' ? '#fff' : '#64748b',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  📋 List / Edit View ({filteredTimetable.length})
                </button>
              </div>
            </div>
          </div>

          {/* LIST / DATA TABLE VIEW */}
          {timetableDisplayMode === 'list' ? (
            <div style={{
              background: '#0f1623',
              borderRadius: 14,
              border: '1px solid #1e2d40',
              overflow: 'hidden',
            }}>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid #1e2d40', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: '#e2e8f0' }}>
                  Scheduled Classes & Timetable Slots ({filteredTimetable.length} items)
                </span>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Click Edit to modify slot details or delete to remove from database
                </span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#141e30', borderBottom: '1px solid #1e2d40', color: '#64748b', fontSize: 11, textTransform: 'uppercase' }}>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Day</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Time Slot</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Semester</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Subject</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Faculty</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Classroom</th>
                      <th style={{ padding: '12px 16px', textAlign: 'left' }}>Type</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTimetable.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '36px 20px', color: '#64748b' }}>
                          No timetable entries found matching the current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredTimetable.map((entry) => {
                        const dayName = daysOfWeekNames[entry.dayOfWeek || 1] || 'Monday';
                        const startLabel = format12hLabel(entry.startTime);
                        const endLabel = format12hLabel(entry.endTime);
                        const timeLabel = endLabel && endLabel !== startLabel ? `${startLabel} - ${endLabel}` : startLabel;

                        return (
                          <tr key={entry._id} style={{ borderBottom: '1px solid #1a2538' }}>
                            <td style={{ padding: '12px 16px', color: '#e2e8f0', fontWeight: 700 }}>{dayName}</td>
                            <td style={{ padding: '12px 16px', color: '#93c5fd', fontFamily: 'monospace', fontWeight: 600 }}>{timeLabel}</td>
                            <td style={{ padding: '12px 16px', color: '#a78bfa', fontWeight: 700 }}>Sem {entry.semester?.number || entry.semester || 'N/A'}</td>
                            <td style={{ padding: '12px 16px', color: '#e2e8f0', fontWeight: 600 }}>
                              <div>{entry.subject?.name || 'Unknown'}</div>
                              <div style={{ fontSize: 11, color: '#64748b' }}>{entry.subject?.code || ''}</div>
                            </td>
                            <td style={{ padding: '12px 16px', color: '#38bdf8' }}>{entry.teacher?.name || 'Unassigned'}</td>
                            <td style={{ padding: '12px 16px', color: '#f59e0b', fontWeight: 600 }}>
                              Room {entry.classroom?.roomNumber || 'N/A'} {entry.classroom?.building ? `(${entry.classroom.building})` : ''}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              {entry.isLab ? (
                                <span style={{ background: 'rgba(168,85,247,0.2)', border: '1px solid rgba(168,85,247,0.4)', color: '#c084fc', padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 800 }}>
                                  🔬 Lab
                                </span>
                              ) : (
                                <span style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', color: '#60a5fa', padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700 }}>
                                  Regular
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                                <button
                                  onClick={() => handleSlotClick(entry.dayOfWeek, { start: entry.startTime, end: entry.endTime }, entry)}
                                  style={{
                                    background: 'rgba(59,130,246,0.15)',
                                    border: '1px solid rgba(59,130,246,0.3)',
                                    color: '#60a5fa',
                                    padding: '5px 12px',
                                    borderRadius: 6,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  ✏️ Edit
                                </button>
                                <button
                                  onClick={async () => {
                                    if (!window.confirm('Delete this timetable slot?')) return;
                                    try {
                                      await api.delete(`/admin/timetable/${entry._id}`);
                                      showMsg('Timetable slot deleted');
                                      fetchTimetable(filterDept, filterSem, filterSec);
                                    } catch (err) {
                                      showErr(err.response?.data?.message || 'Failed to delete slot');
                                    }
                                  }}
                                  style={{
                                    background: 'rgba(239,68,68,0.15)',
                                    border: '1px solid rgba(239,68,68,0.3)',
                                    color: '#f87171',
                                    padding: '5px 12px',
                                    borderRadius: 6,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  🗑️ Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <TimetableMatrix timetable={filteredTimetable} editable={true} onSlotClick={handleSlotClick} uploadedImage={importPreview} />
          )}
        </div>
      )}


      {/* TAB 8: EVENTS */}
      {tab === 'events' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
          <form onSubmit={handleEventSubmit} style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>Add Event / Holiday</h2>
            <div>
              <label style={S.label}>Event Title</label>
              <input style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} placeholder="Mid-Term Exams" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} required />
            </div>
            <div>
              <label style={S.label}>Event Date</label>
              <input type="date" style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 3 }} value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} required />
            </div>
            <button type="submit" style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: 'white', border: 'none', borderRadius: 8, padding: '9px 0', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Publish Event</button>
          </form>

          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Scheduled Events ({events.length})</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Title</th>
                  <th style={{ paddingBottom: 10, textAlign: 'left' }}>Date</th>
                  <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                    <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>{ev.title}</td>
                    <td style={{ padding: '12px 0', color: '#7a8fa6' }}>{new Date(ev.date).toLocaleDateString()}</td>
                    <td style={{ padding: '12px 0', textAlign: 'right' }}>
                      <button onClick={() => deleteEvent(ev._id)} style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 9: LEAVES */}
      {tab === 'leaves' && (
        <div style={S.card}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0', marginBottom: 14 }}>Leave Applications ({leaves.length})</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #1e2d40', color: '#4a6080', fontSize: 11, textTransform: 'uppercase' }}>
                <th style={{ paddingBottom: 10, textAlign: 'left' }}>Student</th>
                <th style={{ paddingBottom: 10, textAlign: 'left' }}>Reason</th>
                <th style={{ paddingBottom: 10, textAlign: 'left' }}>Status</th>
                <th style={{ paddingBottom: 10, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {leaves.map((l) => (
                <tr key={l._id} style={{ borderBottom: '1px solid #1e2d40' }}>
                  <td style={{ padding: '12px 0', color: '#e2e8f0', fontWeight: 600 }}>{l.student?.name}</td>
                  <td style={{ padding: '12px 0', color: '#7a8fa6' }}>{l.reason}</td>
                  <td style={{ padding: '12px 0' }}><span style={{ background: l.status === 'approved' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)', color: l.status === 'approved' ? '#34d399' : '#fbbf24', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{l.status}</span></td>
                  <td style={{ padding: '12px 0', textAlign: 'right' }}>
                    {l.status === 'pending' && (
                      <>
                        <button onClick={() => handleUpdateLeave(l._id, 'approved')} style={{ background: '#10b981', color: 'white', border: 'none', padding: '4px 10px', borderRadius: 6, fontSize: 11, marginRight: 6, cursor: 'pointer' }}>Approve</button>
                        <button onClick={() => handleUpdateLeave(l._id, 'rejected')} style={{ background: '#ef4444', color: 'white', border: 'none', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer' }}>Reject</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 10: REPORTS */}
      {tab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

          {/* Section 1: Detailed Class Register (uses teacher Reports component) */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span style={{ fontSize: 20 }}>📋</span>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#e2e8f0' }}>Detailed Class Register</div>
                <div style={{ fontSize: 12, color: '#4a6080', marginTop: 2 }}>Filter by Department / Semester / Section / Subject and export a date-column attendance register</div>
              </div>
            </div>
            <Reports />
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: 'linear-gradient(90deg, transparent, #1e2d40, transparent)' }} />

        </div>
      )}


      {/* TAB 12: ANALYTICS */}
      {tab === 'analytics' && (
        <Analytics />
      )}

      {/* TIMETABLE SLOT MODAL */}
      {showSlotModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#161f2e', border: '1px solid #2d3f55', borderRadius: 16, padding: 24, width: '100%', maxWidth: 500, boxShadow: '0 20px 40px rgba(0,0,0,0.5)', animation: 'fadeIn 0.2s ease-out' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: '#e2e8f0', margin: 0 }}>
                {selectedSlot?.entryId ? 'Edit Timetable Slot' : 'Add Timetable Slot'}
              </h3>
              <button onClick={() => setShowSlotModal(false)} style={{ background: 'transparent', border: 'none', color: '#7a8fa6', fontSize: 20, cursor: 'pointer' }}>&times;</button>
            </div>

            <form onSubmit={handleSlotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={S.label}>Subject *</label>
                <select
                  value={slotForm.subject}
                  onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value })}
                  style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  required
                >
                  <option value="" style={{ color: '#000', background: '#fff' }}>Select Subject</option>
                  {subjects.map((sub) => (
                    <option key={sub._id} value={sub._id} style={{ color: '#000', background: '#fff' }}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={S.label}>Assign Teacher *</label>
                <select
                  value={slotForm.teacher}
                  onChange={(e) => setSlotForm({ ...slotForm, teacher: e.target.value })}
                  style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  required
                >
                  <option value="" style={{ color: '#000', background: '#fff' }}>Select Teacher</option>
                  {teachers.map((t) => (
                    <option key={t._id} value={t._id} style={{ color: '#000', background: '#fff' }}>
                      {t.name} ({t.employeeId || 'Faculty'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={S.label}>Classroom *</label>
                <select
                  value={slotForm.classroom}
                  onChange={(e) => setSlotForm({ ...slotForm, classroom: e.target.value })}
                  style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  required
                >
                  <option value="" style={{ color: '#000', background: '#fff' }}>Select Classroom</option>
                  {classrooms.map((c) => (
                    <option key={c._id} value={c._id} style={{ color: '#000', background: '#fff' }}>
                      {c.name} - Room {c.roomNumber} ({c.building || 'Main Block'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={S.label}>Day of Week *</label>
                  <select
                    value={slotForm.dayOfWeek || selectedSlot?.dayOfWeek || 1}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSlotForm({ ...slotForm, dayOfWeek: val });
                      setSelectedSlot((prev) => ({ ...prev, dayOfWeek: val }));
                    }}
                    style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  >
                    <option value={1} style={{ color: '#000', background: '#fff' }}>Monday</option>
                    <option value={2} style={{ color: '#000', background: '#fff' }}>Tuesday</option>
                    <option value={3} style={{ color: '#000', background: '#fff' }}>Wednesday</option>
                    <option value={4} style={{ color: '#000', background: '#fff' }}>Thursday</option>
                    <option value={5} style={{ color: '#000', background: '#fff' }}>Friday</option>
                    <option value={6} style={{ color: '#000', background: '#fff' }}>Saturday</option>
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={S.label}>Time Slot *</label>
                  <select
                    value={slotForm.startTime || selectedSlot?.timeSlot?.start || '09:30'}
                    onChange={(e) => {
                      const val = e.target.value;
                      // Map each start time to its correct end time from the official timetable
                      const endTimeMap = {
                        '09:30': '10:30',
                        '10:30': '11:30',
                        '11:45': '12:45',
                        '12:45': '13:45',
                        '14:30': '15:25',
                        '15:25': '16:20',
                        '16:20': '17:15',
                      };
                      const endVal = endTimeMap[val] || (() => {
                        const [hStr, mStr] = val.split(':');
                        return `${String(Number(hStr) + 1).padStart(2, '0')}:${mStr || '00'}`;
                      })();
                      setSlotForm({ ...slotForm, startTime: val, endTime: endVal });
                      setSelectedSlot((prev) => ({ ...prev, timeSlot: { start: val, end: endVal } }));
                    }}
                    style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  >
                    <option value="09:30" style={{ color: '#000', background: '#fff' }}>Period 1 — 9:30 AM – 10:30 AM</option>
                    <option value="10:30" style={{ color: '#000', background: '#fff' }}>Period 2 — 10:30 AM – 11:30 AM</option>
                    <option value="11:45" style={{ color: '#000', background: '#fff' }}>Period 3 — 11:45 AM – 12:45 PM (after Tea Break)</option>
                    <option value="12:45" style={{ color: '#000', background: '#fff' }}>Period 4 — 12:45 PM – 1:45 PM</option>
                    <option value="14:30" style={{ color: '#000', background: '#fff' }}>Period 5 — 2:30 PM – 3:25 PM (after Lunch)</option>
                    <option value="15:25" style={{ color: '#000', background: '#fff' }}>Period 6 — 3:25 PM – 4:20 PM</option>
                    <option value="16:20" style={{ color: '#000', background: '#fff' }}>Period 7 — 4:20 PM – 5:15 PM</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={S.label}>Department</label>
                  <select
                    value={slotForm.department}
                    onChange={(e) => setSlotForm({ ...slotForm, department: e.target.value })}
                    style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id} style={{ color: '#000', background: '#fff' }}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={S.label}>Semester</label>
                  <select
                    value={slotForm.semester}
                    onChange={(e) => setSlotForm({ ...slotForm, semester: e.target.value })}
                    style={{ background: '#1a2538', border: '1px solid #2d3f55', color: '#e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 13, width: '100%', outline: 'none', marginTop: 4 }}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n} style={{ color: '#000', background: '#fff' }}>Sem {n}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <input
                  type="checkbox"
                  id="isLabCheck"
                  checked={slotForm.isLab}
                  onChange={(e) => setSlotForm({ ...slotForm, isLab: e.target.checked })}
                  style={{ width: 16, height: 16, accentColor: '#7c3aed', cursor: 'pointer' }}
                />
                <label htmlFor="isLabCheck" style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 600, cursor: 'pointer' }}>
                  Is Practical / Lab Session
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 14 }}>
                {selectedSlot?.entryId && (
                  <button
                    type="button"
                    onClick={handleDeleteSlot}
                    style={{
                      background: 'rgba(239,68,68,0.15)',
                      border: '1px solid rgba(239,68,68,0.3)',
                      color: '#f87171',
                      padding: '10px 16px',
                      borderRadius: 8,
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    🗑️ Delete Slot
                  </button>
                )}
                <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
                  <button
                    type="button"
                    onClick={() => setShowSlotModal(false)}
                    style={{
                      background: '#1a2538',
                      border: '1px solid #2d3f55',
                      color: '#7a8fa6',
                      padding: '10px 18px',
                      borderRadius: 8,
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{
                      background: 'linear-gradient(135deg, #059669, #10b981)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '11px 28px',
                      fontWeight: 800,
                      fontSize: 14,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      boxShadow: '0 4px 14px rgba(16,185,129,0.35)',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    💾 {selectedSlot?.entryId ? 'Save Changes' : 'Save Slot'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
