import { Clock, MapPin, Radio, UserCheck } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function ScanTimeline({ latestScanInfo, scans = [], loading = false }) {
  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
        <div className="h-16 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
        <div className="h-16 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
      </div>
    );
  }

  const latest = latestScanInfo?.latest_scan;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
            <Radio className="h-3.5 w-3.5" />
            Latest Worker Scan Summary
          </span>
          {latestScanInfo?.source && (
            <span className="rounded bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-400">
              {latestScanInfo.source}
            </span>
          )}
        </div>

        {latest ? (
          <div className="mt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MapPin className="h-4 w-4 text-emerald-400" />
                <span>{latest.location_hub}</span>
              </div>
              <StatusBadge status={latest.scan_status} />
            </div>
            {latest.occurred_at && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-400">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                {new Date(latest.occurred_at).toLocaleString()}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">
            {latestScanInfo?.error || 'No worker scan summary recorded yet.'}
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Checkpoint Audit History ({scans.length})
        </h3>

        {scans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-6 text-center text-sm text-slate-500">
            No checkpoint scans logged for this shipment yet.
          </div>
        ) : (
          <ol className="relative space-y-4 border-l border-slate-800 pl-5">
            {scans.map((ev, index) => (
              <li key={ev.event_id || `${ev.timestamp}-${index}`} className="relative">
                <span
                  className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-slate-950 ${
                    index === 0 ? 'bg-blue-400' : 'bg-slate-600'
                  }`}
                />
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3.5 transition hover:border-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{ev.location_hub}</span>
                    <StatusBadge status={ev.scan_status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    {ev.timestamp && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-500" />
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    )}
                    {ev.scanned_by_name && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-slate-500" />
                        {ev.scanned_by_name}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}