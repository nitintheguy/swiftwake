
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Swiftwake <onboarding@resend.dev>';

async function sendOtpEmail(toEmail, otp, purpose = 'login') {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is not configured');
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

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [toEmail],
      subject,
      html,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    console.error('[Mailer] Resend API error:', {
      status: response.status,
      message: result.message || result.name || 'Email request failed',
    });

    throw new Error('Email delivery request failed');
  }

  console.log('[Mailer] Email accepted by Resend:', result.id);

  return result;
}

module.exports = { sendOtpEmail };
