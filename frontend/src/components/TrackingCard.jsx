import { MapPin, User, Database, Zap, ArrowUpRight } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function TrackingCard({ result, onInspect, canInspect = false }) {
  if (!result?.shipment) return null;

  const { shipment, source } = result;
  const isCache = source === 'cache';

  return (
    <div className="mt-5 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg transition-all duration-200">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Tracking Number
          </span>
          <h3 className="font-mono text-xl font-bold text-white">{shipment.tracking_number}</h3>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
              isCache
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-slate-800 text-slate-300'
            }`}
          >
            {isCache ? <Zap className="h-3 w-3" /> : <Database className="h-3 w-3" />}
            {isCache ? 'Redis Cache Hit' : 'PostgreSQL'}
          </span>
          <StatusBadge status={shipment.current_status} />
        </div>
      </div>

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div className="flex items-start gap-2.5 text-slate-300">
          <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <p className="text-xs text-slate-500">Recipient</p>
            <p className="font-medium text-slate-100">{shipment.recipient_name}</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-slate-300">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <p className="text-xs text-slate-500">Destination</p>
            <p className="font-medium text-slate-100">{shipment.destination_address}</p>
          </div>
        </div>
      </div>

      {canInspect && onInspect && (
        <div className="mt-4 border-t border-slate-800/80 pt-3 text-right">
          <button
            type="button"
            onClick={() => onInspect(shipment)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition hover:text-blue-300"
          >
            Open Full Scan Timeline in Console
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}