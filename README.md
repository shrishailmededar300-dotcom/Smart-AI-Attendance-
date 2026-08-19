# Smart Attendance System

Intelligent attendance system using **Face Recognition** and **Geo-Fencing**. Teachers capture attendance for the entire class via camera; students register once with multi-angle face embeddings.

## Architecture

```
smart-attendance-system/
├── frontend/          React + Vite + Tailwind CSS
├── backend/           Node.js + Express + MongoDB
├── ai-service/        Python FastAPI  + InsightFace
└── package.json       Root scripts to run all services
```

## Features

- **Admin**: Departments, semesters, sections, classrooms, teachers, students, subjects, timetable, geo-fences, reports
- **Teacher**: Today's classes, geo-fence + timetable validation, video-based attendance, review & edit before submit
- **Student**: OTP registration, multi-angle face registration, attendance dashboard with charts
- **AI**: RetinaFace detection (placeholder: OpenCV Haar), InsightFace embeddings (placeholder), video frame processing
- **Security**: JWT, bcrypt, email OTP, role-based access, audit logs

## Prerequisites

- Node.js 18+
- Python 3.10+
- MongoDB Atlas account
- SMTP credentials (for OTP emails)

## Setup

### 1. Clone and install

```bash
cd smart-attendance-system
npm install
npm run install:all
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your MongoDB URI, JWT secret, and SMTP settings
```

### 3. Create admin user (MongoDB shell or Compass)

```javascript
// After starting backend, insert admin via MongoDB:
db.users.insertOne({
  name: "Admin",
  email: "admin@college.edu",
  password: "<bcrypt hash>",  // hash "admin123" with bcrypt
  role: "admin",
  isEmailVerified: true,
  isActive: true
})
```

Or use a seed script (create one as needed).

### 4. Run all services

```bash
npm run dev
```

| Service   | URL                        |
|-----------|----------------------------|
| Frontend  | http://localhost:5173      |
| Backend   | http://localhost:5000      |
| AI Service| http://localhost:8000      |

## Attendance Flow

1. Admin sets up departments → semesters → sections → classrooms → teachers → students → subjects → timetable
2. Students register with OTP and capture 20–30 face images
3. Teacher selects class/subject, passes geo-fence + timetable checks
4. Classroom camera records ~8s video
5. AI detects faces, matches embeddings, filters by selected sections
6. Unrecognized students in class are marked absent automatically
7. Teacher reviews, edits if needed, submits
8. Records stored in MongoDB; students see updated attendance

## API Overview

| Endpoint | Description |
|----------|-------------|
| `POST /api/auth/login` | Login |
| `POST /api/auth/register/send-otp` | Send registration OTP |
| `POST /api/auth/register/verify` | Verify OTP & register student |
| `POST /api/attendance/face/register` | Register face embeddings |
| `POST /api/attendance/validate` | Validate timetable + geo-fence |
| `POST /api/attendance/process` | Process video & recognize faces |
| `POST /api/attendance/submit/:id` | Submit attendance session |
| `GET /api/admin/*` | Admin CRUD endpoints |

## Production Notes

- Replace OpenCV Haar cascade with **RetinaFace ONNX** model in `ai-service/app/services/face_detection.py`
- Replace placeholder embeddings with **InsightFace ArcFace** via ONNX Runtime
- Add liveness detection and anti-spoofing for enhanced security
- Deploy frontend (Vercel/Netlify), backend (Railway/Render), AI service (GPU instance), MongoDB Atlas
- Use HTTPS and secure JWT secrets in production

## License

MIT
