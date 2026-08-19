import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import AttendanceSession from '../models/AttendanceSession.js';
import User from '../models/User.js';
import Subject from '../models/Subject.js';
import Section from '../models/Section.js';
import Semester from '../models/Semester.js';
import Department from '../models/Department.js';
import mongoose from 'mongoose';
import {
  resolveDepartmentId,
  resolveSemesterId,
  resolveSectionId,
} from './adminController.js';

const COLLEGE_NAME = 'KLE College of Engineering and Technology';

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id) && String(id).length === 24;

// ─── Helper: parse date range from query ─────────────────────────────────────
function parseDateRange(query) {
  const now = new Date();
  let start = null, end = null;

  if (query.from && query.to) {
    start = new Date(query.from);
    start.setHours(0, 0, 0, 0);
    end = new Date(query.to);
    end.setHours(23, 59, 59, 999);
  } else if (query.month && query.year) {
    const m = parseInt(query.month, 10) - 1; // 0-indexed
    const y = parseInt(query.year, 10);
    start = new Date(y, m, 1, 0, 0, 0, 0);
    end   = new Date(y, m + 1, 0, 23, 59, 59, 999);
  } else if (query.type === 'weekly') {
    start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    end = new Date(now);
    end.setHours(23, 59, 59, 999);
  } else if (query.type === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (query.type === 'daily') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    end   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  }
  // If no date filter is passed or query.allDates === 'true', start & end remain null to fetch all semester records from MongoDB
  return { start, end };
}

// ─── Helper: format date as DD/MM/YYYY ───────────────────────────────────────
function fmtDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
}

// ─── Helper: format period label ─────────────────────────────────────────────
function periodLabel(query) {
  if (query.month && query.year) {
    const monthNames = ['January','February','March','April','May','June',
                        'July','August','September','October','November','December'];
    return `${monthNames[parseInt(query.month,10)-1]} ${query.year}`;
  }
  if (query.from && query.to) {
    return `${query.from} to ${query.to}`;
  }
  if (query.type === 'weekly') return 'Last 7 Days';
  if (query.type === 'monthly') {
    const now = new Date();
    const monthNames = ['January','February','March','April','May','June',
                        'July','August','September','October','November','December'];
    return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  }
  if (query.type === 'daily') return 'Today';
  return 'Complete Semester Register';
}

