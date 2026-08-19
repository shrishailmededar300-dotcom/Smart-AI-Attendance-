import Timetable from '../models/Timetable.js';
import Subject from '../models/Subject.js';
import User from '../models/User.js';
import Semester from '../models/Semester.js';
import Section from '../models/Section.js';

export const cleanupSubjectReferences = async (subjectId) => {
  try {
    // 1. Delete timetable slots for this subject (prevents new sessions)
    await Timetable.deleteMany({ subject: subjectId });

    // 2. Remove subject from teachers' assignedSubjects
    await User.updateMany(
      { assignedSubjects: subjectId },
      { $pull: { assignedSubjects: subjectId } }
    );

    // NOTE: DO NOT delete AttendanceSession documents!
    // Historical attendance records must be preserved for past reports.
  } catch (err) {
    console.error(`Error cleaning up subject ${subjectId}:`, err);
  }
};

export const cleanupTeacherReferences = async (teacherId) => {
  try {
    // 1. Delete timetable slots for this teacher
    await Timetable.deleteMany({ teacher: teacherId });

    // 2. Remove teacher reference from active subjects
    await Subject.updateMany({ teacher: teacherId }, { $unset: { teacher: "" } });
  } catch (err) {
    console.error(`Error cleaning up teacher ${teacherId}:`, err);
  }
};

export const cleanupClassroomReferences = async (classroomId) => {
  try {
    // Delete timetable slots using this classroom
    await Timetable.deleteMany({ classroom: classroomId });
  } catch (err) {
    console.error(`Error cleaning up classroom ${classroomId}:`, err);
  }
};

export const cleanupDepartmentReferences = async (departmentId) => {
  try {
    await Timetable.deleteMany({ department: departmentId });
    await Subject.deleteMany({ department: departmentId });
    await Semester.deleteMany({ department: departmentId });
    await Section.deleteMany({ department: departmentId });
    await User.updateMany({ department: departmentId }, { $unset: { department: "" } });
  } catch (err) {
    console.error(`Error cleaning up department ${departmentId}:`, err);
  }
};

export const cleanupStudentReferences = async (studentId) => {
  try {
    // NOTE: Preserve student attendance records for history, but deactivate student status
    await User.findByIdAndUpdate(studentId, { isActive: false });
  } catch (err) {
    console.error(`Error cleaning up student ${studentId}:`, err);
  }
};
