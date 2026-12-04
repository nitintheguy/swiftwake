import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ShieldCheck, Zap, GitCommitHorizontal } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import HeroAnimation from '../components/HeroAnimation';
import TrackingCard from '../components/TrackingCard';

export default function LandingPage() {
  const [trackingCode, setTrackingCode] = useState('SWIFT-1001');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  async function handleTrack(e) {
    e.preventDefault();
    const cleaned = trackingCode.trim().toUpperCase();
    if (!cleaned) return;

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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              Real-Time Event-Driven Logistics
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.12]">
              Track every hub scan in{' '}
              <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                sub-second time.
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Swiftwake pairs Redis cache-aside lookups with asynchronous stream workers so
              dispatchers, drivers, and customers always see verified shipment state.
            </p>

            <form onSubmit={handleTrack} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="Enter tracking number (e.g. SWIFT-1001)"
                  className="w-full rounded-xl border border-slate-800 bg-slate-900/90 py-3 pl-10 pr-4 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Locating...' : 'Track Shipment'}
              </button>
            </form>

            {error && (
              <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-sm text-rose-300">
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

        <section className="mt-20 grid gap-5 border-t border-slate-800/80 pt-12 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5">
            <Zap className="h-5 w-5 text-blue-400" />
            <h2 className="mt-3 text-base font-semibold text-white">Cache-Aside Lookups</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Frequently queried tracking IDs serve straight from Redis with automatic invalidation on every new scan.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5">
            <GitCommitHorizontal className="h-5 w-5 text-cyan-400" />
            <h2 className="mt-3 text-base font-semibold text-white">Stream-Backed Audit Trail</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Checkpoint scans publish to Redis Streams and persist to PostgreSQL with background worker summaries.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 text-base font-semibold text-white">Role-Scoped Operations</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Granular JWT access controls separate customer visibility from dispatcher creation and driver checkpoint scans.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}