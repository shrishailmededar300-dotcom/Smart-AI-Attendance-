import mongoose from 'mongoose';

const semesterSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, min: 1, max: 8 },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

semesterSchema.index({ department: 1, number: 1 }, { unique: true });

export default mongoose.model('Semester', semesterSchema);
