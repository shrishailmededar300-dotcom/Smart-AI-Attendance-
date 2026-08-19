import { Router } from 'express';
import multer from 'multer';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  registerFace,
  getMyAttendance,
  validateAttendanceSession,
  processAttendance,
  createManualSession,
  updateAttendanceDraft,
  submitAttendance,
  getTeacherTodayClasses,
  getTeacherWeeklyClasses,
  getAttendanceHistory,
} from '../controllers/attendanceController.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

router.post('/face/register', authenticate, authorize('student'), upload.array('images', 30), registerFace);
router.get('/my', authenticate, authorize('student'), getMyAttendance);

router.get('/today-classes', authenticate, authorize('teacher'), getTeacherTodayClasses);
router.get('/weekly-classes', authenticate, authorize('teacher'), getTeacherWeeklyClasses);
router.post('/validate', authenticate, authorize('teacher'), validateAttendanceSession);
router.post('/process', authenticate, authorize('teacher'), upload.single('video'), processAttendance);
router.post('/manual-session', authenticate, authorize('teacher'), createManualSession);
router.put('/draft/:sessionId', authenticate, authorize('teacher'), updateAttendanceDraft);
router.post('/submit/:sessionId', authenticate, authorize('teacher'), submitAttendance);
router.get('/history', authenticate, getAttendanceHistory);

export default router;

