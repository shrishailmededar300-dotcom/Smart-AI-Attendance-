import User from '../models/User.js';
import Timetable from '../models/Timetable.js';
import Classroom from '../models/Classroom.js';
import AttendanceSession from '../models/AttendanceSession.js';
import { isInsideGeofence } from '../utils/geo.js';
import { registerFaceEmbeddings, recognizeFaces, refreshAICache } from '../services/aiService.js';
import { sendAbsentNotification, sendAttendanceNotification } from '../services/emailService.js';
import { logAction } from '../utils/audit.js';

// Helper to emit real-time dashboard update
const emitAttendanceUpdate = (req, payload) => {
  try {
    const io = req.app.get('io');
    if (io) {
      io.emit('attendance:update', payload);
    }
  } catch (_) {}
};

const parseTime = (timeStr) => {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
};

const isWithinClassTime = (startTime, endTime) => {
  if (!startTime || !endTime) return true;
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes >= parseTime(startTime) && currentMinutes <= parseTime(endTime);
};

export const registerFace = async (req, res) => {
  try {
    if (!req.files?.length) {
      return res.status(400).json({ message: 'Please upload face images' });
    }

    if (req.files.length < 2) {
      return res.status(400).json({ message: 'Please upload at least 2 face images from different angles' });
    }

    const imageBuffers = req.files.map((f) => f.buffer);
    const result = await registerFaceEmbeddings(imageBuffers, req.user._id);

    if (!result?.embeddings?.length) {
      return res.status(400).json({ message: 'Failed to extract face embeddings. Please ensure clear lighting and single face.' });
    }

    // Secondary Duplicate Verification in Database
    const otherStudents = await User.find({
      _id: { $ne: req.user._id },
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
              message: `Duplicate face detected: This face is already registered for student "${other.name}" (USN: ${other.usn || 'N/A'}) with ${conf}% similarity. Registration rejected. Each person can only be registered once.`
            });
          }
        }
      }
    }

    // Save the first captured image as a base64 profile photo
    const profilePhotoBase64 = `data:image/jpeg;base64,${req.files[0].buffer.toString('base64')}`;

    await User.findByIdAndUpdate(req.user._id, {
      faceEmbeddings: result.embeddings,
      faceRegistered: true,
      profilePhoto: profilePhotoBase64,
    });

    // Notify AI Service to refresh RAM cache with new embeddings
    await refreshAICache();

    await logAction('FACE_REGISTERED', req.user, { count: result.embeddings.length }, req.ip);
    res.json({ message: 'Face registered successfully', count: result.embeddings.length });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

