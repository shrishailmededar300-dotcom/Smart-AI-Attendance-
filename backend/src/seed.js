import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';
import Department from './models/Department.js';
import Semester from './models/Semester.js';
import Section from './models/Section.js';
import Classroom from './models/Classroom.js';
import Subject from './models/Subject.js';
import Timetable from './models/Timetable.js';
import { connectDB } from './config/db.js';

dotenv.config();

export const seedInitialData = async () => {
  const dept = await Department.findOneAndUpdate(
    { code: 'CSE' },
    { name: 'Computer Science and Engineering', code: 'CSE' },
    { upsert: true, new: true }
  );

  // Provision ALL 8 semesters with sections A and B
  let sectionA, sectionB, semester;
  for (let num = 1; num <= 8; num++) {
    const sem = await Semester.findOneAndUpdate(
      { department: dept._id, number: num },
      { department: dept._id, number: num },
      { upsert: true, new: true }
    );
    const sA = await Section.findOneAndUpdate(
      { department: dept._id, semester: sem._id, name: 'A' },
      { department: dept._id, semester: sem._id, name: 'A' },
      { upsert: true, new: true }
    );
    const sB = await Section.findOneAndUpdate(
      { department: dept._id, semester: sem._id, name: 'B' },
      { department: dept._id, semester: sem._id, name: 'B' },
      { upsert: true, new: true }
    );
    if (num === 5) { semester = sem; sectionA = sA; sectionB = sB; }
  }
  if (!semester) semester = await Semester.findOne({ department: dept._id, number: 5 });

  const classroom = await Classroom.findOneAndUpdate(
    { roomNumber: '301' },
    {
      name: 'Lab 301',
      roomNumber: '301',
      building: 'Main Block',
      capacity: 60,
      location: { latitude: 12.9716, longitude: 77.5946 },
      geofenceRadius: 30,
    },
    { upsert: true, new: true }
  );

  const adminPassword = await bcrypt.hash('admin123', 12);
  await User.findOneAndUpdate(
    { email: 'admin@college.edu' },
    {
      name: 'System Admin',
      email: 'admin@college.edu',
      password: adminPassword,
      role: 'admin',
      isEmailVerified: true,
    },
    { upsert: true, new: true }
  );

  const teacherPassword = await bcrypt.hash('teacher123', 12);
  const teacher = await User.findOneAndUpdate(
    { email: 'teacher@college.edu' },
    {
      name: 'Mr. Kumar',
      email: 'teacher@college.edu',
      password: teacherPassword,
      employeeId: 'T001',
      role: 'teacher',
      isEmailVerified: true,
    },
    { upsert: true, new: true }
  );

  console.log('Seed completed!');
  console.log('Admin credentials: admin@college.edu / admin123');
  console.log('Teacher credentials: teacher@college.edu / teacher123');
};

const runStandaloneSeed = async () => {
  await connectDB();
  await seedInitialData();
  process.exit(0);
};

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  runStandaloneSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
