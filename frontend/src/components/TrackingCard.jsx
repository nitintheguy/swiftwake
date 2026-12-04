import StatusBadge from './StatusBadge';

export default function TrackingCard({ result, onInspect, canInspect = false }) {
  if (!result?.shipment) return null;

  const { shipment, source } = result;

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <p className="text-xs text-slate-500">Tracking ID</p>
          <h3 className="font-mono text-lg font-bold text-slate-900">{shipment.tracking_number}</h3>
        </div>
        <div className="flex items-center gap-2">
          {source && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
              {source}
            </span>
          )}
          <StatusBadge status={shipment.current_status} />
        </div>
      </div>

      <div className="mt-3.5 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-slate-500">Recipient</p>
          <p className="font-medium text-slate-900">{shipment.recipient_name}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Destination</p>
          <p className="font-medium text-slate-900">{shipment.destination_address}</p>
        </div>
      </div>

      {canInspect && onInspect && (
        <div className="mt-4 border-t border-slate-100 pt-3 text-right">
          <button
            type="button"
            onClick={() => onInspect(shipment)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            View scan history in console
          </button>
        </div>
      )}
    </div>
  );
}