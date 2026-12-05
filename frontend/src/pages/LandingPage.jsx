import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Activity,
  ShieldCheck,
  MapPin,
  PackageCheck,
  ScanLine,
  Truck,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import HeroAnimation from '../components/HeroAnimation';
import TrackingCard from '../components/TrackingCard';

const SAMPLE_CODES = ['SWIFT-1001', 'SWIFT-1002', 'SWIFT-1003'];

const FEATURES = [
  {
    icon: Activity,
    title: 'Event-Driven Scan Stream',
    description:
      'Hub scans and transit updates flow through a low-latency worker pipeline so shipment states stay current without manual refreshes.',
  },
  {
    icon: MapPin,
    title: 'Full Checkpoint Provenance',
    description:
      'Every origin pickup, regional hub transfer, and out-for-delivery scan is timestamped and ordered into an auditable timeline.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Scoped Operations',
    description:
      'Customers get instant read-only tracking while dispatchers and drivers access dedicated controls for manifest creation and scans.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: PackageCheck,
    title: 'Manifest & Dispatch',
    description:
      'Dispatchers register shipments with origin, destination, and a unique SWIFT tracking reference.',
  },
  {
    step: '02',
    icon: ScanLine,
    title: 'Hub & Transit Scans',
    description:
      'Drivers and hub operators log checkpoint events as freight moves across sorting centers.',
  },
  {
    step: '03',
    icon: Truck,
    title: 'Live Customer Visibility',
    description:
      'Recipients look up their tracking code anytime for real-time status and milestone history.',
  },
];

export default function LandingPage() {
  const [trackingCode, setTrackingCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  async function lookupShipment(code) {
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;

    setTrackingCode(cleaned);
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/shipments/${encodeURIComponent(cleaned)}`);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleTrack(e) {
    e.preventDefault();
    lookupShipment(trackingCode);
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <Navbar />

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Shipment tracking that stays up to date.
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              Look up any shipment by tracking number for its latest status, or sign in to manage
              dispatches and record hub scans.
            </p>

            <form onSubmit={handleTrack} className="mt-7 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="Enter tracking number (e.g. SWIFT-1001)"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-300 outline-none transition focus:border-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {loading ? 'Tracking...' : 'Track'}
              </button>
            </form>

            {/* Quick sample tracking pills */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Try sample:</span>
              {SAMPLE_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => lookupShipment(code)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                >
                  {code}
                </button>
              ))}
            </div>

            {error && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <TrackingCard
              result={result}
              canInspect={isAuthenticated}
              onInspect={(shipment) =>
                navigate('/dashboard', { state: { preselectTracking: shipment.tracking_number } })
              }
            />
          </div>

          <div className="lg:col-span-5">
            <HeroAnimation />
          </div>
        </div>
      </section>

      {/* Operational Highlights Strip */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 md:grid-cols-4">
          <div>
            <p className="text-2xl font-bold tracking-tight text-slate-900">&lt; 100ms</p>
            <p className="mt-1 text-xs font-medium text-slate-500">Stream event ingestion</p>
          </div>
          <div>
            <p className="text-2xl font-bold tracking-tight text-slate-900">100%</p>
            <p className="mt-1 text-xs font-medium text-slate-500">Checkpoint audit trail</p>
          </div>
          <div>
            <p className="text-2xl font-bold tracking-tight text-slate-900">24 / 7</p>
            <p className="mt-1 text-xs font-medium text-slate-500">Public shipment lookup</p>
          </div>
          <div>
            <p className="text-2xl font-bold tracking-tight text-slate-900">RBAC</p>
            <p className="mt-1 text-xs font-medium text-slate-500">Role-verified hub actions</p>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Platform Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Built for clear visibility from hub to doorstep.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Designed around fast checkpoint logging and transparent tracking without clutter.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-200 bg-white p-6 transition hover:border-slate-300"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="border-t border-slate-200 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Three steps from dispatch to delivery.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map(({ step, icon: Icon, title, description }) => (
              <div
                key={step}
                className="relative rounded-xl border border-slate-200 bg-[#f8fafc] p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-emerald-600">
                    STEP {step}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Operations CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-8 sm:flex-row sm:items-center lg:p-10">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Managing dispatches or hub scans?
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600">
              Sign in to the Swiftwake operations dashboard to create shipments, assign routes, and
              log live checkpoint updates.
            </p>
          </div>

          <Link
            to={isAuthenticated ? '/dashboard' : '/login'}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            {isAuthenticated ? 'Open Dashboard' : 'Sign In to Console'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p className="font-medium text-slate-700">
            Swiftwake Shipping &amp; Logistics &copy; {new Date().getFullYear()}
          </p>
          <div className="flex items-center gap-6">
            <a href="#features" className="transition hover:text-slate-900">
              Capabilities
            </a>
            <a href="#workflow" className="transition hover:text-slate-900">
              Workflow
            </a>
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="transition hover:text-slate-900"
            >
              {isAuthenticated ? 'Dashboard' : 'Operator Sign In'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}