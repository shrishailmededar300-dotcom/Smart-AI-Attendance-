import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import Department from '../models/Department.js';
import Semester from '../models/Semester.js';
import Section from '../models/Section.js';
import Classroom from '../models/Classroom.js';
import Subject from '../models/Subject.js';
import Timetable from '../models/Timetable.js';
import User from '../models/User.js';
import AttendanceSession from '../models/AttendanceSession.js';
import Event from '../models/Event.js';
import Leave from '../models/Leave.js';
import { logAction } from '../utils/audit.js';
import {
  cleanupSubjectReferences,
  cleanupTeacherReferences,
  cleanupClassroomReferences,
  cleanupDepartmentReferences,
  cleanupStudentReferences,
} from '../utils/cleanup.js';
import { validateTimetableSlot } from '../utils/timetableValidator.js';
import mongoose from 'mongoose';

import { registerFaceEmbeddings, refreshAICache } from '../services/aiService.js';

const emitDataRefresh = (req, entity, action, id) => {
  try {
    const io = req.app.get('io');
    if (io) {
      io.emit('data:refresh', { entity, action, id, timestamp: Date.now() });
    }
  } catch (_) {}
};

const handleAdminError = (res, error) => {
  if (error.code === 11000 && error.keyValue) {
    const field = Object.keys(error.keyValue)[0];
    const val = error.keyValue[field];
    return res.status(400).json({ message: `A record with ${field} '${val}' already exists.` });
  }
  res.status(400).json({ message: error.message });
};

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id) && String(id).length === 24;
};

export const resolveDepartmentId = async (deptParam) => {
  if (!deptParam || deptParam === 'all') return null;
  const str = String(deptParam).trim();
  if (isValidObjectId(str)) return str;
  const dept = await Department.findOne({ code: str.toUpperCase(), isActive: true });
  if (dept) return dept._id;
  return null;
};

export const resolveSemesterId = async (semesterParam, deptId = null) => {
  if (!semesterParam || semesterParam === 'all') return null;
  const str = String(semesterParam).trim();
  if (isValidObjectId(str)) return str;
  const num = parseInt(str.replace(/\D/g, ''), 10);
  if (!isNaN(num)) {
    const filter = { number: num, isActive: true };
    if (deptId && isValidObjectId(deptId)) {
      filter.department = deptId;
    }
    const sem = await Semester.findOne(filter);
    if (sem) return sem._id;
  }
  return null;
};

export const resolveSectionId = async (sectionParam, deptId = null, semId = null) => {
  if (!sectionParam || sectionParam === 'all') return null;
  const str = String(sectionParam).trim();
  if (isValidObjectId(str)) return str;
  const filter = { name: new RegExp(`^${str}$`, 'i'), isActive: true };
  if (deptId && isValidObjectId(deptId)) filter.department = deptId;
  if (semId && isValidObjectId(semId)) filter.semester = semId;
  const sec = await Section.findOne(filter);
  if (sec) return sec._id;
  return null;
};

export const ensureSemestersForDept = async (deptId) => {
  for (let num = 1; num <= 8; num++) {
    const sem = await Semester.findOneAndUpdate(
      { department: deptId, number: num },
      { department: deptId, number: num },
      { upsert: true, new: true }
    );
    await Section.findOneAndUpdate(
      { department: deptId, semester: sem._id, name: 'A' },
      { department: deptId, semester: sem._id, name: 'A' },
      { upsert: true, new: true }
    );
    await Section.findOneAndUpdate(
      { department: deptId, semester: sem._id, name: 'B' },
      { department: deptId, semester: sem._id, name: 'B' },
      { upsert: true, new: true }
    );
  }
};

