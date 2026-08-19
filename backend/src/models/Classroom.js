import mongoose from 'mongoose';

const classroomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    roomNumber: { type: String, required: true, trim: true },
    building: { type: String, trim: true },
    capacity: { type: Number, default: 60 },
    location: {
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true },
    },
    geofenceRadius: { type: Number, default: 30 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Classroom', classroomSchema);
