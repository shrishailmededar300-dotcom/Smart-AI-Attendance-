import multer from 'multer';
import { analyzeTimetableImage } from '../services/timetableAiService.js';
import Department from '../models/Department.js';
import Semester from '../models/Semester.js';
import Section from '../models/Section.js';
import Subject from '../models/Subject.js';
import Classroom from '../models/Classroom.js';
import Timetable from '../models/Timetable.js';
import User from '../models/User.js';
import { ensureSemestersForDept, resolveDepartmentId, resolveSemesterId } from './adminController.js';

// In-memory multer for image and PDF upload (no disk writes)
const storage = multer.memoryStorage();
export const uploadMiddleware = (req, res, next) => {
  multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max
    fileFilter: (req, file, cb) => {
      if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
        cb(null, true);
      } else {
        cb(new Error('Only image files (JPEG, PNG, WEBP) or PDF documents are allowed.'));
      }
    },
  }).any()(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    if (req.files && req.files.length > 0) {
      req.file = req.files[0];
    }
    next();
  });
};

/**
 * POST /api/admin/timetable/import-image
 * Accepts an uploaded image or PDF, runs Gemini Vision analysis, and returns
 * the parsed timetable rows for the admin to preview and confirm import.
 */
export const analyzeTimetableFromImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file provided. Please upload a timetable photo or PDF.' });
    }

    const rows = await analyzeTimetableImage(req.file.buffer, req.file.mimetype);
    res.json({ message: `Detected ${rows.length} timetable entries from document.`, rows });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to analyze timetable document.' });
  }
};

/**
 * POST /api/admin/timetable/import-confirm
 * Takes the confirmed/edited parsed rows plus department & semester IDs,
 * looks up matching subjects/teachers/classrooms (or creates missing ones) and bulk-creates timetable entries.
 */
export const confirmTimetableImport = async (req, res) => {
  try {
    const {
      departmentId,
      department,
      semesterId,
      semester,
      sectionId,
      section,
      sectionIds: reqSectionIds,
      rows,
    } = req.body;

    const rawDept = departmentId || department;
    const rawSem = semesterId || semester;

    if (!rawDept || !rawSem || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'Department, Semester, and timetable rows are required.' });
    }

    const deptObjId = await resolveDepartmentId(rawDept);
    const targetDept = deptObjId || rawDept;

    const semObjId = await resolveSemesterId(rawSem, targetDept);
    const targetSem = semObjId || rawSem;

    await ensureSemestersForDept(targetDept);

    // Resolve section IDs
    let sectionIds = [];
    if (Array.isArray(reqSectionIds) && reqSectionIds.length > 0) {
      sectionIds = reqSectionIds;
    } else if (sectionId || section) {
      sectionIds = [sectionId || section];
    } else {
      const dbSections = await Section.find({ department: targetDept, semester: targetSem, isActive: true });
      sectionIds = dbSections.map((s) => s._id);
    }

    // Get all teachers, subjects, and classrooms for lookup
    const teachers = await User.find({ role: 'teacher', isActive: true }).select('name email');
    let subjects = await Subject.find({ department: targetDept, semester: targetSem, isActive: true });
    const classrooms = await Classroom.find({ isActive: true });
    const defaultClassroom = classrooms[0] || null;

    const created = [];
    const skipped = [];

    for (const row of rows) {
      const {
        subjectId,
        subjectName,
        subjectCode,
        teacherId,
        teacherName,
        classroomId,
        dayOfWeek,
        startTime,
        endTime,
        isLab,
        roomNumber,
      } = row;

      // 1. Resolve Teacher
      let teacher = null;
      if (teacherId) {
        teacher = teachers.find((t) => t._id.toString() === teacherId.toString());
      }
      if (!teacher && teacherName) {
        const nameSearch = teacherName.toLowerCase().trim().split(' ')[0];
        teacher = teachers.find((t) => t.name.toLowerCase().includes(nameSearch));
      }

      // 2. Resolve Subject
      let subject = null;
      if (subjectId) {
        subject = subjects.find((s) => s._id.toString() === subjectId.toString());
      }
      if (!subject && subjectCode) {
        subject = subjects.find(
          (s) => s.code.toUpperCase() === subjectCode.toUpperCase().trim()
        );
      }
      if (!subject && subjectName) {
        subject = subjects.find((s) =>
          s.name.toLowerCase().includes(subjectName.toLowerCase().trim().slice(0, 6))
        );
      }

      // Auto-create subject if name exists but subject was not in DB
      if (!subject && (subjectName || subjectCode)) {
        const cleanName = (subjectName || subjectCode).trim();
        const cleanCode = (subjectCode || cleanName.slice(0, 6)).toUpperCase().replace(/[^A-Z0-9]/g, '');
        subject = await Subject.create({
          name: cleanName,
          code: cleanCode || 'SUB101',
          department: targetDept,
          semester: targetSem,
          teacher: teacher?._id || teachers[0]?._id,
        });
        subjects.push(subject);
      }

      if (!subject) {
        skipped.push({ row, reason: `Subject "${subjectName || subjectCode || 'Unknown'}" could not be matched or created.` });
        continue;
      }

      if (!teacher && subject.teacher) {
        teacher = teachers.find((t) => t._id.toString() === subject.teacher.toString());
      }

      if (!teacher) {
        teacher = teachers[0] || null;
      }

      if (!teacher) {
        skipped.push({ row, reason: `No teacher available in system for subject "${subject.name}". Please register at least one teacher.` });
        continue;
      }

      // 3. Resolve Classroom
      let classroom = null;
      if (classroomId) {
        classroom = classrooms.find((c) => c._id.toString() === classroomId.toString());
      }
      if (!classroom && roomNumber) {
        classroom = classrooms.find((c) =>
          c.roomNumber.toLowerCase().includes(roomNumber.toLowerCase().trim())
        );
      }
      if (!classroom) {
        classroom = defaultClassroom;
      }

      try {
        const entry = await Timetable.findOneAndUpdate(
          {
            subject: subject._id,
            teacher: teacher._id,
            department: targetDept,
            semester: targetSem,
            dayOfWeek: Number(dayOfWeek),
            startTime,
          },
          {
            subject: subject._id,
            teacher: teacher._id,
            department: targetDept,
            semester: targetSem,
            sections: sectionIds.map(s => s._id || s),
            classroom: classroom?._id,
            dayOfWeek: Number(dayOfWeek),
            startTime,
            endTime,
            isLab: Boolean(isLab),
          },
          { upsert: true, new: true }
        );
        created.push(entry);
      } catch (err) {
        skipped.push({ row, reason: err.message });
      }
    }

    res.json({
      message: `Import complete: ${created.length} timetable entries created/updated in MongoDB database.`,
      created: created.length,
      skipped,
    });
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to import timetable.' });
  }
};
