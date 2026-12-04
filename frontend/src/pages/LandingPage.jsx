import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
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
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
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
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-600"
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

            {error && (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-700">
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
      </main>
    </div>
  );
}