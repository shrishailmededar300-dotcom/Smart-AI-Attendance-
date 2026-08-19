import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getDailyAnalytics,
  getWeeklyAnalytics,
  getMonthlyAnalytics,
  getSubjectAnalytics,
  getDepartmentAnalytics,
  getStudentsBelowThreshold,
  getRecognitionAccuracy,
  getAttendanceHeatmap,
  getLiveDashboardStats,
} from '../controllers/analyticsController.js';

const router = Router();

// All analytics routes require authentication (admin or teacher)
router.use(authenticate);

router.get('/live', getLiveDashboardStats);
router.get('/daily', getDailyAnalytics);
router.get('/weekly', getWeeklyAnalytics);
router.get('/monthly', getMonthlyAnalytics);
router.get('/subject', getSubjectAnalytics);
router.get('/department', getDepartmentAnalytics);
router.get('/below-threshold', getStudentsBelowThreshold);
router.get('/accuracy', getRecognitionAccuracy);
router.get('/heatmap', getAttendanceHeatmap);

export default router;