export const getMyAttendance = async (req, res) => {
  try {
    const { subject, month, year } = req.query;
    const studentId = req.user._id;

    const sessions = await AttendanceSession.find({ status: 'submitted' })
      .populate('subject department semester sections')
      .sort('-date');

    const records = [];
    for (const session of sessions) {
      const record = session.records.find((r) => (r.student?._id || r.student)?.toString() === studentId.toString());
      if (!record) continue;
      if (subject && session.subject._id.toString() !== subject) continue;
      if (month && session.date.getMonth() + 1 !== Number(month)) continue;
      if (year && session.date.getFullYear() !== Number(year)) continue;

      records.push({
        date: session.date,
        subject: session.subject,
        status: record.status,
        confidence: record.confidence,
        markedAt: record.markedAt || session.createdAt || session.date,
        markedTime: record.markedTime || (session.createdAt ? new Date(session.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : session.startTime || ''),
        startTime: session.startTime,
        endTime: session.endTime,
        sessionId: session._id,
      });
    }

    const total = records.length;
    const present = records.filter((r) => r.status === 'present').length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    res.json({ records, stats: { total, present, absent: total - present, percentage } });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const validateAttendanceSession = async (req, res) => {
  try {
    const { subjectId, departmentId, semesterId, sectionIds, latitude, longitude } = req.body;
    const teacherId = req.user._id;

    const validation = await validateInternally(
      teacherId,
      subjectId,
      departmentId,
      semesterId,
      sectionIds,
      latitude,
      longitude
    );

    const students = await User.find({
      role: 'student',
      department: departmentId,
      semester: semesterId,
      section: { $in: sectionIds },
      faceRegistered: true,
      isActive: true,
    }).select('name usn +faceEmbeddings section profilePhoto');

    res.json({
      valid: true,
      timetable: validation.timetable,
      classroom: validation.timetable.classroom,
      studentCount: students.length,
      students: students.map((s) => ({
        id: s._id,
        name: s.name,
        usn: s.usn,
        section: s.section,
        profilePhoto: s.profilePhoto || '',
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const processAttendance = async (req, res) => {
  try {
    const {
      sessionId,
      subjectId,
      departmentId,
      semesterId,
      sectionIds,
      latitude,
      longitude,
    } = JSON.parse(req.body.metadata || '{}');

    if (!req.file) {
      return res.status(400).json({ message: 'Image or video file required' });
    }

    const validation = await validateInternally(
      req.user._id,
      subjectId,
      departmentId,
      semesterId,
      sectionIds,
      latitude,
      longitude
    );

    // Fetch all active students in the selected department, semester & sections
    const students = await User.find({
      role: 'student',
      department: departmentId,
      semester: semesterId,
      section: { $in: sectionIds },
      isActive: true,
    }).select('name usn section +faceEmbeddings faceRegistered profilePhoto');

    const registeredStudents = students.filter((s) => s.faceRegistered && s.faceEmbeddings?.length > 0);

    const studentEmbeddings = registeredStudents.map((s) => ({
      studentId: s._id.toString(),
      name: s.name,
      usn: s.usn,
      section: s.section.toString(),
      embeddings: s.faceEmbeddings,
    }));

    let recognition = { recognized: [], unknownCount: 0, faces: [] };
    if (studentEmbeddings.length > 0) {
      try {
        recognition = await recognizeFaces(req.file.buffer, studentEmbeddings);
      } catch (aiErr) {
        console.error('AI recognition failed:', aiErr.message);
        return res.status(503).json({
          message: `AI Recognition Service error: ${aiErr.message}. Ensure AI Python service on port 8000 is active.`,
        });
      }
    }

    const recognizedMap = new Map();
    (recognition.recognized || []).forEach((r) => {
      recognizedMap.set(r.studentId, r.confidence || 95);
    });

    let session = null;
    if (sessionId) {
      session = await AttendanceSession.findOne({
        _id: sessionId,
        teacher: req.user._id,
        status: 'draft',
      });
    }

    if (session) {
      // Accumulate new recognitions into existing active draft session with live timing
      const now = new Date();
      const liveTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
      session.records.forEach((record) => {
        const sid = record.student.toString();
        if (recognizedMap.has(sid)) {
          record.status = 'present';
          record.confidence = recognizedMap.get(sid);
          if (!record.markedAt || record.status !== 'present') {
            record.markedAt = now;
            record.markedTime = liveTimeStr;
          }
        }
      });
      if (recognition.unknownCount > (session.unknownFaces || 0)) {
        session.unknownFaces = recognition.unknownCount;
      }
      session.markModified('records');
      await session.save();
    } else {
      // Create new draft session with live capture timestamp
      const now = new Date();
      const liveTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
      const liveStartSlot = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

      const records = students.map((student) => {
        const isRecognized = recognizedMap.has(student._id.toString());
        const confidence = isRecognized ? recognizedMap.get(student._id.toString()) : 0;
        return {
          student: student._id,
          studentName: student.name,
          usn: student.usn,
          profilePhoto: student.profilePhoto || '',
          status: isRecognized ? 'present' : 'absent',
          confidence: confidence,
          markedAt: now,
          markedTime: isRecognized ? liveTimeStr : '',
        };
      });

      session = await AttendanceSession.create({
        subject: subjectId,
        teacher: req.user._id,
        department: departmentId,
        semester: semesterId,
        sections: sectionIds,
        classroom: validation.timetable?.classroom?._id || validation.classroom?._id,
        date: now,
        takenAt: now,
        startedAt: now,
        startTime: validation.timetable?.startTime || liveStartSlot,
        endTime: validation.timetable?.endTime || '17:00',
        records,
        unknownFaces: recognition.unknownCount || 0,
        teacherLocation: { latitude: latitude || 12.9716, longitude: longitude || 77.5946 },
        status: 'draft',
      });
    }

    await logAction('ATTENDANCE_PROCESSED', req.user, { sessionId: session._id }, req.ip);

    // Real-time broadcast
    emitAttendanceUpdate(req, {
      event: 'session_updated',
      sessionId: session._id,
      teacher: req.user.name,
      summary: {
        total: session.records.length,
        present: session.records.filter((r) => r.status === 'present').length,
        absent: session.records.filter((r) => r.status === 'absent').length,
        unknownFaces: session.unknownFaces || 0,
      },
    });

    res.json({
      sessionId: session._id,
      summary: {
        total: session.records.length,
        present: session.records.filter((r) => r.status === 'present').length,
        absent: session.records.filter((r) => r.status === 'absent').length,
        unknownFaces: session.unknownFaces || 0,
      },
      records: session.records,
      detectedFaces: recognition.faces || [],
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createManualSession = async (req, res) => {
  try {
    const { subjectId, departmentId, semesterId, sectionIds, defaultStatus = 'present' } = req.body;
    const teacherId = req.user._id;

    if (!subjectId || !departmentId || !semesterId || !sectionIds?.length) {
      return res.status(400).json({ message: 'Subject, Department, Semester, and Sections are required.' });
    }

    const validation = await validateInternally(
      teacherId,
      subjectId,
      departmentId,
      semesterId,
      sectionIds
    );

    const students = await User.find({
      role: 'student',
      department: departmentId,
      semester: semesterId,
      section: { $in: sectionIds },
      isActive: true,
    }).select('name usn section profilePhoto');

    if (!students.length) {
      return res.status(404).json({ message: 'No active enrolled students found for selected criteria.' });
    }

    const now = new Date();
    const liveTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    const liveStartSlot = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

    const records = students.map((student) => ({
      student: student._id,
      studentName: student.name,
      usn: student.usn,
      profilePhoto: student.profilePhoto || '',
      status: defaultStatus === 'absent' ? 'absent' : 'present',
      confidence: 100,
      manuallyEdited: true,
      markedAt: now,
      markedTime: defaultStatus === 'present' ? liveTimeStr : '',
    }));

    const session = await AttendanceSession.create({
      subject: subjectId,
      teacher: teacherId,
      department: departmentId,
      semester: semesterId,
      sections: sectionIds,
      classroom: validation.timetable?.classroom?._id || validation.classroom?._id,
      date: now,
      takenAt: now,
      startedAt: now,
      startTime: validation.timetable?.startTime || liveStartSlot,
      endTime: validation.timetable?.endTime || '17:00',
      records,
      unknownFaces: 0,
      teacherLocation: { latitude: 12.9716, longitude: 77.5946 },
      status: 'draft',
    });

    await logAction('MANUAL_ATTENDANCE_CREATED', req.user, { sessionId: session._id }, req.ip);

    emitAttendanceUpdate(req, {
      event: 'session_created',
      sessionId: session._id,
      teacher: req.user.name,
      summary: {
        total: records.length,
        present: records.filter((r) => r.status === 'present').length,
        absent: records.filter((r) => r.status === 'absent').length,
        unknownFaces: 0,
      },
    });

    res.json({
      sessionId: session._id,
      summary: {
        total: records.length,
        present: records.filter((r) => r.status === 'present').length,
        absent: records.filter((r) => r.status === 'absent').length,
        unknownFaces: 0,
      },
      records,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


export const updateAttendanceDraft = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { records } = req.body;

    const session = await AttendanceSession.findOne({
      _id: sessionId,
      teacher: req.user._id,
      status: 'draft',
    });

    if (!session) {
      return res.status(404).json({ message: 'Attendance draft session not found' });
    }

    const now = new Date();
    const liveTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });

    // Build a lookup map from the incoming records (keyed by student ID string)
    const incomingMap = new Map();
    (records || []).forEach((r) => {
      const sid = r.student?._id?.toString() || r.student?.toString();
      if (sid) incomingMap.set(sid, r);
    });

    // Merge incoming status changes into the existing Mongoose subdocuments
    session.records.forEach((rec) => {
      const sid = rec.student.toString();
      if (incomingMap.has(sid)) {
        const incoming = incomingMap.get(sid);
        if (rec.status !== incoming.status) {
          rec.status = incoming.status;
          rec.manuallyEdited = true;
          rec.markedAt = now;
          rec.markedTime = liveTimeStr;
        }
      }
    });

    // Explicitly tell Mongoose the records array was mutated
    session.markModified('records');
    await session.save();

    res.json(session);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const submitAttendance = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await AttendanceSession.findOne({
      _id: sessionId,
      teacher: req.user._id,
      status: 'draft',
    }).populate([
      { path: 'subject' },
      { path: 'department' },
      { path: 'semester' },
      { path: 'sections' },
      {
        path: 'records.student',
        populate: { path: 'department semester section' },
      },
    ]);

    if (!session) {
      return res.status(404).json({ message: 'Attendance session not found or already submitted' });
    }

    const now = new Date();
    const liveTimeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    const liveEndSlot = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

    session.status = 'submitted';
    session.submittedAt = now;
    if (!session.endTime || session.endTime === '17:00') {
      session.endTime = liveEndSlot;
    }
    session.records.forEach((r) => {
      if (!r.markedAt) {
        r.markedAt = now;
      }
      if (!r.markedTime) {
        r.markedTime = r.status === 'present' ? liveTimeStr : (r.markedTime || 'Absent');
      }
    });
    await session.save();

    const subjectName = session.subject?.name || 'Class Session';
    const departmentName = session.department?.name || session.department?.code || 'Engineering';
    const semesterName = session.semester?.number || session.semester || '';
    const sectionNames = session.sections?.map((s) => s.name || s).join(', ') || '';
    const dateStr = session.date ? new Date(session.date).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');
    const timeRange = session.startTime && session.endTime
      ? `${session.startTime} - ${session.endTime}`
      : 'Regular Class Hours';

    // Send async email notification ONLY to ABSENT students (PRESENT -> NO EMAIL)
    // Run this in the background to avoid blocking the API response
    const sendBackgroundEmails = async () => {
      let emailsSent = false;
      for (const record of session.records) {
        if (record.status === 'absent' && !record.absentNotificationSent) {
          const studentEmail = record.student?.email;
          if (!studentEmail) continue;

          const studentName = record.student?.name || record.studentName || 'Student';
          const studentSec = record.student?.section?.name || sectionNames || 'A';
          const studentDept = record.student?.department?.name || departmentName;
          const studentSem = record.student?.semester?.number || semesterName;

          try {
            await sendAbsentNotification({
              email: studentEmail,
              studentName,
              subjectName,
              departmentName: studentDept,
              semesterName: studentSem,
              sectionName: studentSec,
              date: dateStr,
              timeRange,
            });
            record.absentNotificationSent = true;
            record.absentNotificationSentAt = new Date();
            emailsSent = true;
          } catch (emailErr) {
            console.warn(`[SMTP] Failed to send absent notification to ${studentEmail}: ${emailErr.message}`);
          }
        }
      }
      if (emailsSent) {
        session.markModified('records');
        await session.save();
      }
    };
    sendBackgroundEmails(); // Fire and forget

    await logAction('ATTENDANCE_SUBMITTED', req.user, { sessionId }, req.ip);

    // Real-time broadcast on submit
    emitAttendanceUpdate(req, {
      event: 'session_submitted',
      sessionId,
      teacher: req.user.name,
    });

    res.json({ message: 'Attendance session submitted successfully', session });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getTeacherTodayClasses = async (req, res) => {
  try {
    const today = new Date().getDay();
    const classes = await Timetable.find({
      teacher: req.user._id,
      dayOfWeek: today,
      isActive: true,
    })
      .populate('subject department semester sections classroom')
      .sort('startTime');

    res.json(classes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getTeacherWeeklyClasses = async (req, res) => {
  try {
    const classes = await Timetable.find({
      teacher: req.user._id,
      isActive: true,
    })
      .populate('subject department semester sections classroom')
      .sort('dayOfWeek startTime');

    res.json(classes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getAttendanceHistory = async (req, res) => {
  try {
    const filter = { status: 'submitted' };
    if (req.user.role === 'teacher') {
      filter.teacher = req.user._id;
    }
    const sessions = await AttendanceSession.find(filter)
      .populate('subject teacher department semester sections classroom')
      .sort('-date');

    res.json(sessions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

async function validateInternally(teacherId, subjectId, departmentId, semesterId, sectionIds, latitude, longitude) {
  const today = new Date().getDay();

  let timetable = await Timetable.findOne({
    subject: subjectId,
    department: departmentId,
    semester: semesterId,
    isActive: true,
  }).populate('classroom');

  if (!timetable) {
    let classroom = await Classroom.findOne({ isActive: true });
    if (!classroom) {
      classroom = await Classroom.create({
        name: 'Main Classroom 301',
        roomNumber: '301',
        building: 'Main Block',
        capacity: 60,
        location: { latitude: 12.9716, longitude: 77.5946 },
        geofenceRadius: 100,
      });
    }

    timetable = {
      _id: null,
      startTime: '09:00',
      endTime: '17:00',
      classroom,
    };
  }

  return { valid: true, timetable, classroom: timetable.classroom };
}
