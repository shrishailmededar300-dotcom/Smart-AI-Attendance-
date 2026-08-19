import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  createDepartment,
  getDepartments,
  updateDepartment,
  deleteDepartment,
  createSemester,
  getSemesters,
  createSection,
  getSections,
  createClassroom,
  getClassrooms,
  updateClassroom,
  deleteClassroom,
  createTeacher,
  getTeachers,
  updateTeacher,
  deleteTeacher,
  getStudents,
  createStudent,
  updateStudent,
  deleteStudent,
  registerStudentFaceByAdmin,
  exportStudentDetailsPDF,
  batchGenerateStudents,
  exportStudentCredentialsExcel,
  exportAllStudentsPDF,
  exportAllStudentsExcel,
  getLeaveRequests,
  updateLeaveStatus,
  createSubject,
  getSubjects,
  updateSubject,
  deleteSubject,
  createTimetable,
  getTimetable,
  updateTimetable,
  deleteTimetable,
  getEvents,
  createEvent,
  deleteEvent,
  getDashboardStats,
} from '../controllers/adminController.js';
import {
  uploadMiddleware,
  analyzeTimetableFromImage,
  confirmTimetableImport,
} from '../controllers/timetableImportController.js';

const router = Router();

// Allow all authenticated users (teachers, students, admins) to view timetables
router.get('/timetable', authenticate, getTimetable);

// All subsequent mutating & administrative routes require admin role
router.use(authenticate, authorize('admin'));

router.post('/departments', createDepartment);
router.get('/departments', getDepartments);
router.put('/departments/:id', updateDepartment);
router.delete('/departments/:id', deleteDepartment);

router.post('/semesters', createSemester);
router.get('/semesters', getSemesters);
router.post('/sections', createSection);
router.get('/sections', getSections);

router.post('/classrooms', createClassroom);
router.get('/classrooms', getClassrooms);
router.put('/classrooms/:id', updateClassroom);
router.delete('/classrooms/:id', deleteClassroom);

router.post('/teachers', createTeacher);
router.get('/teachers', getTeachers);
router.put('/teachers/:id', updateTeacher);
router.delete('/teachers/:id', deleteTeacher);

router.get('/students', getStudents);
router.post('/students/create', createStudent);
router.put('/students/:id', updateStudent);
router.get('/students/:id/export-pdf', exportStudentDetailsPDF);
router.post('/students/:id/face', uploadMiddleware, registerStudentFaceByAdmin);
router.post('/students/batch-generate', batchGenerateStudents);
router.get('/students/export-credentials', exportStudentCredentialsExcel);
router.get('/students/export-all-pdf', exportAllStudentsPDF);
router.get('/students/export-all-excel', exportAllStudentsExcel);
router.delete('/students/:id', deleteStudent);

router.post('/subjects', createSubject);
router.get('/subjects', getSubjects);
router.put('/subjects/:id', updateSubject);
router.delete('/subjects/:id', deleteSubject);

router.post('/timetable', createTimetable);
router.put('/timetable/:id', updateTimetable);
router.delete('/timetable/:id', deleteTimetable);
router.post('/timetable/import-image', uploadMiddleware, analyzeTimetableFromImage);
router.post('/timetable/import-confirm', confirmTimetableImport);

router.get('/leaves', getLeaveRequests);
router.put('/leaves/:id', updateLeaveStatus);

router.get('/events', getEvents);
router.post('/events', createEvent);
router.delete('/events/:id', deleteEvent);

router.get('/dashboard', getDashboardStats);

export default router;
