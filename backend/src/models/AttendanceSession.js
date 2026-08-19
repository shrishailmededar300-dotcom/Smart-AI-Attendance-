import mongoose from 'mongoose';

const attendanceRecordSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentName: String,
  usn: String,
  status: { type: String, enum: ['present', 'absent'], required: true },
  confidence: { type: Number, min: 0, max: 100 },
  markedAt: { type: Date, default: Date.now },
  markedTime: { type: String }, // e.g. "11:47:20 AM"
  manuallyEdited: { type: Boolean, default: false },
  absentNotificationSent: { type: Boolean, default: false },
  absentNotificationSentAt: { type: Date },
});

const attendanceSessionSchema = new mongoose.Schema(
  {
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    semester: { type: mongoose.Schema.Types.ObjectId, ref: 'Semester', required: true },
    sections: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true }],
    classroom: { type: mongoose.Schema.Types.ObjectId, ref: 'Classroom', required: true },
    date: { type: Date, required: true },
    startTime: String,
    endTime: String,
    takenAt: { type: Date, default: Date.now },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date },
    records: [attendanceRecordSchema],
    unknownFaces: { type: Number, default: 0 },
    teacherLocation: {
      latitude: Number,
      longitude: Number,
    },
    status: { type: String, enum: ['draft', 'submitted'], default: 'draft' },
  },
  { timestamps: true }
);

attendanceSessionSchema.index({ subject: 1, date: 1, sections: 1 });

export default mongoose.model('AttendanceSession', attendanceSessionSchema);
