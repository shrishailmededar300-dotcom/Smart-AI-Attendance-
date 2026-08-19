import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  getStudentDashboard,
  getStudentAnalytics,
  getStudentCalendar,
  applyLeave,
  getMyLeaves,
  getStudentNotifications,
  exportStudentReportExcel,
  exportStudentReportPDF,
} from '../controllers/studentController.js';

const router = Router();

router.use(authenticate, authorize('student'));

router.get('/dashboard', getStudentDashboard);
router.get('/analytics', getStudentAnalytics);
router.get('/calendar', getStudentCalendar);
router.post('/leave', applyLeave);
router.get('/leave', getMyLeaves);
router.get('/notifications', getStudentNotifications);
router.get('/reports/excel', exportStudentReportExcel);
router.get('/reports/pdf', exportStudentReportPDF);

export default router;
