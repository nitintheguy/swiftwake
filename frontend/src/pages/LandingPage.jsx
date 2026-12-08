import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Activity,
  ShieldCheck,
  MapPin,
  Package,
  Zap,
  Truck,
  PackageCheck,
  ScanLine,
  ArrowRight,
  Calculator,
  Check,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import HeroAnimation from '../components/HeroAnimation';
import TrackingCard from '../components/TrackingCard';

const SAMPLE_CODES = ['SWIFT-1001', 'SWIFT-1002', 'SWIFT-1003'];
const DRAFT_STORAGE_KEY = 'swiftwake_draft_shipment';

const PACKAGE_TYPES = [
  'Apparel & Clothes',
  'Standard Box',
  'Electronics & Gadgets',
  'Documents & Legal',
  'Home & Kitchen',
  'Fragile / Glassware',
];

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
      'Customers get instant self-booking and tracking while dispatchers and drivers access dedicated controls for manifest creation and scans.',
  },
];

const SERVICE_TIERS = [
  {
    id: 'standard',
    icon: Package,
    name: 'Standard Parcel',
    eta: '2 - 4 business days',
    baseRate: 120,
    perKgRate: 28,
    summary: 'Reliable box shipping with pickup confirmation and regional hub scan updates.',
    perks: ['Up to 30 kg per box', 'Hub-to-door scan log', 'Standard transit coverage'],
  },
  {
    id: 'express',
    icon: Zap,
    name: 'Express Overnight',
    eta: 'Next-day priority',
    baseRate: 240,
    perKgRate: 48,
    summary: 'Fast-tracked sorting and priority linehaul for time-sensitive boxes.',
    perks: ['Priority hub dispatch', 'Real-time milestone alerts', 'Dedicated route handling'],
  },
  {
    id: 'freight',
    icon: Truck,
    name: 'Bulk & Freight',
    eta: '3 - 6 business days',
    baseRate: 450,
    perKgRate: 22,
    summary: 'Built for multi-box dispatches, heavy cartons, and commercial restocks.',
    perks: ['Heavy & multi-box loads', 'Consolidated manifest support', 'Volume per-kg pricing'],
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: PackageCheck,
    title: 'Manifest & Dispatch',
    description:
      'Senders and dispatchers book consignments with parcel dimensions, weight, and a unique SWIFT waybill.',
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

  const [selectedService, setSelectedService] = useState('standard');
  const [packageType, setPackageType] = useState('Apparel & Clothes');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [weightKg, setWeightKg] = useState('5');
  const [lengthCm, setLengthCm] = useState('30');
  const [widthCm, setWidthCm] = useState('25');
  const [heightCm, setHeightCm] = useState('15');
  const [parcelNotes, setParcelNotes] = useState('');

  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    function handleSelectService(e) {
      if (e.detail && SERVICE_TIERS.some((tier) => tier.id === e.detail)) {
        setSelectedService(e.detail);
      }
    }

    window.addEventListener('swiftwake:select-service', handleSelectService);
    return () => window.removeEventListener('swiftwake:select-service', handleSelectService);
  }, []);

  useEffect(() => {
    const state = location.state;
    if (!state) return;

    if (state.serviceTier && SERVICE_TIERS.some((tier) => tier.id === state.serviceTier)) {
      setSelectedService(state.serviceTier);
    }

    if (state.scrollTo) {
      const target = document.getElementById(state.scrollTo);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [location.state]);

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

  const activeTier =
    SERVICE_TIERS.find((tier) => tier.id === selectedService) || SERVICE_TIERS[0];

  const quoteSummary = useMemo(() => {
    const deadWeight = Math.max(0.5, Number.parseFloat(weightKg) || 0.5);
    const l = Math.max(0, Number.parseFloat(lengthCm) || 0);
    const w = Math.max(0, Number.parseFloat(widthCm) || 0);
    const h = Math.max(0, Number.parseFloat(heightCm) || 0);
    const volumetricWeight = l > 0 && w > 0 && h > 0 ? Number(((l * w * h) / 5000).toFixed(2)) : 0;
    const chargeableWeight = Number(Math.max(deadWeight, volumetricWeight).toFixed(2));
    const estimatedFare = Math.round(activeTier.baseRate + chargeableWeight * activeTier.perKgRate);

    return {
      deadWeight,
      volumetricWeight,
      chargeableWeight,
      estimatedFare,
    };
  }, [weightKg, lengthCm, widthCm, heightCm, activeTier]);

  function handleBookShipment(e) {
    e.preventDefault();
    const dimensionsString =
      lengthCm && widthCm && heightCm ? `${lengthCm} x ${widthCm} x ${heightCm} cm` : '';

    const draftPayload = {
      service_type: activeTier.id,
      tier: activeTier.name,
      package_type: packageType,
      origin: origin.trim(),
      destination: destination.trim(),
      weight_kg: quoteSummary.chargeableWeight,
      weight: quoteSummary.chargeableWeight,
      length_cm: lengthCm,
      width_cm: widthCm,
      height_cm: heightCm,
      dimensions_cm: dimensionsString,
      parcel_notes: parcelNotes.trim(),
      estimated_fare: quoteSummary.estimatedFare,
    };

    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftPayload));
    } catch {
      // Ignore storage errors
    }

    navigate(isAuthenticated ? '/dashboard' : '/login', {
      state: {
        consoleSection: 'create',
        draftShipment: draftPayload,
      },
    });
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
              Look up any shipment by tracking number for its latest status, or sign in to book
              parcels, manage dispatches, and record hub scans.
            </p>

            <form onSubmit={handleTrack} className="mt-7 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="Enter tracking number (e.g. SWIFT-1001)"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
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
            <p className="text-2xl font-bold tracking-tight text-slate-900">less than 100ms</p>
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

      {/* Shipping Services & Quick Rate Estimator */}
      <section id="services" className="border-t border-slate-200 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Shipping Services
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Ship a box with clear rates and live hub scans.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Choose a service tier, specify what is inside and your box dimensions, and carry the full draft into booking.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {SERVICE_TIERS.map((tier) => {
              const Icon = tier.icon;
              const isSelected = tier.id === selectedService;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedService(tier.id)}
                  className={`flex flex-col rounded-xl border p-6 text-left transition ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/30 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-[#f8fafc] hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
                      {tier.eta}
                    </span>
                  </div>

                  <h3 className="mt-4 text-base font-semibold text-slate-900">{tier.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{tier.summary}</p>

                  <p className="mt-4 font-mono text-xs text-slate-500">
                    Base &#8377;{tier.baseRate} + &#8377;{tier.perKgRate}/kg
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-slate-200/80 pt-4 text-xs text-slate-600">
                    {tier.perks.map((perk) => (
                      <li key={perk} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {/* Quick Box Rate & Parcel Details Form */}
          <form
            onSubmit={handleBookShipment}
            className="mt-8 rounded-2xl border border-slate-200 bg-[#f8fafc] p-6"
          >
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Calculator className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Parcel Quote &amp; Dimensions &mdash; {activeTier.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Estimated transit: {activeTier.eta} &bull; Chargeable:{' '}
                    <strong className="text-slate-700">{quoteSummary.chargeableWeight} kg</strong>
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-500">Estimated Rate</p>
                <p className="text-xl font-bold tracking-tight text-slate-900">
                  &#8377;{quoteSummary.estimatedFare}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Origin Hub / City</label>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="e.g. Lucknow Hub"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Destination Hub / City
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Delhi NCR Hub"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Package Contents
                </label>
                <select
                  value={packageType}
                  onChange={(e) => setPackageType(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                >
                  {PACKAGE_TYPES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Dead Weight (kg)</label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Length (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={lengthCm}
                  onChange={(e) => setLengthCm(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Width (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Height (cm)</label>
                <input
                  type="number"
                  min="1"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Item / Handling Notes
                </label>
                <input
                  type="text"
                  value={parcelNotes}
                  onChange={(e) => setParcelNotes(e.target.value)}
                  placeholder="e.g. Clothes, corrugated box"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-xs text-slate-500">
                Volumetric weight: <strong className="text-slate-700">{quoteSummary.volumetricWeight} kg</strong>{' '}
                &bull; Preserves contents, dimensions, route, and tier into booking.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <span>{isAuthenticated ? 'Continue to Create Shipment' : 'Sign In to Ship Box'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="border-t border-slate-200 bg-[#f8fafc] py-16 lg:py-20">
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
                className="relative rounded-xl border border-slate-200 bg-white p-6"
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
              Sign in to the Swiftwake operations dashboard to book parcels, assign routes, and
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
            <a href="#services" className="transition hover:text-slate-900">
              Services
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