// ─── Core: build date-column attendance matrix ────────────────────────────────
async function buildAttendanceMatrix(sessions, enrolledStudents) {
  // 1. Collect all unique class dates (sorted ascending)
  const dateSet = new Set();
  sessions.forEach(sess => {
    const dStr = fmtDate(sess.date || sess.createdAt);
    if (dStr) dateSet.add(dStr);
  });
  const dates = Array.from(dateSet).sort((a, b) => {
    const [da, ma, ya] = a.split('/').map(Number);
    const [db, mb, yb] = b.split('/').map(Number);
    return new Date(ya, ma - 1, da) - new Date(yb, mb - 1, db);
  });

  // 2. Build a map: dateKey -> session (for record lookup)
  const sessionsByDate = {};
  sessions.forEach(sess => {
    const dk = fmtDate(sess.date || sess.createdAt);
    if (dk) {
      if (!sessionsByDate[dk]) sessionsByDate[dk] = [];
      sessionsByDate[dk].push(sess);
    }
  });

  // 3. Build unified student list (enrolled students + all students recorded in sessions)
  const studentMap = new Map();

  (enrolledStudents || []).forEach(stu => {
    const sid = stu._id ? stu._id.toString() : String(stu);
    studentMap.set(sid, {
      _id: sid,
      usn: (stu.usn || 'N/A').toUpperCase().trim(),
      name: stu.name || 'Unknown',
    });
  });

  sessions.forEach(sess => {
    (sess.records || []).forEach(r => {
      const studentObj = r.student;
      const sid = (studentObj?._id || studentObj)?.toString();
      const usn = (r.usn || studentObj?.usn || '').toUpperCase().trim();
      const name = r.studentName || studentObj?.name || 'Unknown';

      if (sid && !studentMap.has(sid)) {
        // Also check if existing student in map has same USN
        let existingKey = null;
        for (const [k, v] of studentMap.entries()) {
          if (usn && v.usn && v.usn === usn) {
            existingKey = k;
            break;
          }
        }
        if (!existingKey) {
          studentMap.set(sid, {
            _id: sid,
            usn: usn || 'N/A',
            name: name,
          });
        }
      }
    });
  });

  const allStudents = Array.from(studentMap.values());

  // 4. Build student rows with accurate P/A matching
  const studentRows = allStudents.map(student => {
    const sid = student._id.toString();
    const sUsn = (student.usn || '').toUpperCase().trim();
    const statusByDate = {};
    let present = 0;

    dates.forEach(dk => {
      const dateSessions = sessionsByDate[dk] || [];
      let status = 'A'; // default absent if not marked present

      for (const sess of dateSessions) {
        if (Array.isArray(sess.records)) {
          const rec = sess.records.find(r => {
            const rSid = (r.student?._id || r.student)?.toString();
            const rUsn = (r.usn || r.student?.usn || '').toUpperCase().trim();
            if (rSid && rSid === sid) return true;
            if (rUsn && sUsn && rUsn === sUsn) return true;
            return false;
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

    const total = dates.length;
    const absent = total - present;
    const pct = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;

    return {
      usn: student.usn || 'N/A',
      name: student.name,
      statusByDate,
      total,
      present,
      absent,
      pct,
    };
  });

  // Sort alphabetically by USN
  studentRows.sort((a, b) => (a.usn || '').localeCompare(b.usn || ''));

  return { dates, students: studentRows };
}

// ─── Helper: fetch sessions with security filter ──────────────────────────────
async function fetchFilteredSessions(query, teacherId = null) {
  const { start, end } = parseDateRange(query);
  const filter = {
    status: { $in: ['submitted', 'completed', 'active'] },
  };

  if (start && end) {
    filter.date = { $gte: start, $lte: end };
  }

  if (teacherId) filter.teacher = teacherId;

  const deptId = await resolveDepartmentId(query.department);
  if (deptId) filter.department = deptId;

  const semId = await resolveSemesterId(query.semester, deptId);
  if (semId) filter.semester = semId;

  const secId = await resolveSectionId(query.section, deptId, semId);
  if (secId) filter.sections = secId;

  if (query.subject && isValidObjectId(query.subject)) {
    filter.subject = query.subject;
  }

  return AttendanceSession.find(filter)
    .populate('subject teacher department semester sections records.student')
    .sort('date');
}

// ─── Helper: fetch enrolled students for a section/semester/dept ──────────────
async function fetchEnrolledStudents(departmentId, semesterId, sectionId) {
  const filter = {
    role: 'student',
    isActive: true,
  };
  if (departmentId) filter.department = departmentId;
  if (semesterId)   filter.semester   = semesterId;
  if (sectionId)    filter.section    = sectionId;

  return User.find(filter).select('name usn section department semester').sort('usn');
}

// ─── Helper: validate teacher owns the requested subject/section ──────────────
async function validateTeacherAuthorization(teacherId, subjectId, departmentId, semesterId, sectionId) {
  if (!subjectId) return true;
  const subject = await Subject.findById(subjectId);
  if (!subject) return false;
  if (subject.teacher && subject.teacher.toString() !== teacherId.toString()) return false;
  if (departmentId && subject.department.toString() !== departmentId.toString()) return false;
  if (semesterId   && subject.semester.toString()   !== semesterId.toString())   return false;
  return true;
}

// ─── Helper: write professional Excel register sheet ─────────────────────────
function writeRegisterSheet(sheet, matrix, meta) {
  const { dates, students } = matrix;
  const { collegeName, department, subject, semester, division, period } = meta;

  const totalCols = 2 + dates.length + 4; // USN + Name + dates + Total + Present + Absent + %

  const colLetter = (n) => {
    let result = '';
    while (n > 0) {
      n--;
      result = String.fromCharCode(65 + (n % 26)) + result;
      n = Math.floor(n / 26);
    }
    return result;
  };

  const lastColLetter = colLetter(totalCols);

  // ── Palette (Royal Navy & Cobalt Blue institutional theme) ──
  const brandDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } }; // Royal Blue
  const brandMidBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Cobalt
  const brandSubBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  const dateColBg     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }; // Navy Blue for dates
  const summaryHdBg   = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } }; // Emerald
  const whiteText     = { color: { argb: 'FFFFFFFF' } };
  const lightRowBg    = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  const altRowBg      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
  const presentBg     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } }; // Soft green
  const absentBg      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } }; // Soft red

  const centerMid = { horizontal: 'center', vertical: 'middle' };
  const leftMid   = { horizontal: 'left',   vertical: 'middle' };

  let rowIdx = 1;

  // Row 1: College Name
  sheet.mergeCells(`A${rowIdx}:${lastColLetter}${rowIdx}`);
  const r1 = sheet.getCell(`A${rowIdx}`);
  r1.value = collegeName;
  r1.font  = { bold: true, size: 16, color: whiteText, name: 'Calibri' };
  r1.fill  = brandDarkBlue;
  r1.alignment = centerMid;
  sheet.getRow(rowIdx).height = 36;
  rowIdx++;

  // Row 2: Department
  sheet.mergeCells(`A${rowIdx}:${lastColLetter}${rowIdx}`);
  const r2 = sheet.getCell(`A${rowIdx}`);
  r2.value = `Department: ${department}`;
  r2.font  = { bold: true, size: 11, color: whiteText, name: 'Calibri' };
  r2.fill  = brandMidBlue;
  r2.alignment = centerMid;
  sheet.getRow(rowIdx).height = 22;
  rowIdx++;

  // Row 3: Subject | Semester | Division
  sheet.mergeCells(`A${rowIdx}:${lastColLetter}${rowIdx}`);
  const r3 = sheet.getCell(`A${rowIdx}`);
  r3.value = [
    subject  ? `Subject: ${subject}` : null,
    semester ? `Semester: ${semester}` : null,
    division ? `Division: ${division}` : null,
  ].filter(Boolean).join('   |   ');
  r3.font  = { bold: true, size: 11, color: whiteText, name: 'Calibri' };
  r3.fill  = brandSubBlue;
  r3.alignment = centerMid;
  sheet.getRow(rowIdx).height = 20;
  rowIdx++;

  // Row 4: Period
  sheet.mergeCells(`A${rowIdx}:${lastColLetter}${rowIdx}`);
  const r4 = sheet.getCell(`A${rowIdx}`);
  r4.value = `Attendance Register: ${period}`;
  r4.font  = { bold: true, size: 11, color: whiteText, name: 'Calibri' };
  r4.fill  = brandDarkBlue;
  r4.alignment = centerMid;
  sheet.getRow(rowIdx).height = 20;
  rowIdx++;

  // Row 5: blank separator
  sheet.getRow(rowIdx).height = 8;
  rowIdx++;

  // Row 6: Header row
  const headerRow = sheet.getRow(rowIdx);
  headerRow.height = 28;
  headerRow.getCell(1).value = 'USN';
  headerRow.getCell(2).value = 'Student Name';

  dates.forEach((d, i) => {
    const cell = headerRow.getCell(3 + i);
    cell.value = d;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.font = { bold: true, size: 8.5, color: whiteText };
    cell.fill = dateColBg;
    addBorder(cell);
  });

  const summaryLabels = ['Total Classes', 'Present', 'Absent', '%'];
  summaryLabels.forEach((lbl, i) => {
    const cell = headerRow.getCell(3 + dates.length + i);
    cell.value = lbl;
    cell.alignment = centerMid;
    cell.font = { bold: true, size: 9, color: whiteText };
    cell.fill = summaryHdBg;
    addBorder(cell);
  });

  [1, 2].forEach(ci => {
    const cell = headerRow.getCell(ci);
    cell.font = { bold: true, size: 10, color: whiteText };
    cell.fill = brandDarkBlue;
    cell.alignment = leftMid;
    addBorder(cell);
  });

  rowIdx++;

  // Data rows
  students.forEach((stu, idx) => {
    const row = sheet.getRow(rowIdx);
    row.height = 19;

    row.getCell(1).value = stu.usn;
    row.getCell(1).font  = { name: 'Courier New', size: 9.5, bold: true };
    row.getCell(2).value = stu.name;
    row.getCell(2).font  = { size: 10 };

    const rowBg = idx % 2 === 0 ? lightRowBg : altRowBg;
    [1, 2].forEach(ci => {
      row.getCell(ci).fill = rowBg;
      row.getCell(ci).alignment = leftMid;
      addBorder(row.getCell(ci));
    });

    dates.forEach((d, i) => {
      const cell = row.getCell(3 + i);
      const status = stu.statusByDate[d] || 'A';
      cell.value     = status;
      cell.alignment = centerMid;
      if (status === 'P') {
        cell.fill = presentBg;
        cell.font = { bold: true, color: { argb: 'FF15803D' }, size: 9.5 };
      } else {
        cell.fill = absentBg;
        cell.font = { bold: true, color: { argb: 'FFB91C1C' }, size: 9.5 };
      }
      addBorder(cell);
    });

    const summaryVals = [stu.total, stu.present, stu.absent, `${stu.pct}%`];
    summaryVals.forEach((v, i) => {
      const cell = row.getCell(3 + dates.length + i);
      cell.value     = v;
      cell.alignment = centerMid;
      cell.fill      = rowBg;
      cell.font      = {
        bold: i === 3,
        size: 9,
        color: i === 3
          ? { argb: stu.pct >= 75 ? 'FF15803D' : 'FFB91C1C' }
          : { argb: 'FF1E293B' }
      };
      addBorder(cell);
    });

    rowIdx++;
  });

  // ── Column widths ──
  sheet.getColumn(1).width = 15;
  sheet.getColumn(2).width = 25;
  dates.forEach((_, i) => { sheet.getColumn(3 + i).width = 8; });
  sheet.getColumn(3 + dates.length).width     = 13;
  sheet.getColumn(3 + dates.length + 1).width = 10;
  sheet.getColumn(3 + dates.length + 2).width = 10;
  sheet.getColumn(3 + dates.length + 3).width = 10;

  // Freeze header row
  sheet.views = [{ state: 'frozen', ySplit: 6, xSplit: 2 }];
}

