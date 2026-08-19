import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import OTP from '../models/OTP.js';
import { generateToken } from '../utils/jwt.js';
import { sendOTP } from '../services/emailService.js';
import { logAction } from '../utils/audit.js';

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

export const login = async (req, res) => {
  try {
    const { email, password, role } = req.body;
    const cleanInput = (email || '').trim();

    const query = cleanInput.includes('@')
      ? { email: cleanInput.toLowerCase() }
      : { usn: cleanInput.toUpperCase() };

    const user = await User.findOne(query);
    if (!user) {
      return res.status(401).json({ message: 'Invalid User ID/Email or Password' });
    }

    // Strict Role Enforcement
    if (role && user.role !== role) {
      return res.status(403).json({
        message: `Access denied. This account is registered as a ${user.role.toUpperCase()}. You cannot log in to the ${role.toUpperCase()} portal.`,
      });
    }

    if (user.role === 'student' && !user.isEmailVerified) {
      return res.status(403).json({ message: 'Please verify your email address before logging in' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = generateToken({ id: user._id, role: user.role });
    const userData = await User.findById(user._id)
      .select('-password -faceEmbeddings')
      .populate('department semester section assignedSubjects');

    await logAction('USER_LOGIN', user, { email, role }, req.ip);

    res.json({ token, user: userData });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const sendRegistrationOTP = async (req, res) => {
  try {
    const { email } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ message: 'Email address is already registered' });
    }

    const otp = generateOTP();
    await OTP.findOneAndUpdate(
      { email: email.toLowerCase(), purpose: 'registration' },
      { otp, expiresAt: new Date(Date.now() + 10 * 60 * 1000), verified: false },
      { upsert: true, new: true }
    );

    let emailSent = false;
    try {
      await sendOTP(email, otp);
      emailSent = true;
    } catch (emailError) {
      console.warn(`[OTP LOG] SMTP email send failed for ${email}. Terminal fallback OTP: ${otp}`);
    }

    res.json({
      message: 'Verification OTP sent to your email address. Please check your inbox.',
      otpSent: emailSent,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const verifyOTPAndRegister = async (req, res) => {
  try {
    const { name, usn, email, mobile, password, department, semester, section, otp } = req.body;

    const otpRecord = await OTP.findOne({
      email: email.toLowerCase(),
      purpose: 'registration',
      verified: false,
    });

    if (!otpRecord || otpRecord.otp !== otp || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const existingUSN = await User.findOne({ usn: usn.toUpperCase() });
    if (existingUSN) {
      return res.status(400).json({ message: 'USN already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      usn: usn.toUpperCase(),
      email: email.toLowerCase(),
      mobile,
      password: hashedPassword,
      role: 'student',
      department,
      semester,
      section,
      isEmailVerified: true,
    });

    otpRecord.verified = true;
    await otpRecord.save();

    const token = generateToken({ id: user._id, role: user.role });
    const userData = await User.findById(user._id)
      .select('-password -faceEmbeddings')
      .populate('department semester section');

    await logAction('STUDENT_REGISTERED', user, { usn }, req.ip);

    res.status(201).json({ token, user: userData });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password -faceEmbeddings')
      .populate('department semester section assignedSubjects');
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
