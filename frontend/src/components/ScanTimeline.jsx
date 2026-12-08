import { Clock, MapPin, Radio, UserCheck } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function ScanTimeline({ latestScanInfo, scans = [], loading = false }) {
  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
      </div>
    );
  }

  const latest = latestScanInfo?.latest_scan;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
            <Radio className="h-3.5 w-3.5 text-emerald-600" />
            Latest Checkpoint
          </span>
        </div>

        {latest ? (
          <div className="mt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MapPin className="h-4 w-4 text-emerald-600" />
                <span>{latest.location_hub}</span>
              </div>
              <StatusBadge status={latest.scan_status} />
            </div>
            {latest.occurred_at && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {new Date(latest.occurred_at).toLocaleString()}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-600">
            {latestScanInfo?.error || 'No checkpoint updates recorded yet.'}
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Checkpoint History ({scans.length})
        </h3>

        {scans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#f8fafc] p-6 text-center text-sm text-slate-500">
            No checkpoint scans logged for this shipment yet.
          </div>
        ) : (
          <ol className="relative space-y-4 border-l border-slate-200 pl-5">
            {scans.map((ev, index) => (
              <li key={ev.event_id || `${ev.timestamp}-${index}`} className="relative">
                <span
                  className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                    index === 0 ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                />
                <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-3.5 transition hover:border-slate-300 hover:bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{ev.location_hub}</span>
                    <StatusBadge status={ev.scan_status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {ev.timestamp && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    )}
                    {ev.scanned_by_name && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-slate-400" />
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