function addBorder(cell) {
  cell.border = {
    top:    { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left:   { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right:  { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };
}

// ─── Helper: write PDF register ───────────────────────────────────────────────
function writePDFRegister(doc, matrix, meta) {
  const { dates, students } = matrix;
  const { collegeName, department, subject, semester, division, period } = meta;

  const pageW = doc.page.width;
  const margin = 30;
  const usableW = pageW - 2 * margin;

  // Header block (Royal Navy blue)
  doc.rect(0, 0, pageW, 90).fill('#1e40af');
  doc.fontSize(16).fillColor('#ffffff').font('Helvetica-Bold')
    .text(collegeName, margin, 12, { align: 'center', width: usableW });
  doc.fontSize(10).fillColor('#bfdbfe').font('Helvetica')
    .text(`Department: ${department}`, margin, 34, { align: 'center', width: usableW });
  doc.fontSize(9).fillColor('#e0e7ff')
    .text([
      subject  ? `Subject: ${subject}` : null,
      semester ? `Semester: ${semester}` : null,
      division ? `Division: ${division}` : null,
    ].filter(Boolean).join('   |   '), margin, 50, { align: 'center', width: usableW });
  doc.fontSize(9).fillColor('#e0e7ff')
    .text(`Attendance Register: ${period}`, margin, 64, { align: 'center', width: usableW });

  doc.fillColor('#000000').moveDown(0);
  const tableTop = 100;

  const usnW   = 75;
  const nameW  = 115;
  const sumW   = 50;
  const totalSumW = sumW * 4;
  const remainW = usableW - usnW - nameW - totalSumW;
  const dateW   = dates.length > 0 ? Math.max(14, Math.floor(remainW / dates.length)) : 20;

  const cols = [
    { label: 'USN',     w: usnW },
    { label: 'Name',    w: nameW },
    ...dates.map(d => ({ label: d, w: dateW, isDate: true })),
    { label: 'Total',   w: sumW },
    { label: 'Present', w: sumW },
    { label: 'Absent',  w: sumW },
    { label: '%',       w: sumW },
  ];

  const rowH     = 14;
  const headerH  = 20;

  const drawTableHeader = (y) => {
    doc.rect(margin, y, usableW, headerH).fill('#1e3a8a');
    let x = margin;
    cols.forEach(col => {
      doc.fontSize(5.5).fillColor('#ffffff').font('Helvetica-Bold')
        .text(col.label, x + 2, y + 4, { width: col.w - 4, align: 'center', ellipsis: true });
      x += col.w;
    });
    return y + headerH;
  };

  let y = drawTableHeader(tableTop);

  students.forEach((stu, idx) => {
    if (y + rowH > doc.page.height - 50) {
      doc.addPage();
      y = drawTableHeader(30);
    }

    const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
    doc.rect(margin, y, usableW, rowH).fill(bg);

    let x = margin;
    // USN
    doc.fontSize(6).fillColor('#1e293b').font('Helvetica-Bold')
      .text(stu.usn, x + 2, y + 4, { width: cols[0].w - 4, ellipsis: true });
    x += cols[0].w;
    // Name
    doc.fontSize(6).fillColor('#1e293b').font('Helvetica')
      .text(stu.name, x + 2, y + 4, { width: cols[1].w - 4, ellipsis: true });
    x += cols[1].w;
    // Date cells
    dates.forEach(dk => {
      const status = stu.statusByDate[dk] || 'A';
      const color  = status === 'P' ? '#15803d' : '#b91c1c';
      doc.fontSize(6.5).fillColor(color).font('Helvetica-Bold')
        .text(status, x + 1, y + 4, { width: dateW - 2, align: 'center' });
      x += dateW;
    });
    // Summary
    [String(stu.total), String(stu.present), String(stu.absent), `${stu.pct}%`].forEach((v, i) => {
      const color = i === 3 ? (stu.pct >= 75 ? '#15803d' : '#b91c1c') : '#374151';
      doc.fontSize(6.5).fillColor(color).font(i === 3 ? 'Helvetica-Bold' : 'Helvetica')
        .text(v, x + 1, y + 4, { width: sumW - 2, align: 'center' });
      x += sumW;
    });

    // Row border
    doc.rect(margin, y, usableW, rowH).stroke('#e2e8f0');

    y += rowH;
  });
}

// ─── PREVIEW endpoint (JSON for table display) ────────────────────────────────
export const getReportPreview = async (req, res) => {
  try {
    const teacherId = req.user.role === 'teacher' ? req.user._id : null;
    const sessions  = await fetchFilteredSessions(req.query, teacherId);

    const rows = [];
    sessions.forEach(sess => {
      if (!sess.subject) return;
      (sess.records || []).forEach(r => {
        rows.push({
          usn:        r.usn || r.student?.usn || 'N/A',
          name:       r.studentName || r.student?.name || 'N/A',
          dept:       sess.department?.name || 'N/A',
          semester:   sess.semester?.number ? `Sem ${sess.semester.number}` : 'N/A',
          section:    sess.sections?.map(s => s.name).join(', ') || 'N/A',
          subject:    sess.subject?.name || 'N/A',
          teacher:    sess.teacher?.name || 'N/A',
          date:       fmtDate(sess.date || sess.createdAt),
          time:       r.markedTime || (sess.startTime && sess.endTime ? `${sess.startTime} - ${sess.endTime}` : (sess.startTime || '')),
          confidence: r.confidence || 0,
          status:     r.status,
        });
      });
    });

    res.json({ count: rows.length, rows: rows.slice(0, 100) });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── TEACHER / ADMIN: Detailed Class Register Excel ──────────────────────────
export const generateExcelReport = async (req, res) => {
  try {
    const isTeacher = req.user.role === 'teacher';
    const teacherId = isTeacher ? req.user._id : null;

    if (isTeacher && req.query.subject) {
      const authorized = await validateTeacherAuthorization(
        teacherId,
        req.query.subject,
        req.query.department,
        req.query.semester,
        req.query.section
      );
      if (!authorized) {
        return res.status(403).json({ message: 'You are not authorized to export reports for this subject/class.' });
      }
    }

    const sessions = await fetchFilteredSessions(req.query, teacherId);

    const departmentId = await resolveDepartmentId(req.query.department);
    const semesterId   = await resolveSemesterId(req.query.semester, departmentId);
    const sectionId    = await resolveSectionId(req.query.section, departmentId, semesterId);

    const enrolledStudents = await fetchEnrolledStudents(departmentId, semesterId, sectionId);
    const matrix = await buildAttendanceMatrix(sessions, enrolledStudents);

    const deptDoc = departmentId ? await Department.findById(departmentId) : null;
    const semDoc  = semesterId   ? await Semester.findById(semesterId)     : null;
    const secDoc  = sectionId    ? await Section.findById(sectionId)       : null;
    const subDoc  = (req.query.subject && isValidObjectId(req.query.subject))
                  ? await Subject.findById(req.query.subject) : null;

    const meta = {
      collegeName: COLLEGE_NAME,
      department:  deptDoc?.name  || 'All Departments',
      subject:     subDoc?.name   || 'All Subjects',
      semester:    semDoc?.number ? `Semester ${semDoc.number}` : 'All Semesters',
      division:    secDoc?.name   || 'All Sections',
      period:      periodLabel(req.query),
    };

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KLE Smart Attendance System';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Attendance Register');
    writeRegisterSheet(sheet, matrix, meta);

    const safePeriod = periodLabel(req.query).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    const filename = `KLE_Attendance_Register_${safePeriod}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (e) {
    console.error('Excel generation error:', e);
    res.status(500).json({ message: e.message });
  }
};

// ─── TEACHER / ADMIN: Detailed Class Register PDF ────────────────────────────
export const generatePDFReport = async (req, res) => {
  try {
    const isTeacher = req.user.role === 'teacher';
    const teacherId = isTeacher ? req.user._id : null;

    if (isTeacher && req.query.subject) {
      const authorized = await validateTeacherAuthorization(
        teacherId,
        req.query.subject,
        req.query.department,
        req.query.semester,
        req.query.section
      );
      if (!authorized) {
        return res.status(403).json({ message: 'You are not authorized to export reports for this subject/class.' });
      }
    }

    const sessions = await fetchFilteredSessions(req.query, teacherId);

    const departmentId = await resolveDepartmentId(req.query.department);
    const semesterId   = await resolveSemesterId(req.query.semester, departmentId);
    const sectionId    = await resolveSectionId(req.query.section, departmentId, semesterId);

    const enrolledStudents = await fetchEnrolledStudents(departmentId, semesterId, sectionId);
    const matrix = await buildAttendanceMatrix(sessions, enrolledStudents);

    const deptDoc = departmentId ? await Department.findById(departmentId) : null;
    const semDoc  = semesterId   ? await Semester.findById(semesterId)     : null;
    const secDoc  = sectionId    ? await Section.findById(sectionId)       : null;
    const subDoc  = (req.query.subject && isValidObjectId(req.query.subject))
                  ? await Subject.findById(req.query.subject) : null;

    const meta = {
      collegeName: COLLEGE_NAME,
      department:  deptDoc?.name  || 'All Departments',
      subject:     subDoc?.name   || 'All Subjects',
      semester:    semDoc?.number ? `Semester ${semDoc.number}` : 'All Semesters',
      division:    secDoc?.name   || 'All Sections',
      period:      periodLabel(req.query),
    };

    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape', bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    const safePeriod = periodLabel(req.query).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    res.setHeader('Content-Disposition', `attachment; filename="KLE_Attendance_${safePeriod}.pdf"`);
    doc.pipe(res);

    writePDFRegister(doc, matrix, meta);

    // Page footer
    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      const ph = doc.page.height;
      const pw = doc.page.width;
      doc.rect(0, ph - 28, pw, 28).fill('#1e40af');
      doc.fontSize(7.5).fillColor('#ffffff').font('Helvetica')
        .text(`${COLLEGE_NAME} — Attendance Register`, 30, ph - 18)
        .text(`Page ${i + 1} of ${pageCount}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
              0, ph - 18, { align: 'right', width: pw - 30 });
    }

    doc.end();
  } catch (e) {
    console.error('PDF generation error:', e);
    res.status(500).json({ message: e.message });
  }
};

// ─── ADMIN: Overall Multi-Subject Report Excel ────────────────────────────────
export const generateAdminOverallReport = async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);
    const departmentId = await resolveDepartmentId(req.query.department);
    const semesterId   = await resolveSemesterId(req.query.semester, departmentId);
    const sectionId    = await resolveSectionId(req.query.section, departmentId, semesterId);

    // 1. Find all subjects for this dept/semester
    const subjectFilter = { isActive: true };
    if (departmentId) subjectFilter.department = departmentId;
    if (semesterId)   subjectFilter.semester   = semesterId;
    const subjects = await Subject.find(subjectFilter).populate('department semester');

    // 2. Find enrolled students
    const students = await fetchEnrolledStudents(departmentId, semesterId, sectionId);

    // 3. For each subject, build per-student stats
    const subjectStats = [];
    for (const sub of subjects) {
      const sessFilter = {
        status: { $in: ['submitted', 'completed', 'active'] },
        subject: sub._id,
      };
      if (start && end) sessFilter.date = { $gte: start, $lte: end };
      if (departmentId) sessFilter.department = departmentId;
      if (semesterId)   sessFilter.semester   = semesterId;
      if (sectionId)    sessFilter.sections   = sectionId;

      const sessions = await AttendanceSession.find(sessFilter).populate('records.student');
      const totalClasses = sessions.length;
      if (totalClasses === 0) continue;

      const studentPresentMap = {};
      students.forEach(s => { studentPresentMap[s._id.toString()] = 0; });

      sessions.forEach(sess => {
        (sess.records || []).forEach(rec => {
          const sid = (rec.student?._id || rec.student)?.toString();
          const rUsn = (rec.usn || rec.student?.usn || '').toUpperCase().trim();
          const isPresent = (rec.status || '').toLowerCase() === 'present' || (rec.status || '').toLowerCase() === 'p';

          if (isPresent) {
            const matched = students.find(s => {
              const sId = s._id.toString();
              const sUsn = (s.usn || '').toUpperCase().trim();
              return (sid && sid === sId) || (rUsn && sUsn && rUsn === sUsn);
            });
            if (matched) {
              const mId = matched._id.toString();
              studentPresentMap[mId] = (studentPresentMap[mId] || 0) + 1;
            }
          }
        });
      });

      subjectStats.push({
        subjectId:   sub._id.toString(),
        subjectName: sub.name,
        subjectCode: sub.code,
        totalClasses,
        studentPresentMap,
      });
    }

    if (subjectStats.length === 0) {
      return res.status(404).json({ message: 'No attendance records found for the selected filters.' });
    }

    // 4. Build matrix rows
    const rows = students.map(stu => {
      const sid = stu._id.toString();
      let overallPresent = 0;
      let overallTotal   = 0;

      const subjectPercentages = subjectStats.map(ss => {
        const present = ss.studentPresentMap[sid] || 0;
        const total   = ss.totalClasses;
        overallPresent += present;
        overallTotal   += total;
        const pct = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;
        return { name: ss.subjectName, code: ss.subjectCode, pct };
      });

      const overallPct = overallTotal > 0
        ? parseFloat(((overallPresent / overallTotal) * 100).toFixed(2))
        : 0;

      return { usn: stu.usn || 'N/A', name: stu.name, subjectPercentages, overallPct, overallPresent, overallTotal };
    });
    rows.sort((a, b) => (a.usn || '').localeCompare(b.usn || ''));

    // 5. Build Excel
    const deptDoc = departmentId ? await Department.findById(departmentId) : null;
    const semDoc  = semesterId   ? await Semester.findById(semesterId)     : null;
    const secDoc  = sectionId    ? await Section.findById(sectionId)       : null;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'KLE Smart Attendance System';
    const sheet = workbook.addWorksheet('Overall Attendance');

    const numSubjects = subjectStats.length;
    const totalCols   = 2 + numSubjects + 1;
    const colLetter = (n) => {
      let result = '';
      while (n > 0) { n--; result = String.fromCharCode(65 + (n % 26)) + result; n = Math.floor(n / 26); }
      return result;
    };
    const lastCol = colLetter(totalCols);

    const brandDarkBlue = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    const brandMidBlue  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    const colHdBg       = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    const overallBg     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    const white         = { color: { argb: 'FFFFFFFF' } };
    const lightGray     = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    const center        = { horizontal: 'center', vertical: 'middle' };
    const left          = { horizontal: 'left',   vertical: 'middle' };

    let ri = 1;

    const mRow = (row, val, bg, fontOpts) => {
      sheet.mergeCells(`A${row}:${lastCol}${row}`);
      const c = sheet.getCell(`A${row}`);
      c.value = val; c.fill = bg; c.font = { ...fontOpts, color: white }; c.alignment = center;
    };

    mRow(ri++, COLLEGE_NAME, brandDarkBlue, { bold: true, size: 16, name: 'Calibri' });
    mRow(ri++, `Department: ${deptDoc?.name || 'All'}   |   Semester: ${semDoc?.number ? `Sem ${semDoc.number}` : 'All'}   |   Section: ${secDoc?.name || 'All'}`, brandMidBlue, { bold: true, size: 11 });
    mRow(ri++, `Overall Multi-Subject Attendance Report   |   ${periodLabel(req.query)}`, brandDarkBlue, { bold: true, size: 11 });
    sheet.getRow(1).height = 36; sheet.getRow(2).height = 22; sheet.getRow(3).height = 20;
    ri++; // blank row

    // Header row
    const hRow = sheet.getRow(ri++);
    hRow.height = 28;
    hRow.getCell(1).value = 'USN';
    hRow.getCell(2).value = 'Student Name';
    subjectStats.forEach((ss, i) => {
      const cell = hRow.getCell(3 + i);
      cell.value = `${ss.subjectCode}\n(${ss.subjectName})`;
      cell.alignment = { ...center, wrapText: true };
      cell.font = { bold: true, size: 8.5, color: white };
      cell.fill = colHdBg;
      addBorder(cell);
    });
    const overallCell = hRow.getCell(3 + numSubjects);
    overallCell.value = 'Overall %';
    overallCell.alignment = center;
    overallCell.font = { bold: true, size: 9, color: white };
    overallCell.fill = overallBg;
    addBorder(overallCell);
    [1, 2].forEach(ci => {
      hRow.getCell(ci).font = { bold: true, size: 10, color: white };
      hRow.getCell(ci).fill = brandDarkBlue;
      hRow.getCell(ci).alignment = left;
      addBorder(hRow.getCell(ci));
    });

    // Data rows
    rows.forEach((row, idx) => {
      const dr = sheet.getRow(ri++);
      dr.height = 18;
      const bg = idx % 2 === 0 ? lightGray : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      dr.getCell(1).value = row.usn;
      dr.getCell(1).font  = { name: 'Courier New', size: 9.5, bold: true };
      dr.getCell(2).value = row.name;
      dr.getCell(2).font  = { size: 10 };
      [1, 2].forEach(ci => { dr.getCell(ci).fill = bg; dr.getCell(ci).alignment = left; addBorder(dr.getCell(ci)); });

      row.subjectPercentages.forEach((sp, i) => {
        const cell = dr.getCell(3 + i);
        cell.value     = `${sp.pct}%`;
        cell.alignment = center;
        cell.fill      = bg;
        cell.font      = { bold: true, size: 9, color: { argb: sp.pct >= 75 ? 'FF15803D' : 'FFB91C1C' } };
        addBorder(cell);
      });

      const oc = dr.getCell(3 + numSubjects);
      oc.value     = `${row.overallPct}%`;
      oc.alignment = center;
      oc.fill      = bg;
      oc.font      = { bold: true, size: 10, color: { argb: row.overallPct >= 75 ? 'FF15803D' : 'FFB91C1C' } };
      addBorder(oc);
    });

    // Column widths
    sheet.getColumn(1).width = 15;
    sheet.getColumn(2).width = 25;
    subjectStats.forEach((_, i) => { sheet.getColumn(3 + i).width = 14; });
    sheet.getColumn(3 + numSubjects).width = 13;

    sheet.views = [{ state: 'frozen', ySplit: 5, xSplit: 2 }];

    const safePeriod = periodLabel(req.query).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="KLE_Overall_Report_${safePeriod}.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (e) {
    console.error('Overall report error:', e);
    res.status(500).json({ message: e.message });
  }
};

