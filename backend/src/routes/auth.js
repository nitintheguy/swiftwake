const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { sendOtpEmail } = require('../utils/mailer');

// Supports redis exported from ../src/db.js or ../src/config/redis.js
let redis = db.redis;
if (!redis) {
  for (const candidate of ['../config/redis', '../redis']) {
    try {
      const mod = require(candidate);
      redis = mod.redis || mod;
      if (redis) break;
    } catch {
      // Try next candidate
    }
  }
}

const OTP_TTL_SECONDS = 300; // 5 minutes
const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

function normalizeIdentifier(raw = '') {
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  const digits = trimmed.replace(/[^\d+]/g, '');
  if (/^\d{10}$/.test(digits)) return `+91${digits}`;
  return digits;
}

function maskEmail(email = '') {
  const [name, domain] = String(email).split('@');
  if (!name || !domain) return email;
  return `${name[0]}***@${domain}`;
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

async function findUserByIdentifier(identifier) {
  const normalized = normalizeIdentifier(identifier);
  if (!normalized) return null;

  const result = await db.query(
    `SELECT user_id, name, email, phone_number, password_hash, role, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1) OR phone_number = $1
     LIMIT 1`,
    [normalized]
  );
  return result.rows[0] || null;
}

function signToken(user) {
  return jwt.sign(
    {
      user_id: user.user_id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET || 'your_jwt_secret_key',
    { expiresIn: '24h' }
  );
}

// POST /api/auth/register-otp (Step 1: validate, store pending signup + OTP in Redis, send email)
router.post('/register-otp', async (req, res) => {
  try {
    if (!redis) {
      return res.status(500).json({ error: 'Redis client is not configured' });
    }

    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phoneRaw = typeof req.body.phone_number === 'string' ? req.body.phone_number.trim() : '';
    const phoneNormalized = phoneRaw ? normalizeIdentifier(phoneRaw) : null;
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Missing required fields: name, email, password' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await db.query(
      `SELECT user_id FROM users
       WHERE LOWER(email) = LOWER($1) OR ($2::varchar IS NOT NULL AND phone_number = $2)`,
      [email, phoneNormalized]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email or phone number is already registered.' });
    }

    const cooldownKey = `otp:cooldown:register:${email}`;
    const inCooldown = await redis.get(cooldownKey);
    if (inCooldown) {
      return res.status(429).json({ error: 'Please wait 60 seconds before requesting another OTP.' });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const password_hash = await bcrypt.hash(password, 10);
    const pendingKey = `otp:register:${email}`;

    await redis.set(
      pendingKey,
      JSON.stringify({
        name,
        email,
        phone_number: phoneNormalized || null,
        password_hash,
        role: 'customer',
        hash: hashOtp(otp),
        attempts: 0,
      }),
      'EX',
      OTP_TTL_SECONDS
    );
    await redis.set(cooldownKey, '1', 'EX', COOLDOWN_SECONDS);

    await sendOtpEmail(email, otp, 'register');

    return res.status(200).json({
      message: `Verification code sent to ${email}.`,
      maskedEmail: maskEmail(email),
    });
  } catch (error) {
    console.error('Register OTP error:', error.message);
    return res.status(500).json({ error: 'Could not send verification email.' });
  }
});

// POST /api/auth/verify-register (Step 2: verify OTP, create customer user in DB, issue JWT)
router.post('/verify-register', async (req, res) => {
  try {
    if (!redis) {
      return res.status(500).json({ error: 'Redis client is not configured' });
    }

    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const cleanOtp = String(req.body.otp || '').trim();

    if (!email || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Enter your email and a valid 6-digit OTP.' });
    }

    const pendingKey = `otp:register:${email}`;
    const raw = await redis.get(pendingKey);
    if (!raw) {
      return res.status(400).json({ error: 'Verification code expired or not requested. Start again.' });
    }

    const pending = JSON.parse(raw);
    if (pending.attempts >= MAX_ATTEMPTS) {
      await redis.del(pendingKey);
      return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
    }

    if (pending.hash !== hashOtp(cleanOtp)) {
      pending.attempts += 1;
      const ttl = await redis.ttl(pendingKey);
      await redis.set(pendingKey, JSON.stringify(pending), 'EX', Math.max(ttl, 60));
      return res.status(400).json({ error: 'Incorrect verification code.' });
    }

    const existing = await db.query(
      `SELECT user_id FROM users
       WHERE LOWER(email) = LOWER($1) OR ($2::varchar IS NOT NULL AND phone_number = $2)`,
      [pending.email, pending.phone_number]
    );
    if (existing.rows.length > 0) {
      await redis.del(pendingKey);
      return res.status(409).json({ error: 'Email or phone number is already registered.' });
    }

    const inserted = await db.query(
      `INSERT INTO users (name, email, phone_number, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING user_id, name, email, phone_number, role, created_at;`,
      [pending.name, pending.email, pending.phone_number, pending.password_hash, pending.role]
    );

    await redis.del(pendingKey);

    const user = inserted.rows[0];
    const token = signToken(user);

    return res.status(201).json({
      message: 'Email verified and account created',
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        phone_number: user.phone_number,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Verify register error:', error.message);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Email or phone number is already registered.' });
    }
    return res.status(500).json({ error: 'Account verification failed.' });
  }
});

// POST /api/auth/register (kept for direct registration if needed)
router.post('/register', async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phoneRaw = typeof req.body.phone_number === 'string' ? req.body.phone_number.trim() : '';
    const phoneNormalized = phoneRaw ? normalizeIdentifier(phoneRaw) : null;
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Missing required fields: name, email, password' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await db.query(
      `SELECT user_id FROM users
       WHERE email = $1 OR ($2::varchar IS NOT NULL AND phone_number = $2)`,
      [email, phoneNormalized]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email or phone number is already registered.' });
    }

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);
    const userRole = 'customer';

    const query = `
      INSERT INTO users (name, email, phone_number, password_hash, role)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING user_id, name, email, phone_number, role, created_at;
    `;

    const newUser = await db.query(query, [
      name,
      email,
      phoneNormalized || null,
      password_hash,
      userRole,
    ]);

    return res.status(201).json({
      message: 'User registered successfully',
      user: newUser.rows[0],
    });
  } catch (error) {
    console.error('Registration error:', error.message);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Email or phone number is already registered.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/login (email or phone_number + password)
router.post('/login', async (req, res) => {
  try {
    const rawIdentifier =
      typeof req.body.identifier === 'string'
        ? req.body.identifier
        : typeof req.body.email === 'string'
        ? req.body.email
        : typeof req.body.phone_number === 'string'
        ? req.body.phone_number
        : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!rawIdentifier.trim() || !password) {
      return res.status(400).json({ error: 'Please provide email or phone number and password' });
    }

    const user = await findUserByIdentifier(rawIdentifier);
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        phone_number: user.phone_number,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/send-otp
router.post('/send-otp', async (req, res) => {
  try {
    if (!redis) {
      return res.status(500).json({ error: 'Redis client is not configured' });
    }

    const purpose = req.body.purpose === 'reset' ? 'reset' : 'login';
    const rawIdentifier = typeof req.body.identifier === 'string' ? req.body.identifier : '';
    const normalized = normalizeIdentifier(rawIdentifier);

    if (!normalized) {
      return res.status(400).json({ error: 'Enter your registered email or phone number.' });
    }

    const user = await findUserByIdentifier(normalized);
    if (!user || !user.email) {
      return res.status(404).json({ error: 'No account found with that email or phone number.' });
    }

    const cooldownKey = `otp:cooldown:${purpose}:${user.user_id}`;
    const inCooldown = await redis.get(cooldownKey);
    if (inCooldown) {
      return res.status(429).json({ error: 'Please wait 60 seconds before requesting another OTP.' });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpKey = `otp:${purpose}:${user.user_id}`;

    await redis.set(
      otpKey,
      JSON.stringify({ hash: hashOtp(otp), attempts: 0 }),
      'EX',
      OTP_TTL_SECONDS
    );
    await redis.set(cooldownKey, '1', 'EX', COOLDOWN_SECONDS);

    await sendOtpEmail(user.email, otp, purpose);

    return res.status(200).json({
      message: `Verification code sent to ${user.email}.`,
      maskedEmail: maskEmail(user.email),
    });
  } catch (error) {
    console.error('Send OTP error:', error.message);
    return res.status(500).json({ error: 'Could not send verification email.' });
  }
});

// POST /api/auth/verify-otp-login
router.post('/verify-otp-login', async (req, res) => {
  try {
    if (!redis) {
      return res.status(500).json({ error: 'Redis client is not configured' });
    }

    const rawIdentifier = typeof req.body.identifier === 'string' ? req.body.identifier : '';
    const cleanOtp = String(req.body.otp || '').trim();

    if (!rawIdentifier.trim() || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Enter your identifier and a valid 6-digit OTP.' });
    }

    const user = await findUserByIdentifier(rawIdentifier);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const otpKey = `otp:login:${user.user_id}`;
    const raw = await redis.get(otpKey);
    if (!raw) {
      return res.status(400).json({ error: 'OTP expired or not requested. Request a new code.' });
    }

    const record = JSON.parse(raw);
    if (record.attempts >= MAX_ATTEMPTS) {
      await redis.del(otpKey);
      return res.status(429).json({ error: 'Too many incorrect attempts. Request a new OTP.' });
    }

    if (record.hash !== hashOtp(cleanOtp)) {
      record.attempts += 1;
      const ttl = await redis.ttl(otpKey);
      await redis.set(otpKey, JSON.stringify(record), 'EX', Math.max(ttl, 60));
      return res.status(400).json({ error: 'Incorrect OTP.' });
    }

    await redis.del(otpKey);

    const token = signToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        phone_number: user.phone_number,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Verify OTP login error:', error.message);
    return res.status(500).json({ error: 'OTP verification failed.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    if (!redis) {
      return res.status(500).json({ error: 'Redis client is not configured' });
    }

    const rawIdentifier = typeof req.body.identifier === 'string' ? req.body.identifier : '';
    const cleanOtp = String(req.body.otp || '').trim();
    const newPassword = typeof req.body.new_password === 'string' ? req.body.new_password : '';

    if (!rawIdentifier.trim() || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Enter your identifier and a valid 6-digit OTP.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const user = await findUserByIdentifier(rawIdentifier);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const otpKey = `otp:reset:${user.user_id}`;
    const raw = await redis.get(otpKey);
    if (!raw) {
      return res.status(400).json({ error: 'Reset code expired or invalid. Request a new OTP.' });
    }

    const record = JSON.parse(raw);
    if (record.attempts >= MAX_ATTEMPTS) {
      await redis.del(otpKey);
      return res.status(429).json({ error: 'Too many incorrect attempts. Request a new OTP.' });
    }

    if (record.hash !== hashOtp(cleanOtp)) {
      record.attempts += 1;
      const ttl = await redis.ttl(otpKey);
      await redis.set(otpKey, JSON.stringify(record), 'EX', Math.max(ttl, 60));
      return res.status(400).json({ error: 'Incorrect reset code.' });
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [
      password_hash,
      user.user_id,
    ]);
    await redis.del(otpKey);

    return res.status(200).json({ message: 'Password reset successful. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error.message);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});

module.exports = router;