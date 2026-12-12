
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendOtpEmail(toEmail, otp, purpose = 'login') {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('SMTP credentials are not configured');
  }

  const isReset = purpose === 'reset';
  const isRegister = purpose === 'register';

  const subject = isReset
    ? 'Swiftwake Password Reset Code'
    : isRegister
      ? 'Verify Your Swiftwake Email Address'
      : 'Your Swiftwake Login OTP';

  const heading = isReset
    ? 'Reset your password'
    : isRegister
      ? 'Verify your email address'
      : 'Sign in with your one-time code';

  const actionLine = isReset
    ? 'Use the verification code below to set a new password for your Swiftwake account.'
    : isRegister
      ? 'Enter the verification code below to confirm you own this email and create your Swiftwake account.'
      : 'Use the one-time code below to complete your Swiftwake sign-in.';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <p style="font-size: 12px; font-weight: 700; color: #059669; margin: 0 0 8px;">SWIFTWAKE SHIPPING &amp; LOGISTICS</p>
      <h2 style="font-size: 20px; color: #0f172a; margin: 0 0 10px;">${heading}</h2>
      <p style="font-size: 14px; color: #475569; line-height: 1.5; margin: 0 0 20px;">${actionLine}</p>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #0f172a; font-family: monospace;">
        ${otp}
      </div>
      <p style="font-size: 12px; color: #64748b; margin: 18px 0 0;">This code expires in <strong>5 minutes</strong>. If you did not request this, ignore this email.</p>
    </div>
  `;

  try {
    const result = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: toEmail,
      subject,
      html,
    });

    console.log('[Mailer] Email sent successfully:', result.messageId);

    return result;
  } catch (error) {
    console.error('[Mailer] SMTP delivery failed:', error.message);
    throw new Error('Email delivery request failed');
  }
}

module.exports = { sendOtpEmail };
