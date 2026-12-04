import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ScanLine,
  PackageCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import ScanTimeline from '../components/ScanTimeline';

const STATUS_OPTIONS = [
  'Order Created',
  'Picked Up',
  'In Transit',
  'At Hub',
  'Out for Delivery',
  'Delivered',
  'Exception',
];

export default function DashboardPage() {
  const { role } = useAuth();
  const location = useLocation();
  const preselectTracking = location.state?.preselectTracking || '';

  const [shipments, setShipments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total_count: 0,
    total_pages: 1,
  });
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');

  const [selectedShipment, setSelectedShipment] = useState(null);
  const [latestScanInfo, setLatestScanInfo] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [senderId, setSenderId] = useState('1');
  const [recipientName, setRecipientName] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [createStatus, setCreateStatus] = useState({ type: '', text: '' });

  const [locationHub, setLocationHub] = useState('');
  const [scanStatus, setScanStatus] = useState('In Transit');
  const [scanFeedback, setScanFeedback] = useState({ type: '', text: '' });

  const canCreateShipment = ['dispatcher', 'admin'].includes(role);
  const canLogScan = ['driver', 'dispatcher', 'admin'].includes(role);

  const fetchShipmentDetails = useCallback(async (shipment) => {
    if (!shipment) return;
    setSelectedShipment(shipment);
    setDetailLoading(true);
    try {
      const [latestRes, historyRes] = await Promise.all([
        apiRequest(`/api/shipments/${encodeURIComponent(shipment.tracking_number)}/latest-scan`),
        apiRequest(`/api/shipments/${shipment.shipment_id}/scans`),
      ]);
      setLatestScanInfo(latestRes);
      setScanHistory(historyRes.scans || []);
    } catch (err) {
      setLatestScanInfo({ error: err.message });
      setScanHistory([]);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadShipments = useCallback(
    async (targetPage = page, targetStatus = statusFilter) => {
      setListLoading(true);
      setListError('');
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: '10',
        });
        if (targetStatus) params.set('status', targetStatus);

        const data = await apiRequest(`/api/shipments?${params.toString()}`);
        const list = data.shipments || [];
        setShipments(list);
        setPagination(
          data.pagination || {
            page: targetPage,
            limit: 10,
            total_count: list.length,
            total_pages: 1,
          }
        );

        if (list.length > 0) {
          const matched = preselectTracking
            ? list.find((s) => s.tracking_number === preselectTracking)
            : null;
          setSelectedShipment((prev) => {
            if (prev) {
              return list.find((s) => s.shipment_id === prev.shipment_id) || prev;
            }
            return matched || list[0];
          });
        }
      } catch (err) {
        setListError(err.message);
      } finally {
        setListLoading(false);
      }
    },
    [page, statusFilter, preselectTracking]
  );

  useEffect(() => {
    loadShipments(page, statusFilter);
  }, [loadShipments, page, statusFilter]);

  useEffect(() => {
    if (selectedShipment?.shipment_id) {
      fetchShipmentDetails(selectedShipment);
    }
  }, [selectedShipment?.shipment_id, fetchShipmentDetails]);

  async function handleCreateShipment(e) {
    e.preventDefault();
    setCreateStatus({ type: '', text: '' });
    try {
      const data = await apiRequest('/api/shipments', {
        method: 'POST',
        body: {
          tracking_number: trackingNumber.trim().toUpperCase(),
          sender_id: Number(senderId),
          recipient_name: recipientName.trim(),
          destination_address: destinationAddress.trim(),
        },
      });
      setCreateStatus({
        type: 'success',
        text: `Created shipment ${data.shipment?.tracking_number || trackingNumber.toUpperCase()}`,
      });
      setTrackingNumber('');
      setRecipientName('');
      setDestinationAddress('');
      setPage(1);
      await loadShipments(1, statusFilter);
      if (data.shipment) {
        setSelectedShipment(data.shipment);
      }
    } catch (err) {
      setCreateStatus({ type: 'error', text: err.message });
    }
  }

  async function handleLogScan(e) {
    e.preventDefault();
    if (!selectedShipment) return;
    setScanFeedback({ type: '', text: '' });

    try {
      const res = await apiRequest(`/api/shipments/${selectedShipment.shipment_id}/scans`, {
        method: 'POST',
        body: {
          location_hub: locationHub.trim(),
          scan_status: scanStatus,
        },
      });

      setScanFeedback({
        type: 'success',
        text: `Scan recorded at ${locationHub.trim()} (${scanStatus})`,
      });
      setLocationHub('');

      const updatedShipment = res.updated_shipment || {
        ...selectedShipment,
        current_status: scanStatus,
      };
      setSelectedShipment(updatedShipment);
      await loadShipments(page, statusFilter);

      setTimeout(() => {
        fetchShipmentDetails(updatedShipment);
      }, 350);
    } catch (err) {
      setScanFeedback({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Operations Console</h1>
            <p className="text-sm text-slate-400">
              Monitor shipments, log hub scans, and inspect Redis worker summaries.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadShipments(page, statusFilter)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${listLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {canCreateShipment && (
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                New Shipment
              </button>
            )}
          </div>
        </div>

        {canCreateShipment && showCreate && (
          <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
              Create Shipment
            </h2>
            <form onSubmit={handleCreateShipment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Tracking # (e.g. SWIFT-1005)"
                className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500"
              />
              <input
                type="number"
                min="1"
                required
                value={senderId}
                onChange={(e) => setSenderId(e.target.value)}
                placeholder="Sender User ID"
                className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500"
              />
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Recipient Name"
                className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500"
              />
              <input
                type="text"
                required
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                placeholder="Destination Address"
                className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500"
              />
              <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  Save Shipment
                </button>
                {createStatus.text && (
                  <span
                    className={`text-xs ${
                      createStatus.type === 'error' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {createStatus.text}
                  </span>
                )}
              </div>
            </form>
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">
                Shipments ({pagination.total_count})
              </h2>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value);
                }}
                className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="">All Statuses</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {listError && (
              <p className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {listError}
              </p>
            )}

            {listLoading && shipments.length === 0 ? (
              <div className="space-y-2.5">
                <div className="h-20 animate-pulse rounded-xl bg-slate-800/50" />
                <div className="h-20 animate-pulse rounded-xl bg-slate-800/50" />
                <div className="h-20 animate-pulse rounded-xl bg-slate-800/50" />
              </div>
            ) : shipments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                No shipments match the current filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {shipments.map((s) => {
                  const active = selectedShipment?.shipment_id === s.shipment_id;
                  return (
                    <button
                      key={s.shipment_id}
                      type="button"
                      onClick={() => fetchShipmentDetails(s)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-blue-500/70 bg-blue-500/10'
                          : 'border-slate-800/90 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-white">
                          {s.tracking_number}
                        </span>
                        <StatusBadge status={s.current_status} />
                      </div>
                      <p className="mt-1.5 truncate text-xs text-slate-300">
                        {s.recipient_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">{s.destination_address}</p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span>
                Page {pagination.page} of {Math.max(1, pagination.total_pages)}
              </span>
              <button
                type="button"
                disabled={page >= pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-6">
            {!selectedShipment ? (
              <div className="flex min-h-[300px] flex-col items-center justify-center text-center text-sm text-slate-500">
                <PackageCheck className="mb-2 h-8 w-8 text-slate-600" />
                Select a shipment to inspect live scan events.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
                  <div>
                    <span className="text-xs text-slate-500">Selected Shipment</span>
                    <h2 className="font-mono text-xl font-bold text-white">
                      {selectedShipment.tracking_number}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      To: <span className="text-slate-200">{selectedShipment.recipient_name}</span>{' '}
                      • {selectedShipment.destination_address}
                    </p>
                  </div>
                  <StatusBadge status={selectedShipment.current_status} />
                </div>

                {canLogScan && (
                  <form
                    onSubmit={handleLogScan}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      <ScanLine className="h-3.5 w-3.5 text-blue-400" />
                      Log Checkpoint Scan
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={locationHub}
                        onChange={(e) => setLocationHub(e.target.value)}
                        placeholder="Hub / Location (e.g. Gorakhpur Hub)"
                        className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500"
                      />
                      <select
                        value={scanStatus}
                        onChange={(e) => setScanStatus(e.target.value)}
                        className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <button
                        type="submit"
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                      >
                        Record Scan
                      </button>
                      {scanFeedback.text && (
                        <span
                          className={`text-xs ${
                            scanFeedback.type === 'error' ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {scanFeedback.text}
                        </span>
                      )}
                    </div>
                  </form>
                )}

                <ScanTimeline
                  latestScanInfo={latestScanInfo}
                  scans={scanHistory}
                  loading={detailLoading}
                />
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}