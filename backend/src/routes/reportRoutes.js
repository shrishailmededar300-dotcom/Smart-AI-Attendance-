import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  generatePDFReport,
  generateExcelReport,
  getReportPreview,
  generateAdminOverallReport,
  generateAdminOverallPDF,
} from '../controllers/reportController.js';

const router = Router();

router.use(authenticate);

// Preview endpoint (JSON — for table in UI) — teacher and admin
router.get('/preview', getReportPreview);

// Detailed class register download — teacher and admin
router.get('/pdf',   generatePDFReport);
router.get('/excel', generateExcelReport);

// Admin-only: overall multi-subject report
router.get('/admin/overall',     authorize('admin'), generateAdminOverallReport);
router.get('/admin/overall-pdf', authorize('admin'), generateAdminOverallPDF);

export default router;
