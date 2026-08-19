import AttendanceSession from '../models/AttendanceSession.js';
import User from '../models/User.js';
import Department from '../models/Department.js';
import Subject from '../models/Subject.js';

// ─── Helper: date range builders ─────────────────────────────────────────────
const todayRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { start, end };
};

const weekRange = () => {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

const monthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
};

// Helper to build base filter for attendance sessions based on date range and user role
const buildBaseFilter = (req, extraFilter = {}) => {
  const filter = { status: 'submitted', ...extraFilter };
  if (req.user && req.user.role === 'teacher') {
    filter.teacher = req.user._id;
  }
  return filter;
};

// Filter out sessions with deleted subjects, classrooms, or departments
const filterActiveSessions = (sessions) => {
  return sessions.filter(s => s.subject != null);
};

// ─── Daily Analytics ─────────────────────────────────────────────────────────
export const getDailyAnalytics = async (req, res) => {
  try {
    const { start, end } = todayRange();
    const filter = buildBaseFilter(req, {
      $or: [{ date: { $gte: start, $lte: end } }, { createdAt: { $gte: start, $lte: end } }],
    });
    const rawSessions = await AttendanceSession.find(filter).populate('subject department semester');
    const sessions = filterActiveSessions(rawSessions);

    const stats = buildSessionStats(sessions);
    res.json({ period: 'daily', date: start.toISOString().split('T')[0], ...stats });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Weekly Analytics ─────────────────────────────────────────────────────────
export const getWeeklyAnalytics = async (req, res) => {
  try {
    const { start, end } = weekRange();
    const filter = buildBaseFilter(req, {
      $or: [{ date: { $gte: start, $lte: end } }, { createdAt: { $gte: start, $lte: end } }],
    });
    const rawSessions = await AttendanceSession.find(filter).populate('subject department semester');
    const sessions = filterActiveSessions(rawSessions);

    // Group by day
    const byDay = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      byDay[key] = { date: key, present: 0, absent: 0, total: 0 };
    }

    sessions.forEach(sess => {
      const key = new Date(sess.date || sess.createdAt).toISOString().split('T')[0];
      if (!byDay[key]) return;
      sess.records.forEach(r => {
        byDay[key].total++;
        if (r.status === 'present') byDay[key].present++;
        else byDay[key].absent++;
      });
    });

    res.json({ period: 'weekly', data: Object.values(byDay), ...buildSessionStats(sessions) });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Monthly Analytics ────────────────────────────────────────────────────────
export const getMonthlyAnalytics = async (req, res) => {
  try {
    const { start, end } = monthRange();
    const filter = buildBaseFilter(req, {
      $or: [{ date: { $gte: start, $lte: end } }, { createdAt: { $gte: start, $lte: end } }],
    });
    const rawSessions = await AttendanceSession.find(filter).populate('subject department semester');
    const sessions = filterActiveSessions(rawSessions);

    // Group by week within month
    const byWeek = {};
    sessions.forEach(sess => {
      const d = new Date(sess.date || sess.createdAt);
      const week = `Week ${Math.ceil(d.getDate() / 7)}`;
      if (!byWeek[week]) byWeek[week] = { week, present: 0, absent: 0, total: 0 };
      sess.records.forEach(r => {
        byWeek[week].total++;
        if (r.status === 'present') byWeek[week].present++;
        else byWeek[week].absent++;
      });
    });

    res.json({ period: 'monthly', data: Object.values(byWeek), ...buildSessionStats(sessions) });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Subject Analytics ────────────────────────────────────────────────────────
export const getSubjectAnalytics = async (req, res) => {
  try {
    const filter = buildBaseFilter(req);
    const rawSessions = await AttendanceSession.find(filter).populate('subject');
    const sessions = filterActiveSessions(rawSessions);

    const bySubject = {};

    sessions.forEach(sess => {
      const subjName = sess.subject?.name || 'Unknown';
      if (!bySubject[subjName]) bySubject[subjName] = { subject: subjName, present: 0, absent: 0, total: 0, sessions: 0 };
      bySubject[subjName].sessions++;
      sess.records.forEach(r => {
        bySubject[subjName].total++;
        if (r.status === 'present') bySubject[subjName].present++;
        else bySubject[subjName].absent++;
      });
    });

    const data = Object.values(bySubject).map(s => ({
      ...s,
      percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
    }));

    res.json({ data });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Department Analytics ─────────────────────────────────────────────────────
export const getDepartmentAnalytics = async (req, res) => {
  try {
    const filter = buildBaseFilter(req);
    const rawSessions = await AttendanceSession.find(filter).populate('department subject');
    const sessions = filterActiveSessions(rawSessions);

    const byDept = {};

    sessions.forEach(sess => {
      const deptName = sess.department?.name || 'Unknown';
      if (!byDept[deptName]) byDept[deptName] = { department: deptName, present: 0, absent: 0, total: 0 };
      sess.records.forEach(r => {
        byDept[deptName].total++;
        if (r.status === 'present') byDept[deptName].present++;
        else byDept[deptName].absent++;
      });
    });

    const data = Object.values(byDept).map(d => ({
      ...d,
      percentage: d.total > 0 ? Math.round((d.present / d.total) * 100) : 0,
    }));

    res.json({ data });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Students Below Threshold ─────────────────────────────────────────────────
export const getStudentsBelowThreshold = async (req, res) => {
  try {
    const threshold = Number(req.query.threshold) || 75;
    const filter = buildBaseFilter(req);
    const rawSessions = await AttendanceSession.find(filter).populate('subject');
    const sessions = filterActiveSessions(rawSessions);

    // Build per-student map
    const studentMap = {};
    sessions.forEach(sess => {
      sess.records.forEach(r => {
        const sid = (r.student?._id || r.student)?.toString();
        if (!sid) return;
        if (!studentMap[sid]) {
          studentMap[sid] = { studentId: sid, name: r.studentName, usn: r.usn, total: 0, present: 0 };
        }
        studentMap[sid].total++;
        if (r.status === 'present') studentMap[sid].present++;
      });
    });

    const belowThreshold = Object.values(studentMap)
      .map(s => ({ ...s, percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0 }))
      .filter(s => s.percentage < threshold)
      .sort((a, b) => a.percentage - b.percentage);

    res.json({ threshold, count: belowThreshold.length, students: belowThreshold });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Recognition Accuracy ─────────────────────────────────────────────────────
export const getRecognitionAccuracy = async (req, res) => {
  try {
    const filter = buildBaseFilter(req);
    const rawSessions = await AttendanceSession.find(filter).populate('subject');
    const sessions = filterActiveSessions(rawSessions);

    let totalConfidence = 0;
    let recognizedCount = 0;
    let totalFaces = 0;
    let totalUnknown = 0;

    sessions.forEach(sess => {
      totalUnknown += sess.unknownFaces || 0;
      sess.records.forEach(r => {
        totalFaces++;
        if (r.status === 'present' && r.confidence > 0) {
          totalConfidence += r.confidence;
          recognizedCount++;
        }
      });
    });

    const avgConfidence = recognizedCount > 0 ? Math.round(totalConfidence / recognizedCount) : 0;
    const accuracy = totalFaces > 0 ? Math.round((recognizedCount / totalFaces) * 100) : 0;

    res.json({
      avgConfidence,
      accuracy,
      totalSessions: sessions.length,
      totalRecognized: recognizedCount,
      totalFaces,
      totalUnknown,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Attendance Heatmap (last 30 days) ───────────────────────────────────────
export const getAttendanceHeatmap = async (req, res) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
    
    const filter = buildBaseFilter(req, {
      $or: [
        { date: { $gte: thirtyDaysAgo } },
        { createdAt: { $gte: thirtyDaysAgo } },
      ],
    });

    const rawSessions = await AttendanceSession.find(filter).populate('subject');
    const sessions = filterActiveSessions(rawSessions);

    const heatmap = {};

    sessions.forEach(sess => {
      const d = new Date(sess.date || sess.createdAt).toISOString().split('T')[0];
      if (!heatmap[d]) heatmap[d] = { date: d, sessions: 0, present: 0, total: 0 };
      heatmap[d].sessions++;
      sess.records.forEach(r => {
        heatmap[d].total++;
        if (r.status === 'present') heatmap[d].present++;
      });
    });

    res.json({ data: heatmap });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Real-Time Dashboard Stats ────────────────────────────────────────────────
export const getLiveDashboardStats = async (req, res) => {
  try {
    const { start, end } = todayRange();
    const filter = buildBaseFilter(req, {
      $or: [{ date: { $gte: start, $lte: end } }, { createdAt: { $gte: start, $lte: end } }],
    });

    const [totalStudents, rawSessions, activeDraft] = await Promise.all([
      User.countDocuments({ role: 'student', isActive: true }),
      AttendanceSession.find(filter).populate('subject'),
      AttendanceSession.countDocuments(buildBaseFilter(req, { status: 'draft' })),
    ]);

    const todaySessions = filterActiveSessions(rawSessions);

    let present = 0, absent = 0, unknown = 0;
    todaySessions.forEach(s => {
      present += s.records.filter(r => r.status === 'present').length;
      absent  += s.records.filter(r => r.status === 'absent').length;
      unknown += s.unknownFaces || 0;
    });

    const total = present + absent;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    res.json({
      totalStudents,
      present,
      absent,
      unknown,
      percentage,
      activeSessions: activeDraft,
      todaySessions: todaySessions.length,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

// ─── Internal helper ──────────────────────────────────────────────────────────
function buildSessionStats(sessions) {
  let present = 0, absent = 0, totalConf = 0, confCount = 0;
  let unknownFaces = 0;

  sessions.forEach(sess => {
    unknownFaces += sess.unknownFaces || 0;
    sess.records.forEach(r => {
      if (r.status === 'present') {
        present++;
        if (r.confidence > 0) { totalConf += r.confidence; confCount++; }
      } else {
        absent++;
      }
    });
  });

  const total = present + absent;
  return {
    present,
    absent,
    total,
    unknownFaces,
    percentage: total > 0 ? Math.round((present / total) * 100) : 0,
    avgConfidence: confCount > 0 ? Math.round(totalConf / confCount) : 0,
    sessions: sessions.length,
  };
}
