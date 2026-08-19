import nodemailer from 'nodemailer';

// Create transporter lazily so missing SMTP config doesn't crash server startup
const createTransporter = () => {
  const host = process.env.SMTP_HOST || '';
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '';

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // Force IPv4 to avoid ECONNREFUSED on ::1 (IPv6 localhost)
    family: 4,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });
};

export const sendOTP = async (email, otp) => {
  const transporter = createTransporter();
  if (!transporter) {
    throw new Error('SMTP not configured — email sending is disabled in this environment');
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Smart Attendance — Email Verification OTP',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; padding: 32px; border-radius: 12px;">
        <h2 style="color: #1e293b; margin-bottom: 8px;">Email Verification</h2>
        <p style="color: #475569;">Your OTP for Smart Attendance System registration is:</p>
        <div style="background: #fff; border: 2px solid #e2e8f0; border-radius: 12px; padding: 24px; text-align: center; margin: 20px 0;">
          <h1 style="letter-spacing: 12px; color: #2563eb; font-size: 40px; margin: 0;">${otp}</h1>
        </div>
        <p style="color: #64748b; font-size: 13px;">This OTP expires in 10 minutes. Do not share it with anyone.</p>
      </div>
    `,
  });
};

export const sendAbsentNotification = async ({
  email,
  studentName,
  subjectName,
  departmentName,
  semesterName,
  sectionName,
  date,
  timeRange,
}) => {
  const transporter = createTransporter();
  if (!transporter) {
    console.warn(`[SMTP] Transporter not available (check SMTP config) for sending absent notification to ${email}`);
    return;
  }

  const subject = 'Attendance Alert — You Were Marked Absent';
  const text = `Dear ${studentName || 'Student'},

You were marked ABSENT for the following class:

Subject: ${subjectName || 'N/A'}
Department: ${departmentName || 'N/A'}
Semester: ${semesterName ? `Semester ${semesterName}` : 'N/A'}
Section: ${sectionName || 'N/A'}
Date: ${date || 'N/A'}
Class Time: ${timeRange || 'N/A'}

If you believe this is incorrect, please contact your faculty.

Regards,
Smart Attendance System`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
      <div style="background: #dc2626; padding: 22px 24px; text-align: center; color: #ffffff;">
        <h2 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">Attendance Alert — Absent</h2>
        <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.95;">Official Campus Attendance Notification</p>
      </div>

      <div style="padding: 26px 28px; color: #1e293b;">
        <p style="font-size: 15px; margin-top: 0;">Dear <strong>${studentName || 'Student'}</strong>,</p>
        <p style="font-size: 14px; color: #475569; line-height: 1.5;">
          You were marked <strong style="color: #dc2626;">ABSENT</strong> for the following class:
        </p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; margin: 18px 0; font-size: 13.5px; line-height: 1.8;">
          <div><strong>Subject:</strong> ${subjectName || 'N/A'}</div>
          <div><strong>Department:</strong> ${departmentName || 'N/A'}</div>
          <div><strong>Semester:</strong> ${semesterName ? `Semester ${semesterName}` : 'N/A'}</div>
          <div><strong>Section:</strong> ${sectionName || 'N/A'}</div>
          <div><strong>Date:</strong> ${date || 'N/A'}</div>
          <div><strong>Class Time:</strong> ${timeRange || 'N/A'}</div>
        </div>

        <p style="font-size: 13px; color: #64748b; margin-bottom: 24px;">
          If you believe this is incorrect, please contact your faculty.
        </p>

        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">
          Regards,<br />
          <strong>Smart Attendance System</strong>
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject,
    text,
    html,
  });
};

export const sendAttendanceNotification = async (email, studentName, subjectName, status, date, extra = {}) => {
  // PRESENT -> NO EMAIL (no SMTP call, no queue, no email record)
  if (status && status.toLowerCase() === 'present') {
    return;
  }

  // ABSENT -> SEND EMAIL
  await sendAbsentNotification({
    email,
    studentName,
    subjectName,
    departmentName: extra.departmentName,
    semesterName: extra.semesterName,
    sectionName: extra.sectionName,
    date,
    timeRange: extra.timeRange,
  });
};