export const createDepartment = async (req, res) => {
  try {
    const dept = await Department.create(req.body);
    await ensureSemestersForDept(dept._id);
    await logAction('DEPARTMENT_CREATED', req.user, { departmentId: dept._id }, req.ip);
    res.status(201).json(dept);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getDepartments = async (req, res) => {
  try {
    const departments = await Department.find({ isActive: true }).sort('name');
    res.json(departments);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const updateDepartment = async (req, res) => {
  try {
    const dept = await Department.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!dept) return res.status(404).json({ message: 'Department not found' });
    res.json(dept);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteDepartment = async (req, res) => {
  try {
    await cleanupDepartmentReferences(req.params.id);
    const dept = await Department.findByIdAndDelete(req.params.id);
    if (!dept) return res.status(404).json({ message: 'Department not found' });
    emitDataRefresh(req, 'department', 'delete', req.params.id);
    res.json({ message: 'Department deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createSemester = async (req, res) => {
  try {
    const semester = await Semester.create(req.body);
    emitDataRefresh(req, 'semester', 'create', semester._id);
    res.status(201).json(semester);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getSemesters = async (req, res) => {
  try {
    const { department } = req.query;
    const deptId = await resolveDepartmentId(department);
    const filter = deptId ? { department: deptId } : {};
    let semesters = await Semester.find({ ...filter, isActive: true })
      .populate('department')
      .sort('number');

    if (semesters.length === 0 && deptId) {
      await ensureSemestersForDept(deptId);
      semesters = await Semester.find({ department: deptId, isActive: true })
        .populate('department')
        .sort('number');
    }
    res.json(semesters);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const exportStudentDetailsPDF = async (req, res) => {
  try {
    const student = await User.findById(req.params.id).populate('department semester section');
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Student_${student.usn || 'Details'}.pdf`);
    doc.pipe(res);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 90).fill('#1e293b');
    doc.fontSize(20).fillColor('#ffffff').font('Helvetica-Bold').text('SMART ATTENDANCE SYSTEM', 40, 25);
    doc.fontSize(11).fillColor('#94a3b8').font('Helvetica').text('Official Student Profile Details & Record', 40, 52);

    doc.moveDown(4);

    // Student Title Card
    doc.fontSize(16).fillColor('#0f172a').font('Helvetica-Bold').text(student.name, 40, 115);
    doc.fontSize(10).fillColor('#64748b').font('Helvetica').text(student.email, 40, 135);

    doc.moveTo(40, 155).lineTo(550, 155).strokeColor('#cbd5e1').stroke();

    let y = 175;
    const fields = [
      ['USN / Student ID:', student.usn || 'N/A'],
      ['Full Name:', student.name],
      ['Email Address:', student.email],
      ['Mobile Number:', student.mobile || 'N/A'],
      ['Department:', student.department?.name ? `${student.department.name} (${student.department.code || ''})` : 'N/A'],
      ['Semester:', student.semester?.number ? `Semester ${student.semester.number}` : 'N/A'],
      ['Section:', student.section?.name ? `Section ${student.section.name}` : 'N/A'],
      ['Face Registration:', student.faceRegistered ? '✓ REGISTERED (AI Facial Embeddings Active)' : '✗ NOT REGISTERED'],
      ['Account Status:', student.isActive ? 'Active' : 'Inactive'],
      ['Profile Created:', new Date(student.createdAt).toLocaleString()],
    ];

    fields.forEach(([label, value]) => {
      doc.fontSize(10).fillColor('#475569').font('Helvetica-Bold').text(label, 40, y, { width: 170 });
      doc.fontSize(10).fillColor('#0f172a').font('Helvetica').text(value, 210, y);
      y += 24;
    });

    doc.moveTo(40, y + 10).lineTo(550, y + 10).strokeColor('#cbd5e1').stroke();

    doc.fontSize(8).fillColor('#94a3b8').text(`Generated On: ${new Date().toLocaleString()} | KLE Smart Attendance System Admin Record`, 40, doc.page.height - 40);

    doc.end();
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createSection = async (req, res) => {
  try {
    const section = await Section.create(req.body);
    emitDataRefresh(req, 'section', 'create', section._id);
    res.status(201).json(section);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getSections = async (req, res) => {
  try {
    const filter = {};
    const deptId = await resolveDepartmentId(req.query.department);
    if (deptId) filter.department = deptId;

    const semId = await resolveSemesterId(req.query.semester, deptId);
    if (semId) filter.semester = semId;

    const sections = await Section.find({ ...filter, isActive: true })
      .populate('department semester')
      .sort('name');
    res.json(sections);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createClassroom = async (req, res) => {
  try {
    const classroom = await Classroom.create(req.body);
    emitDataRefresh(req, 'classroom', 'create', classroom._id);
    res.status(201).json(classroom);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getClassrooms = async (req, res) => {
  const classrooms = await Classroom.find({ isActive: true }).sort('roomNumber');
  res.json(classrooms);
};

export const updateClassroom = async (req, res) => {
  try {
    const classroom = await Classroom.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    emitDataRefresh(req, 'classroom', 'update', classroom._id);
    res.json(classroom);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteClassroom = async (req, res) => {
  try {
    await cleanupClassroomReferences(req.params.id);
    const classroom = await Classroom.findByIdAndDelete(req.params.id);
    if (!classroom) return res.status(404).json({ message: 'Classroom not found' });
    emitDataRefresh(req, 'classroom', 'delete', req.params.id);
    res.json({ message: 'Classroom deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createTeacher = async (req, res) => {
  try {
    const { name, email, password, mobile, employeeId, assignedSubjects } = req.body;
    const hashedPassword = await bcrypt.hash(password, 12);
    const teacher = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
      mobile,
      employeeId,
      role: 'teacher',
      assignedSubjects: assignedSubjects || [],
      isEmailVerified: true,
    });
    const result = await User.findById(teacher._id).select('-password -faceEmbeddings');
    emitDataRefresh(req, 'teacher', 'create', teacher._id);
    res.status(201).json(result);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getTeachers = async (req, res) => {
  const teachers = await User.find({ role: 'teacher', isActive: true })
    .select('-password -faceEmbeddings')
    .populate('assignedSubjects');
  res.json(teachers);
};

export const updateTeacher = async (req, res) => {
  try {
    const { name, email, password, mobile, employeeId, assignedSubjects } = req.body;
    const updateData = { name, email: email ? email.toLowerCase() : undefined, mobile, employeeId, assignedSubjects };
    if (password && password.trim()) {
      updateData.password = await bcrypt.hash(password, 12);
    }
    Object.keys(updateData).forEach((key) => updateData[key] === undefined && delete updateData[key]);

    const teacher = await User.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true }).select('-password -faceEmbeddings');
    if (!teacher) return res.status(404).json({ message: 'Teacher not found' });
    emitDataRefresh(req, 'teacher', 'update', teacher._id);
    res.json(teacher);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteTeacher = async (req, res) => {
  try {
    await cleanupTeacherReferences(req.params.id);
    const teacher = await User.findByIdAndDelete(req.params.id);
    if (!teacher) return res.status(404).json({ message: 'Teacher not found' });
    emitDataRefresh(req, 'teacher', 'delete', req.params.id);
    res.json({ message: 'Teacher deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getStudents = async (req, res) => {
  try {
    const filter = { role: 'student', isActive: { $ne: false } };
    const deptId = await resolveDepartmentId(req.query.department);
    if (deptId) filter.department = deptId;

    const semId = await resolveSemesterId(req.query.semester, deptId);
    if (semId) filter.semester = semId;

    const secId = await resolveSectionId(req.query.section);
    if (secId) filter.section = secId;

    const students = await User.find(filter)
      .select('-password -faceEmbeddings')
      .populate('department semester section');
    res.json(students);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteStudent = async (req, res) => {
  try {
    await cleanupStudentReferences(req.params.id);
    const student = await User.findOneAndDelete({ _id: req.params.id, role: 'student' });
    if (!student) return res.status(404).json({ message: 'Student not found' });
    emitDataRefresh(req, 'student', 'delete', req.params.id);
    res.json({ message: 'Student deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createSubject = async (req, res) => {
  try {
    const subject = await Subject.create(req.body);
    if (req.body.teacher) {
      await User.findByIdAndUpdate(req.body.teacher, { $addToSet: { assignedSubjects: subject._id } });
    }
    const populated = await Subject.findById(subject._id).populate('department semester teacher');
    emitDataRefresh(req, 'subject', 'create', subject._id);
    res.status(201).json(populated);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getSubjects = async (req, res) => {
  try {
    const filter = { isActive: true };
    const deptId = await resolveDepartmentId(req.query.department);
    if (deptId) filter.department = deptId;

    const semId = await resolveSemesterId(req.query.semester, deptId);
    if (semId) filter.semester = semId;

    // Teacher Scoping: If request comes from teacher, return only subjects assigned to this teacher
    if (req.user && req.user.role === 'teacher') {
      filter.$or = [
        { teacher: req.user._id },
        { _id: { $in: req.user.assignedSubjects || [] } },
      ];
    } else if (req.query.teacher && isValidObjectId(req.query.teacher)) {
      filter.teacher = req.query.teacher;
    }

    const subjects = await Subject.find(filter)
      .populate('department semester teacher');

    res.json(subjects.filter((s) => s != null));
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const updateSubject = async (req, res) => {
  try {
    const oldSubject = await Subject.findById(req.params.id);
    if (!oldSubject) return res.status(404).json({ message: 'Subject not found' });
    
    const updateData = { ...req.body };
    if (updateData.teacher === '' || updateData.teacher === 'null' || updateData.teacher === 'unallocated') {
      updateData.teacher = null;
    }
    
    const subject = await Subject.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true }).populate('department semester teacher');
    
    // Update teacher's assignedSubjects if teacher changed or removed
    const oldTeacherId = oldSubject.teacher ? oldSubject.teacher.toString() : null;
    const newTeacherId = subject.teacher ? subject.teacher._id.toString() : null;
    
    if (oldTeacherId !== newTeacherId) {
      if (oldTeacherId) {
        await User.findByIdAndUpdate(oldTeacherId, { $pull: { assignedSubjects: subject._id } });
      }
      if (newTeacherId) {
        await User.findByIdAndUpdate(newTeacherId, { $addToSet: { assignedSubjects: subject._id } });
      }
    }
    
    emitDataRefresh(req, 'subject', 'update', subject._id);
    res.json(subject);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteSubject = async (req, res) => {
  try {
    await cleanupSubjectReferences(req.params.id);
    const subject = await Subject.findByIdAndDelete(req.params.id);
    if (!subject) return res.status(404).json({ message: 'Subject not found' });
    emitDataRefresh(req, 'subject', 'delete', req.params.id);
    res.json({ message: 'Subject deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const createTimetable = async (req, res) => {
  try {
    let { subject, teacher, department, semester, sections, classroom, dayOfWeek, startTime, endTime, isLab } = req.body;

    const deptId = await resolveDepartmentId(department);
    const targetDept = deptId || department;

    const semId = await resolveSemesterId(semester, targetDept);
    const targetSem = semId || semester;

    if (!sections || !Array.isArray(sections) || sections.length === 0) {
      const foundSections = await Section.find({ department: targetDept, semester: targetSem, isActive: true });
      if (foundSections.length > 0) {
        sections = foundSections.map((s) => s._id);
      } else {
        const defSection = await Section.findOneAndUpdate(
          { department: targetDept, semester: targetSem, name: 'A' },
          { department: targetDept, semester: targetSem, name: 'A' },
          { upsert: true, new: true }
        );
        sections = [defSection._id];
      }
    }

    // Validate overlapping slots
    const validation = await validateTimetableSlot({
      subject,
      teacher,
      department: targetDept,
      semester: targetSem,
      sections,
      classroom,
      dayOfWeek,
      startTime,
      endTime,
    });

    if (!validation.valid) {
      return res.status(400).json({ message: validation.message });
    }

    const entry = await Timetable.create({
      subject,
      teacher,
      department: targetDept,
      semester: targetSem,
      sections,
      classroom,
      dayOfWeek: Number(dayOfWeek || 1),
      startTime,
      endTime,
      isLab: Boolean(isLab),
    });

    const populated = await Timetable.findById(entry._id)
      .populate('subject teacher department semester sections classroom');
    emitDataRefresh(req, 'timetable', 'create', entry._id);
    res.status(201).json(populated);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getTimetable = async (req, res) => {
  try {
    const filter = {};
    if (req.query.myClassesOnly === 'true' && req.user) {
      filter.teacher = req.user._id;
    } else if (req.query.teacher && isValidObjectId(req.query.teacher)) {
      filter.teacher = req.query.teacher;
    }

    const deptId = await resolveDepartmentId(req.query.department || (req.user?.role === 'student' && !req.query.department ? req.user.department : null));
    if (deptId) filter.department = deptId;

    const semId = await resolveSemesterId(req.query.semester || (req.user?.role === 'student' && !req.query.semester ? req.user.semester : null), deptId);
    if (semId) filter.semester = semId;

    if (req.query.section && req.query.section !== 'all') {
      const secId = await resolveSectionId(req.query.section, deptId, semId);
      if (secId) filter.sections = { $in: [secId] };
    }

    // Teacher Scoping: Teacher can ONLY see timetable for their assigned semesters and departments
    if (req.user && req.user.role === 'teacher') {
      const userDoc = await User.findById(req.user._id).populate({
        path: 'assignedSubjects',
        select: 'department semester',
      });
      const assignedSemIds = new Set();
      const assignedDeptIds = new Set();

      (userDoc?.assignedSubjects || []).forEach((sub) => {
        if (sub.semester) assignedSemIds.add(sub.semester.toString());
        if (sub.department) assignedDeptIds.add(sub.department.toString());
      });

      const teacherEntries = await Timetable.find({ teacher: req.user._id }).select('department semester');
      teacherEntries.forEach((te) => {
        if (te.semester) assignedSemIds.add(te.semester.toString());
        if (te.department) assignedDeptIds.add(te.department.toString());
      });

      const semIdList = Array.from(assignedSemIds);
      const deptIdList = Array.from(assignedDeptIds);

      if (semIdList.length > 0) {
        if (filter.semester) {
          if (!semIdList.includes(filter.semester.toString())) {
            return res.json([]);
          }
        } else {
          filter.semester = { $in: semIdList };
        }
      } else {
        filter.teacher = req.user._id;
      }

      if (deptIdList.length > 0) {
        if (filter.department) {
          if (!deptIdList.includes(filter.department.toString())) {
            return res.json([]);
          }
        } else {
          filter.department = { $in: deptIdList };
        }
      }
    }

    const entries = await Timetable.find(filter)
      .populate('subject teacher department semester sections classroom');
    
    // Filter out entries where subject has been deleted (no longer in DB)
    const validEntries = entries.filter((e) => e.subject != null);

    const parseTimeToMinutes = (tStr) => {
      if (!tStr) return 0;
      const s = String(tStr).trim().toUpperCase();
      const isPM = s.includes('PM');
      const isAM = s.includes('AM');
      const match = s.match(/(\d{1,2}):(\d{2})/);
      if (!match) return 0;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      if (isPM && h < 12) h += 12;
      if (isAM && h === 12) h = 0;
      if (!isPM && !isAM && h >= 1 && h <= 6) h += 12;
      return h * 60 + m;
    };

    validEntries.sort((a, b) => {
      if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) {
        return Number(a.dayOfWeek) - Number(b.dayOfWeek);
      }
      return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
    });

    res.json(validEntries);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const updateTimetable = async (req, res) => {
  try {
    const { subject, teacher, department, semester, sections, classroom, dayOfWeek, startTime, endTime, isLab } = req.body;

    const deptId = await resolveDepartmentId(department);
    const targetDept = deptId || department;

    const semId = await resolveSemesterId(semester, targetDept);
    const targetSem = semId || semester;

    const validation = await validateTimetableSlot({
      _id: req.params.id,
      subject,
      teacher,
      department: targetDept,
      semester: targetSem,
      sections,
      classroom,
      dayOfWeek,
      startTime,
      endTime,
    });

    if (!validation.valid) {
      return res.status(400).json({ message: validation.message });
    }

    const entry = await Timetable.findByIdAndUpdate(
      req.params.id,
      {
        subject,
        teacher,
        department: targetDept,
        semester: targetSem,
        sections,
        classroom,
        dayOfWeek: Number(dayOfWeek || 1),
        startTime,
        endTime,
        isLab: Boolean(isLab),
      },
      { new: true, runValidators: true }
    ).populate('subject teacher department semester sections classroom');

    if (!entry) return res.status(404).json({ message: 'Timetable entry not found' });
    emitDataRefresh(req, 'timetable', 'update', entry._id);
    res.json(entry);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteTimetable = async (req, res) => {
  try {
    const entry = await Timetable.findByIdAndDelete(req.params.id);
    if (!entry) return res.status(404).json({ message: 'Timetable entry not found' });
    emitDataRefresh(req, 'timetable', 'delete', req.params.id);
    res.json({ message: 'Timetable entry deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getEvents = async (req, res) => {
  try {
    const events = await Event.find({ isActive: true }).sort('date').populate('department');
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createEvent = async (req, res) => {
  try {
    const event = await Event.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json(event);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found' });
    res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const getDashboardStats = async (req, res) => {
  const [departments, teachers, students, classrooms, sessions, events] = await Promise.all([
    Department.countDocuments({ isActive: { $ne: false } }),
    User.countDocuments({ role: 'teacher', isActive: { $ne: false } }),
    User.countDocuments({ role: 'student', isActive: { $ne: false } }),
    Classroom.countDocuments({ isActive: { $ne: false } }),
    AttendanceSession.countDocuments({ status: 'submitted' }),
    Event.countDocuments({ isActive: { $ne: false } }),
  ]);

  res.json({ departments, teachers, students, classrooms, attendanceSessions: sessions, events });
};

// --- STUDENT CREDENTIAL GENERATION ---
const generateRandomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789#@!';
  let pass = '';
  for (let i = 0; i < 8; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
};

export const createStudent = async (req, res) => {
  try {
    const { name, usn, email, mobile, department, semester, section, batch } = req.body;

    const deptObj = await Department.findById(department);
    const deptPrefix = deptObj ? (deptObj.code || deptObj.name.substring(0, 3)).toUpperCase() : 'STU';
    const year = new Date().getFullYear();

    // Auto-generate USN if not provided
    let finalUsn = usn ? usn.trim().toUpperCase() : '';
    if (!finalUsn) {
      const count = await User.countDocuments({ role: 'student' });
      finalUsn = `${deptPrefix}${year}${String(count + 1).padStart(3, '0')}`;
    }

    // Auto-generate Email if not provided
    const finalEmail = email ? email.trim().toLowerCase() : `${finalUsn.toLowerCase()}@college.edu`;

    // Auto-generate secure password
    const rawPassword = req.body.password || generateRandomPassword();
    const hashedPassword = await bcrypt.hash(rawPassword, 12);

    const student = await User.create({
      name,
      usn: finalUsn,
      email: finalEmail,
      mobile: mobile || '',
      password: hashedPassword,
      initialPassword: rawPassword,
      role: 'student',
      department,
      semester,
      section,
      batch: batch || `${year}-${year + 4}`,
      isEmailVerified: true,
    });

    const populated = await User.findById(student._id)
      .select('-password -faceEmbeddings')
      .populate('department semester section');

    res.status(201).json({
      student: populated,
      credentials: { usn: finalUsn, email: finalEmail, password: rawPassword },
    });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const updateStudent = async (req, res) => {
  try {
    const { name, email, usn, department, semester, section, password } = req.body;
    const updateData = { name, email, usn, department, semester, section };
    if (password) updateData.password = password;

    const student = await User.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true })
      .select('-password -faceEmbeddings')
      .populate('department semester section');

    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const batchGenerateStudents = async (req, res) => {
  try {
    const { department, semester, section, count, studentNames } = req.body;
    const deptObj = await Department.findById(department);
    const deptPrefix = deptObj ? (deptObj.code || deptObj.name.substring(0, 3)).toUpperCase() : 'STU';
    const year = new Date().getFullYear();
    const existingCount = await User.countDocuments({ role: 'student' });

    const totalToCreate = studentNames && Array.isArray(studentNames) && studentNames.length > 0
      ? studentNames.length
      : Number(count || 5);

    const createdList = [];
    for (let i = 0; i < totalToCreate; i++) {
      const sName = (studentNames && studentNames[i]) ? studentNames[i] : `Student ${existingCount + i + 1}`;
      const sUsn = `${deptPrefix}${year}${String(existingCount + i + 1).padStart(3, '0')}`;
      const sEmail = `${sUsn.toLowerCase()}@college.edu`;
      const rawPassword = generateRandomPassword();
      const hashedPassword = await bcrypt.hash(rawPassword, 12);

      const st = await User.create({
        name: sName,
        usn: sUsn,
        email: sEmail,
        password: hashedPassword,
        initialPassword: rawPassword,
        role: 'student',
        department,
        semester,
        section,
        isEmailVerified: true,
      });

      createdList.push({
        id: st._id,
        name: st.name,
        usn: sUsn,
        email: sEmail,
        password: rawPassword,
      });
    }

    res.status(201).json({
      message: `Successfully generated ${createdList.length} student accounts with credentials`,
      students: createdList,
    });
  } catch (error) {
    handleAdminError(res, error);
  }
};

export const exportStudentCredentialsExcel = async (req, res) => {
  try {
    const { department, semester, section } = req.query;
    const filter = { role: 'student', isActive: true };
    
    const deptId = await resolveDepartmentId(department);
    if (deptId) filter.department = deptId;
    
    const semId = await resolveSemesterId(semester, deptId);
    if (semId) filter.semester = semId;
    
    const secId = await resolveSectionId(section);
    if (secId) filter.section = secId;

    const students = await User.find(filter)
      .populate('department semester section')
      .sort('usn');

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Student Credentials');

    // Title Row
    sheet.mergeCells('A1:H1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'STUDENT ACCESS CREDENTIALS DIRECTORY';
    titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E293B' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 30;

    // Headers
    sheet.getRow(3).values = ['Sl No', 'User ID (USN)', 'Student Name', 'Email Address', 'Initial Password', 'Department', 'Semester & Sec', 'Face Registered'];
    const headerRow = sheet.getRow(3);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F766E' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    students.forEach((s, idx) => {
      const row = sheet.addRow([
        idx + 1,
        s.usn || 'N/A',
        s.name,
        s.email,
        s.initialPassword || 'Password Set',
        s.department?.name || 'N/A',
        `${s.semester?.number || 'Sem'}-${s.section?.name || 'A'}`,
        s.faceRegistered ? 'YES' : 'NO',
      ]);
      row.height = 20;
    });

    sheet.columns.forEach((col) => { col.width = 22; });
    sheet.getColumn(1).width = 8;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=Student_Credentials.xlsx');

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- LEAVE MANAGEMENT ---
export const getLeaveRequests = async (req, res) => {
  try {
    const leaves = await Leave.find()
      .populate({ path: 'student', populate: { path: 'department semester section' } })
      .sort('-createdAt');
    res.json(leaves);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateLeaveStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminComment } = req.body;
    const leave = await Leave.findByIdAndUpdate(
      id,
      { status, adminComment, reviewedBy: req.user._id },
      { new: true }
    ).populate('student');

    if (!leave) return res.status(404).json({ message: 'Leave application not found' });
    res.json(leave);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const registerStudentFaceByAdmin = async (req, res) => {
  try {
    const studentId = req.params.id;
    if (!req.files?.length) {
      return res.status(400).json({ message: 'Please upload face images' });
    }

    const imageBuffers = req.files.map((f) => f.buffer);
    const result = await registerFaceEmbeddings(imageBuffers, studentId);

    if (!result?.embeddings?.length) {
      return res.status(400).json({ message: 'Failed to extract face embeddings. Please ensure clear lighting and single face.' });
    }

    // Secondary Duplicate Verification in Database
    const otherStudents = await User.find({
      _id: { $ne: studentId },
      faceRegistered: true,
      faceEmbeddings: { $exists: true, $not: { $size: 0 } },
    }).select('name usn faceEmbeddings');

    for (const other of otherStudents) {
      for (const existingEmb of other.faceEmbeddings || []) {
        for (const newEmb of result.embeddings) {
          let dot = 0;
          let normA = 0;
          let normB = 0;
          for (let i = 0; i < newEmb.length; i++) {
            dot += newEmb[i] * existingEmb[i];
            normA += newEmb[i] * newEmb[i];
            normB += existingEmb[i] * existingEmb[i];
          }
          const similarity = (normA > 0 && normB > 0) ? (dot / (Math.sqrt(normA) * Math.sqrt(normB))) : 0;
          if (similarity >= 0.45) {
            const conf = Math.round(similarity * 100);
            return res.status(409).json({
              message: `Duplicate face detected: This photo matches already-registered student "${other.name}" (USN: ${other.usn || 'N/A'}) with ${conf}% similarity. Registration rejected.`
            });
          }
        }
      }
    }

    const profilePhotoBase64 = `data:image/jpeg;base64,${req.files[0].buffer.toString('base64')}`;

    const student = await User.findByIdAndUpdate(
      studentId,
      {
        faceEmbeddings: result.embeddings,
        faceRegistered: true,
        profilePhoto: profilePhotoBase64,
        lastFaceScan: new Date(),
      },
      { new: true }
    ).select('-password -faceEmbeddings').populate('department semester section');

    await refreshAICache();

    res.json({ message: 'Face registered successfully for student', student });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

export const exportAllStudentsExcel = async (req, res) => {
  try {
    const students = await User.find({ role: 'student' }).populate('department semester section').sort('usn');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Enrolled Students');
    sheet.getRow(1).values = ['USN', 'Name', 'Email', 'Department', 'Semester', 'Section', 'Face Status'];
    sheet.getRow(1).font = { bold: true };
    students.forEach(s => {
      sheet.addRow([
        s.usn || 'N/A',
        s.name,
        s.email,
        s.department?.name || 'N/A',
        s.semester?.number || 'N/A',
        s.section?.name || 'N/A',
        s.faceRegistered ? 'Registered' : 'Pending'
      ]);
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="All_Students.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const exportAllStudentsPDF = async (req, res) => {
  try {
    const students = await User.find({ role: 'student' }).populate('department semester section').sort('usn');
    const doc = new PDFDocument({ margin: 30, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="All_Students.pdf"');
    doc.pipe(res);
    doc.fontSize(16).text('Enrolled Students Roster', { align: 'center' });
    doc.moveDown();
    students.forEach((s, i) => {
      doc.fontSize(10).text(`${i + 1}. USN: ${s.usn || 'N/A'} | Name: ${s.name} | Dept: ${s.department?.name || 'N/A'} | Sem: ${s.semester?.number || 'N/A'} | Sec: ${s.section?.name || 'N/A'}`);
    });
    doc.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
