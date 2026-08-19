import Timetable from '../models/Timetable.js';

// Convert "HH:MM" to minutes from midnight
const timeToMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

// Check if two time intervals [s1, e1) and [s2, e2) overlap
const isOverlapping = (start1, end1, start2, end2) => {
  const s1 = timeToMinutes(start1);
  const e1 = timeToMinutes(end1);
  const s2 = timeToMinutes(start2);
  const e2 = timeToMinutes(end2);
  return s1 < e2 && e1 > s2;
};

export const validateTimetableSlot = async ({
  _id,
  subject,
  teacher,
  department,
  semester,
  sections,
  classroom,
  dayOfWeek,
  startTime,
  endTime,
}) => {
  const day = Number(dayOfWeek);

  // Fetch all timetable slots for the same day (don't filter by isActive as field may not be set)
  const query = { dayOfWeek: day };
  if (_id) {
    query._id = { $ne: _id };
  }

  const existingSlots = await Timetable.find(query);

  for (const slot of existingSlots) {
    if (!isOverlapping(startTime, endTime, slot.startTime, slot.endTime)) {
      continue;
    }

    // 1. Classroom Conflict
    if (classroom && slot.classroom && slot.classroom.toString() === classroom.toString()) {
      return {
        valid: false,
        message: `Classroom is already occupied at this time (${slot.startTime} - ${slot.endTime}).`,
      };
    }

    // 2. Teacher Conflict
    if (teacher && slot.teacher && slot.teacher.toString() === teacher.toString()) {
      return {
        valid: false,
        message: `Teacher is already assigned to another class at this time (${slot.startTime} - ${slot.endTime}).`,
      };
    }

    // 3. Section Conflict
    if (sections && Array.isArray(sections) && slot.sections) {
      const existingSectionIds = slot.sections.map((s) => s.toString());
      const hasSectionOverlap = sections.some((s) => existingSectionIds.includes(s.toString()));
      if (hasSectionOverlap) {
        return {
          valid: false,
          message: `Section is already scheduled for another class at this time (${slot.startTime} - ${slot.endTime}).`,
        };
      }
    }
  }

  return { valid: true };
};
