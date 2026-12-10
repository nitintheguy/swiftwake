import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Lock,
  Mail,
  User,
  Phone,
  KeyRound,
  ArrowLeft,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

export default function LoginPage() {
  // 'login' | 'register' | 'otp' | 'forgot'
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('nitin2@swiftwake.com');
  const [identifier, setIdentifier] = useState('nitin2@swiftwake.com');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [registerOtpStep, setRegisterOtpStep] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setNotice('');
    setOtp('');
    setOtpSent(false);
    setRegisterOtpStep(false);

    if (nextMode === 'register' && email === 'nitin2@swiftwake.com') {
      setEmail('');
    }
    if (nextMode === 'login' && !identifier.trim() && email) {
      setIdentifier(email);
    }
  }

  function applyTokenSession(data) {
    if (!data?.token) {
      throw new Error('Authentication succeeded without a session token.');
    }

    if (typeof auth.completeAuth === 'function') {
      auth.completeAuth(data);
    } else {
      localStorage.setItem('swiftwake_token', data.token);
      if (data.user) {
        localStorage.setItem('swiftwake_user', JSON.stringify(data.user));
      }
    }

    navigate('/dashboard', { replace: true, state: location.state });
  }

  async function requestRegistrationOtp() {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phoneNumber.trim();

    if (!trimmedName || !trimmedEmail || !password) {
      throw new Error('Please fill in your name, email address, and password.');
    }

    const data = await apiRequest('/api/auth/register-otp', {
      method: 'POST',
      body: {
        name: trimmedName,
        email: trimmedEmail,
        phone_number: trimmedPhone || undefined,
        password,
      },
    });

    setRegisterOtpStep(true);
    setOtp('');
    setCooldown(60);
    setNotice(data?.message || `Verification code sent to ${trimmedEmail}.`);
  }

  async function handleResendRegisterOtp() {
    if (cooldown > 0 || sendingOtp) return;
    setError('');
    setNotice('');
    setSendingOtp(true);
    try {
      await requestRegistrationOtp();
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleSendOtp(purpose) {
    setError('');
    setNotice('');
    const target = identifier.trim();
    if (!target) {
      setError('Enter your registered email or phone number first.');
      return;
    }

    setSendingOtp(true);
    try {
      const data = await apiRequest('/api/auth/send-otp', {
        method: 'POST',
        body: { identifier: target, purpose },
      });
      setOtpSent(true);
      setCooldown(60);
      setNotice(data?.message || 'Verification code sent to your email.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const trimmedIdentifier = identifier.trim();
        const normalizedLoginId = trimmedIdentifier.includes('@')
          ? trimmedIdentifier.toLowerCase()
          : trimmedIdentifier;

        if (typeof auth.login === 'function') {
          await auth.login(normalizedLoginId, password);
          navigate('/dashboard', { replace: true, state: location.state });
        } else {
          const data = await apiRequest('/api/auth/login', {
            method: 'POST',
            body: { identifier: normalizedLoginId, password },
          });
          applyTokenSession(data);
        }
      } else if (mode === 'register') {
        if (!registerOtpStep) {
          await requestRegistrationOtp();
        } else {
          const trimmedEmail = email.trim().toLowerCase();
          const data = await apiRequest('/api/auth/verify-register', {
            method: 'POST',
            body: {
              email: trimmedEmail,
              otp: otp.trim(),
            },
          });
          applyTokenSession(data);
        }
      } else if (mode === 'otp') {
        const trimmedIdentifier = identifier.trim();
        const data = await apiRequest('/api/auth/verify-otp-login', {
          method: 'POST',
          body: { identifier: trimmedIdentifier, otp: otp.trim() },
        });
        applyTokenSession(data);
      } else if (mode === 'forgot') {
        const trimmedIdentifier = identifier.trim();
        const data = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: {
            identifier: trimmedIdentifier,
            otp: otp.trim(),
            new_password: newPassword,
          },
        });
        setPassword('');
        setNewPassword('');
        setOtp('');
        setOtpSent(false);
        setMode('login');
        setNotice(data?.message || 'Password reset successful. Sign in with your new password.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <Navbar />

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-14">
        <Link
          to="/"
          className="mb-6 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to live tracking
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {/* Primary Mode Tabs */}
          {mode !== 'forgot' && (
            <div className="mb-6 grid grid-cols-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('otp')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'otp'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                OTP Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Register
              </button>
            </div>
          )}

          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'login'
                ? 'Swiftwake Sign In'
                : mode === 'otp'
                ? 'One-Time Email Code'
                : mode === 'forgot'
                ? 'Reset Password'
                : registerOtpStep
                ? 'Verify Your Email'
                : 'Create Swiftwake Account'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {mode === 'login'
                ? 'Sign in with your email or phone number and password.'
                : mode === 'otp'
                ? 'We send a 6-digit verification code to your registered email address.'
                : mode === 'forgot'
                ? 'Verify a 6-digit code sent to your email to set a new password.'
                : registerOtpStep
                ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()} to complete signup.`
                : 'Create a customer account to book shipments and view your tracking history.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && !registerOtpStep && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Nitin Mishra"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@swiftwake.com"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Phone Number (Optional)
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'register' && registerOtpStep && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    6-Digit Email Verification Code
                  </label>
                  <button
                    type="button"
                    disabled={cooldown > 0 || sendingOtp}
                    onClick={handleResendRegisterOtp}
                    className="text-xs font-medium text-emerald-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                  >
                    {sendingOtp
                      ? 'Sending...'
                      : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : 'Resend code'}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 font-mono text-sm tracking-widest text-slate-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            {mode !== 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Email or Phone Number
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (e.target.value.includes('@')) {
                          setEmail(e.target.value);
                        }
                      }}
                      placeholder="you@swiftwake.com or +919876543210"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                    />
                  </div>

                  {(mode === 'otp' || mode === 'forgot') && (
                    <button
                      type="button"
                      disabled={sendingOtp || cooldown > 0}
                      onClick={() => handleSendOtp(mode === 'forgot' ? 'reset' : 'login')}
                      className="shrink-0 rounded-lg border border-slate-300 bg-[#f8fafc] px-3 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50"
                    >
                      {sendingOtp ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : cooldown > 0 ? (
                        `Resend (${cooldown}s)`
                      ) : otpSent ? (
                        'Resend OTP'
                      ) : (
                        'Send OTP'
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            {(mode === 'otp' || mode === 'forgot') && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  6-Digit Email OTP
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 font-mono text-sm tracking-widest text-slate-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || (mode === 'register' && !registerOtpStep)) && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {mode === 'forgot' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && !registerOtpStep && (
              <p className="text-xs text-slate-500">
                Public signups verify email ownership via a 6-digit OTP and register as{' '}
                <span className="font-medium text-slate-700">Customer</span> accounts.
              </p>
            )}

            {notice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
                {notice}
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : mode === 'otp'
                  ? 'Verifying OTP...'
                  : mode === 'forgot'
                  ? 'Resetting password...'
                  : registerOtpStep
                  ? 'Verifying & creating account...'
                  : 'Sending verification code...'
                : mode === 'login'
                ? 'Sign In to Console'
                : mode === 'otp'
                ? 'Verify & Sign In'
                : mode === 'forgot'
                ? 'Reset Password'
                : registerOtpStep
                ? 'Verify Email & Create Account'
                : 'Send Email Verification Code'}
            </button>

            {mode === 'register' && registerOtpStep && (
              <button
                type="button"
                onClick={() => {
                  setRegisterOtpStep(false);
                  setOtp('');
                  setError('');
                  setNotice('');
                }}
                className="w-full pt-1 text-center text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Edit registration details
              </button>
            )}

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full pt-1 text-center text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Back to Sign In
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}