// ─── ADMIN: Overall Multi-Subject Report PDF ──────────────────────────────────
export const generateAdminOverallPDF = async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);
    const departmentId = await resolveDepartmentId(req.query.department);
    const semesterId   = await resolveSemesterId(req.query.semester, departmentId);
    const sectionId    = await resolveSectionId(req.query.section, departmentId, semesterId);

    const subjectFilter = { isActive: true };
    if (departmentId) subjectFilter.department = departmentId;
    if (semesterId)   subjectFilter.semester   = semesterId;
    const subjects = await Subject.find(subjectFilter);

    const students = await fetchEnrolledStudents(departmentId, semesterId, sectionId);

    const subjectStats = [];
    for (const sub of subjects) {
      const sessFilter = {
        status: { $in: ['submitted', 'completed', 'active'] },
        subject: sub._id,
      };
      if (start && end) sessFilter.date = { $gte: start, $lte: end };
      if (departmentId) sessFilter.department = departmentId;
      if (semesterId)   sessFilter.semester   = semesterId;
      if (sectionId)    sessFilter.sections   = sectionId;

      const sessions = await AttendanceSession.find(sessFilter).populate('records.student');
      const totalClasses = sessions.length;
      if (totalClasses === 0) continue;

      const spMap = {};
      students.forEach(s => { spMap[s._id.toString()] = 0; });
      sessions.forEach(sess => {
        (sess.records || []).forEach(rec => {
          const sid = (rec.student?._id || rec.student)?.toString();
          const rUsn = (rec.usn || rec.student?.usn || '').toUpperCase().trim();
          const isPresent = (rec.status || '').toLowerCase() === 'present' || (rec.status || '').toLowerCase() === 'p';

          if (isPresent) {
            const matched = students.find(s => {
              const sId = s._id.toString();
              const sUsn = (s.usn || '').toUpperCase().trim();
              return (sid && sid === sId) || (rUsn && sUsn && rUsn === sUsn);
            });
            if (matched) {
              const mId = matched._id.toString();
              spMap[mId] = (spMap[mId] || 0) + 1;
            }
          }
        });
      });

      subjectStats.push({ subjectName: sub.name, subjectCode: sub.code, totalClasses, studentPresentMap: spMap });
    }

    const rows = students.map(stu => {
      const sid = stu._id.toString();
      let overallPresent = 0, overallTotal = 0;
      const subPcts = subjectStats.map(ss => {
        const p = ss.studentPresentMap[sid] || 0;
        overallPresent += p; overallTotal += ss.totalClasses;
        return parseFloat(((p / ss.totalClasses) * 100).toFixed(2));
      });
      const overallPct = overallTotal > 0 ? parseFloat(((overallPresent / overallTotal) * 100).toFixed(2)) : 0;
      return { usn: stu.usn || 'N/A', name: stu.name, subPcts, overallPct };
    });
    rows.sort((a, b) => (a.usn || '').localeCompare(b.usn || ''));

    const deptDoc = departmentId ? await Department.findById(departmentId) : null;
    const semDoc  = semesterId   ? await Semester.findById(semesterId)     : null;
    const secDoc  = sectionId    ? await Section.findById(sectionId)       : null;

    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape', bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    const safePeriod = periodLabel(req.query).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    res.setHeader('Content-Disposition', `attachment; filename="KLE_Overall_${safePeriod}.pdf"`);
    doc.pipe(res);

    const pageW   = doc.page.width;
    const margin  = 30;
    const usableW = pageW - 2 * margin;

    // Header
    doc.rect(0, 0, pageW, 80).fill('#1e40af');
    doc.fontSize(15).fillColor('#ffffff').font('Helvetica-Bold')
      .text(COLLEGE_NAME, margin, 10, { align: 'center', width: usableW });
    doc.fontSize(9).fillColor('#bfdbfe').font('Helvetica')
      .text(`Department: ${deptDoc?.name || 'All'}   |   Semester: ${semDoc?.number ? `Sem ${semDoc.number}` : 'All'}   |   Section: ${secDoc?.name || 'All'}`, margin, 32, { align: 'center', width: usableW })
      .text(`Overall Attendance Report   |   ${periodLabel(req.query)}`, margin, 48, { align: 'center', width: usableW });

    const tableTop = 90;
    const usnW  = 65, nameW = 100;
    const remainW = usableW - usnW - nameW;
    const subColW = subjectStats.length > 0 ? Math.max(40, Math.floor(remainW / (subjectStats.length + 1))) : 50;
    const overallW = subColW;
    const rowH = 14, headerH = 22;

    const cols = [
      { label: 'USN',  w: usnW },
      { label: 'Name', w: nameW },
      ...subjectStats.map(ss => ({ label: `${ss.subjectCode}`, w: subColW })),
      { label: 'Overall %', w: overallW },
    ];

    const drawHeader = (y) => {
      doc.rect(margin, y, usableW, headerH).fill('#1e3a8a');
      let x = margin;
      cols.forEach((col, i) => {
        const fill = i === cols.length - 1 ? '#047857' : '#1e3a8a';
        if (i === cols.length - 1) doc.rect(x, y, col.w, headerH).fill(fill);
        doc.fontSize(6).fillColor('#ffffff').font('Helvetica-Bold')
          .text(col.label, x + 2, y + 6, { width: col.w - 4, align: 'center', ellipsis: true });
        x += col.w;
      });
      return y + headerH;
    };

    let y = drawHeader(tableTop);

    rows.forEach((row, idx) => {
      if (y + rowH > doc.page.height - 40) { doc.addPage(); y = drawHeader(30); }
      const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(margin, y, usableW, rowH).fill(bg);
      let x = margin;
      doc.fontSize(6).fillColor('#1e293b').font('Helvetica-Bold').text(row.usn, x + 2, y + 4, { width: usnW - 4, ellipsis: true }); x += usnW;
      doc.fontSize(6).fillColor('#1e293b').font('Helvetica').text(row.name, x + 2, y + 4, { width: nameW - 4, ellipsis: true }); x += nameW;
      row.subPcts.forEach(pct => {
        const c = pct >= 75 ? '#15803d' : '#b91c1c';
        doc.fontSize(6.5).fillColor(c).font('Helvetica-Bold').text(`${pct}%`, x + 1, y + 4, { width: subColW - 2, align: 'center' }); x += subColW;
      });
      const oc = row.overallPct >= 75 ? '#15803d' : '#b91c1c';
      doc.fontSize(7).fillColor(oc).font('Helvetica-Bold').text(`${row.overallPct}%`, x + 1, y + 4, { width: overallW - 2, align: 'center' });
      doc.rect(margin, y, usableW, rowH).stroke('#e2e8f0');
      y += rowH;
    });

    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      const ph = doc.page.height, pw = doc.page.width;
      doc.rect(0, ph - 25, pw, 25).fill('#1e40af');
      doc.fontSize(7.5).fillColor('#ffffff').font('Helvetica')
        .text(`${COLLEGE_NAME} — Overall Attendance Report`, 30, ph - 16)
        .text(`Page ${i + 1} of ${pageCount}`, 0, ph - 16, { align: 'right', width: pw - 30 });
    }
    doc.end();
  } catch (e) {
    console.error('Overall PDF error:', e);
    res.status(500).json({ message: e.message });
  }
};
