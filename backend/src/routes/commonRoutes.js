import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  getDepartments,
  getSemesters,
  getSections,
  getClassrooms,
  getSubjects,
  getTimetable,
} from '../controllers/adminController.js';

const router = Router();

router.get('/departments', getDepartments);
router.get('/semesters', getSemesters);
router.get('/sections', getSections);
router.get('/classrooms', authenticate, getClassrooms);
router.get('/subjects', authenticate, getSubjects);
router.get('/timetable', authenticate, getTimetable);

export default router;
