import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['admin', 'teacher', 'student'], required: true },
    mobile: { type: String, trim: true },
    isEmailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    // Student fields
    usn: { type: String, trim: true, uppercase: true, sparse: true, unique: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    semester: { type: mongoose.Schema.Types.ObjectId, ref: 'Semester' },
    section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section' },
    faceEmbeddings: { type: [[Number]], select: false },
    faceRegistered: { type: Boolean, default: false },
    batch: { type: String, default: '2024-2028' },
    profilePhoto: { type: String, default: '' },
    lastFaceScan: { type: Date },
    initialPassword: { type: String }, // Store unhashed initial password for admin credentials export card

    // Teacher fields
    employeeId: { type: String, trim: true, sparse: true, unique: true },
    assignedSubjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
  },
  { timestamps: true }
);

// Optimize query speed for taking classroom attendance
userSchema.index({ department: 1, semester: 1, section: 1 });

export default mongoose.model('User', userSchema);