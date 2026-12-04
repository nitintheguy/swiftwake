const STATUS_STYLES = {
  'Order Created': 'bg-slate-800 text-slate-300 border-slate-700',
  'Picked Up': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  'In Transit': 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  'At Hub': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Out for Delivery': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  'Delivered': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'Exception': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-800 text-slate-300 border-slate-700';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status || 'Unknown'}
    </span>
  );
}