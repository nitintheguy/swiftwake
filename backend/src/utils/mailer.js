
async function sendOtpEmail(toEmail, otp, purpose = 'login') {
  const scriptUrl = process.env.GOOGLE_SCRIPT_URL;
  const token = process.env.SWIFTWAKE_MAIL_TOKEN;

  if (!scriptUrl || !token) {
    throw new Error('Google Mail service is not configured');
  }

  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token,
        to: toEmail,
        otp,
        purpose,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      console.error('[Mailer] Google Mail error:', {
        status: response.status,
        message: result.message || 'Email delivery failed',
      });

      throw new Error('Email delivery request failed');
    }

    console.log('[Mailer] OTP email sent successfully');

    return result;
  } catch (error) {
    console.error('[Mailer] Delivery failed:', error.message);
    throw new Error('Email delivery request failed');
  }
}


async function sendShipmentEmail(notification) {
  const scriptUrl = process.env.GOOGLE_SCRIPT_URL;
  const token = process.env.SWIFTWAKE_MAIL_TOKEN;

  if (!scriptUrl || !token) {
    throw new Error('Google Mail service is not configured');
  }

  const response = await fetch(scriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'shipment',
      token,
      ...notification,
    }),
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Shipment email delivery failed');
  }

  console.log('[Mailer] Shipment notification sent:', notification.status);

  return result;
}


module.exports = { sendOtpEmail, sendShipmentEmail };