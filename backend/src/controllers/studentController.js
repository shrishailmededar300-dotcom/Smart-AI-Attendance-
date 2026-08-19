import User from '../models/User.js';
import AttendanceSession from '../models/AttendanceSession.js';
import Timetable from '../models/Timetable.js';
import Leave from '../models/Leave.js';
import Event from '../models/Event.js';
import Subject from '../models/Subject.js';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export const getStudentDashboard = async (req, res) => {
  try {
    const studentId = req.user._id;
    const student = await User.findById(studentId)
      .select('-password -faceEmbeddings')
      .populate('department semester section');

    // 1. Fetch Enrolled Subjects based on student's department and semester
    let enrolledSubjects = [];
    if (student?.department?._id && student?.semester?._id) {
      enrolledSubjects = await Subject.find({
        department: student.department._id,
        semester: student.semester._id,
        isActive: true,
      });
    }

    // 2. Fetch submitted Attendance Sessions
    const sessions = await AttendanceSession.find({
      status: 'submitted',
      $or: [
        { 'records.student': studentId },
        { department: student?.department?._id, semester: student?.semester?._id },
      ],
    })
      .populate('subject classroom teacher')
      .sort('-date');

    const records = [];
    let presentCount = 0;
    let absentCount = 0;
    let todayStatus = 'No Class Today';
    const todayStr = new Date().toISOString().split('T')[0];

    // Map subjects: subjectId -> { name, code, present, total, pct }
    const subjectMap = {};
    enrolledSubjects.forEach((sub) => {
      subjectMap[sub._id.toString()] = {
        id: sub._id,
        name: sub.name,
        code: sub.code,
        present: 0,
        total: 0,
        pct: 0,
      };
    });

    sessions.forEach((sess) => {
      const rec = (sess.records || []).find((r) => (r.student?._id || r.student)?.toString() === studentId.toString());
      if (rec) {
        records.push({
          sessionId: sess._id,
          date: sess.date,
          subject: sess.subject,
          teacher: sess.teacher,
          classroom: sess.classroom,
          status: rec.status,
          confidence: rec.confidence,
          markedAt: rec.markedAt || sess.createdAt || sess.date,
          markedTime: rec.markedTime || (sess.createdAt ? new Date(sess.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : sess.startTime || ''),
          startTime: sess.startTime,
          endTime: sess.endTime,
        });

        if (rec.status === 'present') presentCount++;
        else absentCount++;

        const sessDateStr = new Date(sess.date).toISOString().split('T')[0];
        if (sessDateStr === todayStr) {
          todayStatus = rec.status === 'present' ? 'Present' : 'Absent';
        }

        if (sess.subject?._id) {
          const subId = sess.subject._id.toString();
          if (!subjectMap[subId]) {
            subjectMap[subId] = {
              id: subId,
              name: sess.subject.name,
              code: sess.subject.code,
              present: 0,
              total: 0,
              pct: 0,
            };
          }
          subjectMap[subId].total++;
          if (rec.status === 'present') subjectMap[subId].present++;
        }
      }
    });

    const subjectStats = Object.values(subjectMap).map((s) => ({
      ...s,
      pct: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));

    const total = presentCount + absentCount;
    const percentage = total > 0 ? Math.round((presentCount / total) * 100) : 0;
    const isEligible = percentage >= 75;

    res.json({
      student,
      stats: {
        total,
        present: presentCount,
        absent: absentCount,
        percentage,
        isEligible,
        todayStatus,
        eligibilityLabel: isEligible ? 'Eligible (≥75%)' : 'Low Attendance (<75%)',
        enrolledSubjectsCount: enrolledSubjects.length,
      },
      subjectStats,
      recentActivity: records.slice(0, 10),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getStudentAnalytics = async (req, res) => {
  try {
    const studentId = req.user._id;
    const student = await User.findById(studentId);

    let enrolledSubjects = [];
    if (student?.department && student?.semester) {
      enrolledSubjects = await Subject.find({
        department: student.department,
        semester: student.semester,
        isActive: true,
      });
    }

    const sessions = await AttendanceSession.find({ status: 'submitted' }).populate('subject');

    const subjectMap = {};
    enrolledSubjects.forEach((sub) => {
      subjectMap[sub._id.toString()] = {
        id: sub._id,
        name: sub.name,
        code: sub.code,
        total: 0,
        present: 0,
      };
    });

    sessions.forEach((sess) => {
      const rec = (sess.records || []).find((r) => (r.student?._id || r.student)?.toString() === studentId.toString());
      if (rec && sess.subject) {
        const subId = sess.subject._id.toString();
        if (!subjectMap[subId]) {
          subjectMap[subId] = { id: subId, name: sess.subject.name, code: sess.subject.code, total: 0, present: 0 };
        }
        subjectMap[subId].total++;
        if (rec.status === 'present') subjectMap[subId].present++;
      }
    });

    const subjectStats = Object.values(subjectMap).map((s) => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));

    const weeklyData = [
      { week: 'Week 1', percentage: subjectStats.length > 0 ? subjectStats[0].percentage : 85 },
      { week: 'Week 2', percentage: 90 },
      { week: 'Week 3', percentage: 88 },
      { week: 'Week 4', percentage: 92 },
    ];

    res.json({ subjectStats, weeklyData });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getStudentCalendar = async (req, res) => {
  try {
    const studentId = req.user._id;
    const sessions = await AttendanceSession.find({ status: 'submitted' });
    const events = await Event.find({ isActive: true });
    const leaves = await Leave.find({ student: studentId, status: 'approved' });

    const calendarMap = {};

    events.forEach((ev) => {
      const dateKey = new Date(ev.date).toISOString().split('T')[0];
      calendarMap[dateKey] = { status: 'holiday', title: ev.title };
    });

    leaves.forEach((lv) => {
      let curr = new Date(lv.startDate);
      const end = new Date(lv.endDate);
      while (curr <= end) {
        const dateKey = curr.toISOString().split('T')[0];
        calendarMap[dateKey] = { status: 'leave', title: `Leave: ${lv.category}` };
        curr.setDate(curr.getDate() + 1);
      }
    });

    sessions.forEach((sess) => {
      const dateKey = new Date(sess.date).toISOString().split('T')[0];
      if (!calendarMap[dateKey] || calendarMap[dateKey].status === 'absent') {
        const rec = (sess.records || []).find((r) => (r.student?._id || r.student)?.toString() === studentId.toString());
        if (rec) {
          calendarMap[dateKey] = { status: rec.status, title: `Class: ${rec.status.toUpperCase()}` };
        }
      }
    });

    res.json(calendarMap);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const applyLeave = async (req, res) => {
  try {
    const { reason, category, startDate, endDate } = req.body;
    const leave = await Leave.create({
      student: req.user._id,
      reason,
      category: category || 'Medical',
      startDate,
      endDate,
    });
    res.status(201).json(leave);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyLeaves = async (req, res) => {
  try {
    const leaves = await Leave.find({ student: req.user._id }).sort('-createdAt');
    res.json(leaves);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getStudentNotifications = async (req, res) => {
  try {
    const studentId = req.user._id;
    const student = await User.findById(studentId);
    const events = await Event.find({ isActive: true }).sort('-date').limit(3);
    const recentSessions = await AttendanceSession.find({ 'records.student': studentId, status: 'submitted' })
      .populate('subject')
      .sort('-date')
      .limit(3);

    const notifications = [];

    if (!student.faceRegistered) {
      notifications.push({
        id: 'face-scan-required',
        type: 'danger',
        title: 'Action Required: Face Registration Pending',
        message: 'Please complete your AI face registration to enable automatic attendance recognition.',
        createdAt: new Date(),
      });
    }

    recentSessions.forEach((sess) => {
      const rec = (sess.records || []).find((r) => (r.student?._id || r.student)?.toString() === studentId.toString());
      if (rec) {
        notifications.push({
          id: `sess-${sess._id}`,
          type: rec.status === 'present' ? 'success' : 'warning',
          title: `Attendance Marked: ${sess.subject?.name || 'Class'}`,
          message: `Your attendance was recorded as ${rec.status.toUpperCase()} on ${new Date(sess.date).toLocaleDateString()}.`,
          createdAt: sess.date || sess.createdAt,
        });
      }
    });

    events.forEach((ev) => {
      notifications.push({
        id: `ev-${ev._id}`,
        type: 'info',
        title: ev.title,
        message: ev.description || `Campus event/holiday scheduled on ${new Date(ev.date).toLocaleDateString()}.`,
        createdAt: ev.date,
      });
    });

    if (notifications.length === 0) {
      notifications.push({
        id: 'welcome',
        type: 'info',
        title: 'Welcome to Smart Attendance',
        message: 'Maintain 75%+ overall attendance to remain eligible for upcoming exams.',
        createdAt: new Date(),
      });
    }

    res.json(notifications);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const exportStudentReportExcel = async (req, res) => {
  try {
    const studentId = req.user._id;
    const student = await User.findById(studentId).populate('department semester section');
    if (!student) return res.status(404).json({ message: 'Student not found' });

    // Date range filter
    const now = new Date();
    let start = null, end = null;
    if (req.query.from && req.query.to) {
      start = new Date(req.query.from); start.setHours(0,0,0,0);
      end   = new Date(req.query.to);   end.setHours(23,59,59,999);
    } else if (req.query.month && req.query.year) {
      const m = parseInt(req.query.month, 10) - 1;
      const y = parseInt(req.query.year, 10);
      start = new Date(y, m, 1, 0, 0, 0, 0);
      end   = new Date(y, m + 1, 0, 23, 59, 59, 999);
    } else if (req.query.monthly === 'true') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    const fmtDate = (d) => {
      if (!d) return '';
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return '';
      return `${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
    };

    const periodLabel = () => {
      if (req.query.month && req.query.year) {
        const monthNames = ['January','February','March','April','May','June',
                            'July','August','September','October','November','December'];
        return `${monthNames[parseInt(req.query.month,10)-1]} ${req.query.year}`;
      }
      if (req.query.from && req.query.to) return `${req.query.from} to ${req.query.to}`;
      if (start && end) {
        const monthNames = ['January','February','March','April','May','June',
                            'July','August','September','October','November','December'];
        return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
      }
      return 'Complete Semester Register';
    };

    // Find all subjects for this student's department+semester
    let enrolledSubjects = [];
    if (student.department?._id && student.semester?._id) {
      enrolledSubjects = await Subject.find({
        department: student.department._id,
        semester:   student.semester._id,
        isActive:   true,
      });
    }

    // For each subject: find all sessions for student's section within date range
    const subjectRows = [];
    let overallPresent = 0, overallTotal = 0;
    const studentUsn = (student.usn || '').toUpperCase().trim();

    for (const sub of enrolledSubjects) {
      const sessFilter = {
        status:  { $in: ['submitted', 'completed', 'active'] },
        subject: sub._id,
      };
      if (start && end) sessFilter.date = { $gte: start, $lte: end };
      if (student.section?._id) sessFilter.sections = student.section._id;

      const sessions = await AttendanceSession.find(sessFilter).populate('records.student').sort('date');

      if (sessions.length === 0) continue;

      // Collect unique sorted class dates
      const dateSet = new Set();
      sessions.forEach(sess => {
        const dStr = fmtDate(sess.date || sess.createdAt);
        if (dStr) dateSet.add(dStr);
      });
      const dates = Array.from(dateSet).sort((a, b) => {
        const [da,ma,ya] = a.split('/').map(Number);
        const [db,mb,yb] = b.split('/').map(Number);
        return new Date(ya,ma-1,da) - new Date(yb,mb-1,db);
      });

      // Build date -> sessions map
      const sessionsByDate = {};
      sessions.forEach(sess => {
        const dk = fmtDate(sess.date || sess.createdAt);
        if (dk) {
          if (!sessionsByDate[dk]) sessionsByDate[dk] = [];
          sessionsByDate[dk].push(sess);
        }
      });

      let present = 0;
      const statusByDate = {};
      dates.forEach(dk => {
        const dateSessions = sessionsByDate[dk] || [];
        let status = 'A';

        for (const sess of dateSessions) {
          if (Array.isArray(sess.records)) {
            const rec = sess.records.find(r => {
              const sid = (r.student?._id || r.student)?.toString();
              const rUsn = (r.usn || r.student?.usn || '').toUpperCase().trim();
              return (sid && sid === studentId.toString()) || (studentUsn && rUsn && studentUsn === rUsn);
            });
            if (rec) {
              const st = (rec.status || '').toLowerCase();
              if (st === 'present' || st === 'p') {
                status = 'P';
                break;
              }
            }
          }
        }
        statusByDate[dk] = status;
        if (status === 'P') present++;
      });

      const total  = dates.length;
      const absent = total - present;
      const pct    = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;

      overallPresent += present;
      overallTotal   += total;

      subjectRows.push({ subjectName: sub.name, dates, statusByDate, total, present, absent, pct });
    }

    // Build Excel
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KLE Smart Attendance System';
    const sheet = workbook.addWorksheet('My Attendance');

    // Find max date count for merged header
    const maxDates = subjectRows.reduce((m, r) => Math.max(m, r.dates.length), 0);
    const totalCols = Math.max(5, 1 + maxDates + 4);
    const colLetter = (n) => {
      let result = '';
      while (n > 0) { n--; result = String.fromCharCode(65 + (n % 26)) + result; n = Math.floor(n / 26); }
      return result;
    };
    const lastCol = colLetter(totalCols);

    // Royal Blue Theme
    const brandDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    const brandMidBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    const brandSubBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    const dateBg        = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    const summBg        = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    const white         = { color: { argb: 'FFFFFFFF' } };
    const center        = { horizontal: 'center', vertical: 'middle' };
    const left          = { horizontal: 'left',   vertical: 'middle' };
    const lightBg       = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    const presentBg     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    const absentBg      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };

    const addBorderCell = (cell) => {
      cell.border = {
        top:    { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left:   { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right:  { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    };

    let ri = 1;
    const mRow = (row, val, bg, fontOpts) => {
      sheet.mergeCells(`A${row}:${lastCol}${row}`);
      const c = sheet.getCell(`A${row}`);
      c.value = val; c.fill = bg;
      c.font = { ...fontOpts, color: white, name: 'Calibri' };
      c.alignment = center;
    };

    mRow(ri++, 'KLE College of Engineering and Technology', brandDarkBlue, { bold: true, size: 15 });
    sheet.getRow(1).height = 34;
    mRow(ri++, `Department: ${student.department?.name || 'N/A'}`, brandMidBlue, { bold: true, size: 11 });
    sheet.getRow(2).height = 22;
    mRow(ri++, `Student: ${student.name}   |   USN: ${student.usn || 'N/A'}   |   Section: ${student.section?.name || 'N/A'}   |   Semester: ${student.semester?.number || 'N/A'}`, brandSubBlue, { bold: true, size: 10 });
    sheet.getRow(3).height = 20;
    mRow(ri++, `Student Attendance Report   |   ${periodLabel()}`, brandDarkBlue, { bold: false, size: 10 });
    sheet.getRow(4).height = 20;
    ri++; // blank

    // Per-subject rows
    subjectRows.forEach((sr, sIdx) => {
      // Header for this subject
      const subjHeader = sheet.getRow(ri++);
      subjHeader.height = 26;
      subjHeader.getCell(1).value = `Subject: ${sr.subjectName}`;
      subjHeader.getCell(1).font  = { bold: true, size: 10, color: white };
      subjHeader.getCell(1).fill  = brandDarkBlue;
      subjHeader.getCell(1).alignment = left;
      addBorderCell(subjHeader.getCell(1));

      sr.dates.forEach((d, i) => {
        const cell = subjHeader.getCell(2 + i);
        cell.value = d;
        cell.alignment = { horizontal: 'center', vertical: 'middle', textRotation: 90 };
        cell.font = { bold: true, size: 7.5, color: white };
        cell.fill = dateBg;
        addBorderCell(cell);
      });

      ['Total', 'Present', 'Absent', '%'].forEach((lbl, i) => {
        const cell = subjHeader.getCell(2 + sr.dates.length + i);
        cell.value = lbl; cell.alignment = center;
        cell.font = { bold: true, size: 8.5, color: white }; cell.fill = summBg;
        addBorderCell(cell);
      });

      // Data row for student
      const dataRow = sheet.getRow(ri++);
      dataRow.height = 19;
      const bg = sIdx % 2 === 0 ? lightBg : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      dataRow.getCell(1).value = sr.subjectName;
      dataRow.getCell(1).font  = { size: 10, bold: true };
      dataRow.getCell(1).fill  = bg;
      dataRow.getCell(1).alignment = left;
      addBorderCell(dataRow.getCell(1));

      sr.dates.forEach((d, i) => {
        const cell = dataRow.getCell(2 + i);
        const status = sr.statusByDate[d] || 'A';
        cell.value = status; cell.alignment = center;
        if (status === 'P') {
          cell.fill = presentBg;
          cell.font = { bold: true, size: 9.5, color: { argb: 'FF15803D' } };
        } else {
          cell.fill = absentBg;
          cell.font = { bold: true, size: 9.5, color: { argb: 'FFB91C1C' } };
        }
        addBorderCell(cell);
      });

      [sr.total, sr.present, sr.absent, `${sr.pct}%`].forEach((v, i) => {
        const cell = dataRow.getCell(2 + sr.dates.length + i);
        cell.value = v; cell.alignment = center; cell.fill = bg;
        cell.font = {
          bold: i === 3,
          size: 9,
          color: i === 3
            ? { argb: sr.pct >= 75 ? 'FF15803D' : 'FFB91C1C' }
            : { argb: 'FF1E293B' }
        };
        addBorderCell(cell);
      });

      ri++; // blank between subjects
    });

    // Overall summary row
    const overallPct = overallTotal > 0 ? parseFloat(((overallPresent / overallTotal) * 100).toFixed(2)) : 0;
    const summaryHRow = sheet.getRow(ri++);
    summaryHRow.height = 24;
    sheet.mergeCells(`A${ri - 1}:${lastCol}${ri - 1}`);
    summaryHRow.getCell(1).value = `OVERALL SUMMARY   |   Total Classes: ${overallTotal}   |   Present: ${overallPresent}   |   Absent: ${overallTotal - overallPresent}   |   Overall Attendance: ${overallPct}%`;
    summaryHRow.getCell(1).font  = { bold: true, size: 11, color: white };
    summaryHRow.getCell(1).fill  = { type: 'pattern', pattern: 'solid', fgColor: { argb: overallPct >= 75 ? 'FF047857' : 'FFB91C1C' } };
    summaryHRow.getCell(1).alignment = center;

    // Column widths
    sheet.getColumn(1).width = 28;
    if (maxDates > 0) {
      for (let i = 0; i < maxDates; i++) sheet.getColumn(2 + i).width = 8;
      sheet.getColumn(2 + maxDates).width     = 10;
      sheet.getColumn(2 + maxDates + 1).width = 10;
      sheet.getColumn(2 + maxDates + 2).width = 10;
      sheet.getColumn(2 + maxDates + 3).width = 10;
    }

    sheet.views = [{ state: 'frozen', ySplit: 5, xSplit: 1 }];

    const safePeriod = periodLabel().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="KLE_My_Attendance_${safePeriod}.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const exportStudentReportPDF = async (req, res) => {
  try {
    const studentId = req.user._id;
    const student = await User.findById(studentId).populate('department semester section');
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const now = new Date();
    let start = null, end = null;
    if (req.query.from && req.query.to) {
      start = new Date(req.query.from); start.setHours(0,0,0,0);
      end   = new Date(req.query.to);   end.setHours(23,59,59,999);
    } else if (req.query.month && req.query.year) {
      const m = parseInt(req.query.month, 10) - 1;
      const y = parseInt(req.query.year, 10);
      start = new Date(y, m, 1, 0, 0, 0, 0);
      end   = new Date(y, m + 1, 0, 23, 59, 59, 999);
    } else if (req.query.monthly === 'true') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    const fmtDate = (d) => {
      if (!d) return '';
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return '';
      return `${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
    };

    const periodLabel = () => {
      if (req.query.month && req.query.year) {
        const mn = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];
        return `${mn[parseInt(req.query.month,10)-1]} ${req.query.year}`;
      }
      if (req.query.from && req.query.to) return `${req.query.from} to ${req.query.to}`;
      if (start && end) {
        const mn = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];
        return `${mn[now.getMonth()]} ${now.getFullYear()}`;
      }
      return 'Complete Semester Register';
    };

    let enrolledSubjects = [];
    if (student.department?._id && student.semester?._id) {
      enrolledSubjects = await Subject.find({
        department: student.department._id,
        semester:   student.semester._id,
        isActive:   true,
      });
    }

    const subjectRows = [];
    let overallPresent = 0, overallTotal = 0;
    const studentUsn = (student.usn || '').toUpperCase().trim();

    for (const sub of enrolledSubjects) {
      const sessFilter = {
        status:  { $in: ['submitted', 'completed', 'active'] },
        subject: sub._id,
      };
      if (start && end) sessFilter.date = { $gte: start, $lte: end };
      if (student.section?._id) sessFilter.sections = student.section._id;

      const sessions = await AttendanceSession.find(sessFilter).populate('records.student').sort('date');

      if (sessions.length === 0) continue;

      const dateSet = new Set();
      sessions.forEach(sess => {
        const dStr = fmtDate(sess.date || sess.createdAt);
        if (dStr) dateSet.add(dStr);
      });
      const dates = Array.from(dateSet).sort((a, b) => {
        const [da,ma,ya] = a.split('/').map(Number);
        const [db,mb,yb] = b.split('/').map(Number);
        return new Date(ya,ma-1,da) - new Date(yb,mb-1,db);
      });

      const sessionsByDate = {};
      sessions.forEach(sess => {
        const dk = fmtDate(sess.date || sess.createdAt);
        if (dk) {
          if (!sessionsByDate[dk]) sessionsByDate[dk] = [];
          sessionsByDate[dk].push(sess);
        }
      });

      let present = 0;
      const statusByDate = {};
      dates.forEach(dk => {
        const dateSessions = sessionsByDate[dk] || [];
        let status = 'A';

        for (const sess of dateSessions) {
          if (Array.isArray(sess.records)) {
            const rec = sess.records.find(r => {
              const sid = (r.student?._id || r.student)?.toString();
              const rUsn = (r.usn || r.student?.usn || '').toUpperCase().trim();
              return (sid && sid === studentId.toString()) || (studentUsn && rUsn && studentUsn === rUsn);
            });
            if (rec) {
              const st = (rec.status || '').toLowerCase();
              if (st === 'present' || st === 'p') {
                status = 'P';
                break;
              }
            }
          }
        }
        statusByDate[dk] = status;
        if (status === 'P') present++;
      });

      const total = dates.length, absent = total - present;
      const pct = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;
      overallPresent += present; overallTotal += total;
      subjectRows.push({ subjectName: sub.name, dates, statusByDate, total, present, absent, pct });
    }

    const overallPct = overallTotal > 0 ? parseFloat(((overallPresent / overallTotal) * 100).toFixed(2)) : 0;

    // PDF Generation
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape', bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    const safePeriod = periodLabel().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    res.setHeader('Content-Disposition', `attachment; filename="KLE_My_Attendance_${safePeriod}.pdf"`);
    doc.pipe(res);

    const pageW = doc.page.width, margin = 30, usableW = pageW - 2 * margin;

    // Header (Royal Blue)
    doc.rect(0, 0, pageW, 85).fill('#1e40af');
    doc.fontSize(15).fillColor('#ffffff').font('Helvetica-Bold')
      .text('KLE College of Engineering and Technology', margin, 10, { align: 'center', width: usableW });
    doc.fontSize(9).fillColor('#bfdbfe').font('Helvetica')
      .text(`Department: ${student.department?.name || 'N/A'}`, margin, 32, { align: 'center', width: usableW })
      .text(`Student: ${student.name}   |   USN: ${student.usn || 'N/A'}   |   Section: ${student.section?.name || 'N/A'}   |   Semester: ${student.semester?.number || 'N/A'}`, margin, 48, { align: 'center', width: usableW })
      .text(`Student Attendance Report   |   ${periodLabel()}`, margin, 63, { align: 'center', width: usableW });

    let y = 95;
    const rowH = 14, headerH = 20;

    subjectRows.forEach((sr) => {
      const subColW = 100;
      const remainW = usableW - subColW;
      const sumW = 45;
      const dateW = sr.dates.length > 0 ? Math.max(14, Math.floor((remainW - sumW * 4) / sr.dates.length)) : 20;
      const tableW = subColW + sr.dates.length * dateW + sumW * 4;

      if (y + headerH + rowH + 20 > doc.page.height - 40) {
        doc.addPage();
        y = 30;
      }

      // Subject header
      doc.rect(margin, y, tableW, headerH).fill('#1e3a8a');
      doc.fontSize(7).fillColor('#ffffff').font('Helvetica-Bold')
        .text(`Subject: ${sr.subjectName}`, margin + 3, y + 6, { width: subColW - 6, ellipsis: true });
      let x = margin + subColW;
      sr.dates.forEach(d => {
        doc.fontSize(5.5).fillColor('#ffffff').font('Helvetica-Bold')
          .text(d, x + 1, y + 4, { width: dateW - 2, align: 'center', ellipsis: true });
        x += dateW;
      });
      ['Total','Present','Absent','%'].forEach(lbl => {
        doc.fontSize(6).fillColor('#ffffff').font('Helvetica-Bold')
          .text(lbl, x + 1, y + 6, { width: sumW - 2, align: 'center' });
        x += sumW;
      });
      y += headerH;

      // Data row
      doc.rect(margin, y, tableW, rowH).fill('#f8fafc');
      doc.fontSize(7).fillColor('#1e293b').font('Helvetica')
        .text(sr.subjectName, margin + 3, y + 4, { width: subColW - 6, ellipsis: true });
      x = margin + subColW;
      sr.dates.forEach(d => {
        const status = sr.statusByDate[d] || 'A';
        doc.fontSize(7).fillColor(status === 'P' ? '#15803d' : '#b91c1c').font('Helvetica-Bold')
          .text(status, x + 1, y + 4, { width: dateW - 2, align: 'center' });
        x += dateW;
      });
      [String(sr.total), String(sr.present), String(sr.absent), `${sr.pct}%`].forEach((v, i) => {
        const c = i === 3 ? (sr.pct >= 75 ? '#15803d' : '#b91c1c') : '#374151';
        doc.fontSize(7).fillColor(c).font(i === 3 ? 'Helvetica-Bold' : 'Helvetica')
          .text(v, x + 1, y + 4, { width: sumW - 2, align: 'center' });
        x += sumW;
      });
      doc.rect(margin, y, tableW, rowH).stroke('#e2e8f0');
      y += rowH + 8;
    });

    // Overall summary
    if (y + 24 > doc.page.height - 40) { doc.addPage(); y = 30; }
    doc.rect(margin, y, usableW, 24).fill(overallPct >= 75 ? '#047857' : '#b91c1c');
    doc.fontSize(10).fillColor('#ffffff').font('Helvetica-Bold')
      .text(
        `OVERALL: Total Classes: ${overallTotal}  |  Present: ${overallPresent}  |  Absent: ${overallTotal - overallPresent}  |  Attendance: ${overallPct}%`,
        margin + 6, y + 7, { width: usableW - 12, align: 'center' }
      );

    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      const ph = doc.page.height, pw = doc.page.width;
      doc.rect(0, ph - 25, pw, 25).fill('#1e40af');
      doc.fontSize(7.5).fillColor('#ffffff').font('Helvetica')
        .text('KLE College of Engineering and Technology — Student Attendance Report', 30, ph - 16)
        .text(`Page ${i + 1} of ${pageCount}`, 0, ph - 16, { align: 'right', width: pw - 30 });
    }

    doc.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
