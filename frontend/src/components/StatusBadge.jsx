const STYLES = {
  'Order Created': 'bg-slate-100 text-slate-700 border-slate-200',
  'Picked Up': 'bg-sky-50 text-sky-700 border-sky-200',
  'In Transit': 'bg-teal-50 text-teal-700 border-teal-200',
  'At Hub': 'bg-amber-50 text-amber-800 border-amber-200',
  'Out for Delivery': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Delivered': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Exception': 'bg-red-50 text-red-700 border-red-200',
};

export default function StatusBadge({ status }) {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {status || 'Unknown'}
    </span>
  );
}