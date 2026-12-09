import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import {
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ScanLine,
  PackageCheck,
  Box,
  Scale,
  IndianRupee,
  Search,
  Copy,
  Check,
  MapPin,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import ScanTimeline from '../components/ScanTimeline';
import dashboardAnim from '../assets/dashboard.lottie';

const STATUS_OPTIONS = [
  'Order Created',
  'Picked Up',
  'In Transit',
  'At Hub',
  'Out for Delivery',
  'Delivered',
  'Exception',
];

const MILESTONE_STEPS = [
  'Order Created',
  'Picked Up',
  'In Transit',
  'Out for Delivery',
  'Delivered',
];

const PACKAGE_CATEGORIES = [
  'Apparel & Clothes',
  'Standard Box',
  'Electronics & Gadgets',
  'Documents & Legal',
  'Home & Kitchen',
  'Fragile / Glassware',
];

const SERVICE_TIERS = [
  { id: 'standard', name: 'Standard Parcel', base: 120, perKg: 28, eta: '2 - 4 business days' },
  { id: 'express', name: 'Express Overnight', base: 240, perKg: 48, eta: 'Next-day priority' },
  { id: 'freight', name: 'Bulk & Freight', base: 450, perKg: 22, eta: '3 - 6 business days' },
];

const DRAFT_STORAGE_KEY = 'swiftwake_draft_shipment';

function readStoredDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getMilestoneIndex(status) {
  if (!status || status === 'Exception') return 0;
  if (status === 'At Hub') return 2;
  const idx = MILESTONE_STEPS.indexOf(status);
  return idx >= 0 ? idx : 0;
}

export default function DashboardPage() {
  const { role, isAuthenticated } = useAuth();
  const location = useLocation();
  const preselectTracking = location.state?.preselectTracking || '';

  const isDispatcher = ['dispatcher', 'admin'].includes(role);
  const isDriver = role === 'driver';
  const isCustomer = !isDispatcher && !isDriver;

  const canCreateManifest = isDispatcher || isCustomer;
  const canLogScan = isDispatcher || isDriver;

  const primaryCtaLabel = isDispatcher ? 'Create Shipment' : 'Book Shipment';
  const closeCtaLabel = isDispatcher ? 'Close Form' : 'Close Booking';

  const headerTitle = isDispatcher
    ? 'Dispatch & Operations Console'
    : isDriver
    ? 'Hub & Transit Scan Console'
    : 'My Shipments & Booking';

  const headerSubtitle = isDispatcher
    ? 'Create shipment manifests, monitor network transit, and log hub checkpoint scans.'
    : isDriver
    ? 'Select a shipment from the queue to log hub pickups, transit scans, or delivery updates.'
    : 'Book new parcel pickups, review package specs, and follow live checkpoint updates.';

  const createSectionRef = useRef(null);
  const listSectionRef = useRef(null);
  const scanSectionRef = useRef(null);
  const timelineSectionRef = useRef(null);

  const [shipments, setShipments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedWaybill, setCopiedWaybill] = useState(false);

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

  // Manifest / Booking form state
  const [showCreate, setShowCreate] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [senderId, setSenderId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [originAddress, setOriginAddress] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [serviceTier, setServiceTier] = useState('Standard Parcel');
  const [packageType, setPackageType] = useState('Apparel & Clothes');
  const [weightKg, setWeightKg] = useState('2');
  const [lengthCm, setLengthCm] = useState('30');
  const [widthCm, setWidthCm] = useState('25');
  const [heightCm, setHeightCm] = useState('15');
  const [declaredValue, setDeclaredValue] = useState('1500');
  const [parcelNotes, setParcelNotes] = useState('');
  const [createStatus, setCreateStatus] = useState({ type: '', text: '' });
  const [creating, setCreating] = useState(false);

  // Checkpoint scan form state
  const [locationHub, setLocationHub] = useState('');
  const [scanStatus, setScanStatus] = useState(isDriver ? 'At Hub' : 'In Transit');
  const [scanFeedback, setScanFeedback] = useState({ type: '', text: '' });

  // Hydrate draft from router state OR sessionStorage (only for roles that create/book)
  useEffect(() => {
    const draft = canCreateManifest ? location.state?.draftShipment || readStoredDraft() : null;
    if (draft) {
      setShowCreate(true);
      if (draft.origin) setOriginAddress(draft.origin);
      if (draft.destination) setDestinationAddress(draft.destination);
      if (draft.weight_kg ?? draft.weight) {
        setWeightKg(String(draft.weight_kg ?? draft.weight));
      }
      if (draft.tier || draft.service_type) {
        const matchedTier = SERVICE_TIERS.find(
          (t) => t.name === draft.tier || t.id === draft.service_type
        );
        if (matchedTier) setServiceTier(matchedTier.name);
      }
      if (draft.package_type) setPackageType(draft.package_type);
      if (draft.length_cm) setLengthCm(String(draft.length_cm));
      if (draft.width_cm) setWidthCm(String(draft.width_cm));
      if (draft.height_cm) setHeightCm(String(draft.height_cm));
      if (draft.parcel_notes) setParcelNotes(draft.parcel_notes);
      setTimeout(() => createSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }

    const section = location.state?.consoleSection;
    if (section === 'create' && canCreateManifest) {
      setShowCreate(true);
      setTimeout(() => createSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (section === 'list') {
      listSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (section === 'scan' && canLogScan) {
      scanSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (section === 'latest-scan' || section === 'history') {
      timelineSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.state, canCreateManifest, canLogScan]);

  // Volumetric & Rate Calculation (standard L*W*H / 5000 courier divisor)
  const pricingSummary = useMemo(() => {
    const dead = Math.max(0.1, Number.parseFloat(weightKg) || 0);
    const l = Math.max(0, Number.parseFloat(lengthCm) || 0);
    const w = Math.max(0, Number.parseFloat(widthCm) || 0);
    const h = Math.max(0, Number.parseFloat(heightCm) || 0);
    const volumetric = l > 0 && w > 0 && h > 0 ? Number(((l * w * h) / 5000).toFixed(2)) : 0;
    const chargeable = Math.max(dead, volumetric);
    const tierCfg = SERVICE_TIERS.find((t) => t.name === serviceTier) || SERVICE_TIERS[0];
    const rate = Math.round(tierCfg.base + chargeable * tierCfg.perKg);

    return {
      volumetric,
      chargeable: Number(chargeable.toFixed(2)),
      rate,
      eta: tierCfg.eta,
    };
  }, [weightKg, lengthCm, widthCm, heightCm, serviceTier]);

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return shipments;
    return shipments.filter(
      (s) =>
        s.tracking_number?.toLowerCase().includes(q) ||
        s.recipient_name?.toLowerCase().includes(q) ||
        s.origin_address?.toLowerCase().includes(q) ||
        s.destination_address?.toLowerCase().includes(q) ||
        s.package_type?.toLowerCase().includes(q)
    );
  }, [shipments, searchQuery]);

  const kpiCounts = useMemo(() => {
    return shipments.reduce(
      (acc, s) => {
        acc.total += 1;
        if (s.current_status === 'In Transit' || s.current_status === 'Picked Up') {
          acc.inTransit += 1;
        } else if (s.current_status === 'At Hub' || s.current_status === 'Out for Delivery') {
          acc.hubOrOut += 1;
        } else if (s.current_status === 'Delivered') {
          acc.delivered += 1;
        }
        return acc;
      },
      { total: 0, inTransit: 0, hubOrOut: 0, delivered: 0 }
    );
  }, [shipments]);

  const fetchShipmentDetails = useCallback(async (shipment) => {
    if (!shipment) return;
    setSelectedShipment(shipment);
    setCopiedWaybill(false);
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
        } else {
          setSelectedShipment(null);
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

  async function handleCopyWaybill(code) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedWaybill(true);
      setTimeout(() => setCopiedWaybill(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function handleCreateShipment(e) {
    e.preventDefault();
    setCreateStatus({ type: '', text: '' });
    setCreating(true);

    const dimensionsString =
      lengthCm && widthCm && heightCm ? `${lengthCm} x ${widthCm} x ${heightCm} cm` : '';

    try {
      const payload = {
        recipient_name: recipientName.trim(),
        origin_address: originAddress.trim(),
        destination_address: destinationAddress.trim(),
        service_tier: serviceTier,
        package_type: packageType,
        weight_kg: pricingSummary.chargeable,
        dimensions_cm: dimensionsString,
        declared_value: Number.parseFloat(declaredValue) || 0,
        estimated_cost: pricingSummary.rate,
        parcel_notes: parcelNotes.trim(),
      };

      if (isDispatcher && trackingNumber.trim()) {
        payload.tracking_number = trackingNumber.trim().toUpperCase();
      }
      if (isDispatcher && senderId.trim()) {
        payload.sender_id = Number(senderId);
      }

      const data = await apiRequest('/api/shipments', {
        method: 'POST',
        body: payload,
      });

      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }

      setCreateStatus({
        type: 'success',
        text: isDispatcher
          ? `Created shipment ${data.shipment?.tracking_number}`
          : `Booked waybill ${data.shipment?.tracking_number}`,
      });
      setTrackingNumber('');
      setRecipientName('');
      setParcelNotes('');
      setPage(1);
      await loadShipments(1, statusFilter);
      if (data.shipment) {
        setSelectedShipment(data.shipment);
      }
    } catch (err) {
      setCreateStatus({ type: 'error', text: err.message });
    } finally {
      setCreating(false);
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

  const activeMilestoneIdx = getMilestoneIndex(selectedShipment?.current_status);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {headerTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{headerSubtitle}</p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadShipments(page, statusFilter)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <RefreshCw className={`h-4 w-4 ${listLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {canLogScan && selectedShipment && (
              <button
                type="button"
                onClick={() => scanSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                <ScanLine className="h-4 w-4" />
                Log Scan
              </button>
            )}

            {canCreateManifest && (
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                {showCreate ? closeCtaLabel : primaryCtaLabel}
              </button>
            )}
          </div>
        </div>

        {/* Interactive KPI Strip for Customer & Dispatcher */}
        {!isDriver && (
          <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter('');
              }}
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition ${
                statusFilter === ''
                  ? 'border-emerald-600 ring-1 ring-emerald-600'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-xs font-medium text-slate-500">
                {isDispatcher ? 'Page Manifests' : 'Booked Parcels'}
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{kpiCounts.total}</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter((prev) => (prev === 'In Transit' ? '' : 'In Transit'));
              }}
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition ${
                statusFilter === 'In Transit'
                  ? 'border-emerald-600 ring-1 ring-emerald-600'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-xs font-medium text-slate-500">In Transit</span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{kpiCounts.inTransit}</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter((prev) => (prev === 'Out for Delivery' ? '' : 'Out for Delivery'));
              }}
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition ${
                statusFilter === 'Out for Delivery'
                  ? 'border-emerald-600 ring-1 ring-emerald-600'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-xs font-medium text-slate-500">Hub / Out for Delivery</span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{kpiCounts.hubOrOut}</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter((prev) => (prev === 'Delivered' ? '' : 'Delivered'));
              }}
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition ${
                statusFilter === 'Delivered'
                  ? 'border-emerald-600 ring-1 ring-emerald-600'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-xs font-medium text-slate-500">Delivered</span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{kpiCounts.delivered}</p>
            </button>
          </div>
        )}

        {canCreateManifest && showCreate && (
          <section
            ref={createSectionRef}
            className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {isDispatcher ? 'Create Shipment Manifest' : 'Book Parcel Shipment'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isDispatcher
                    ? 'Register a consignment with origin, destination, parcel category, and box dimensions.'
                    : 'Enter pickup/delivery hubs, what you are shipping, and box dimensions to book.'}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-right">
                <span className="block text-[11px] font-medium text-emerald-700">
                  Estimated Freight ({pricingSummary.eta})
                </span>
                <span className="text-lg font-bold text-slate-900">
                  &#8377;{pricingSummary.rate}
                </span>
              </div>
            </div>

            <form onSubmit={handleCreateShipment} className="space-y-5">
              {/* Route & Recipient */}
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Origin Hub / Pickup City
                  </label>
                  <input
                    type="text"
                    required
                    value={originAddress}
                    onChange={(e) => setOriginAddress(e.target.value)}
                    placeholder="e.g. Lucknow Hub, UP"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Destination Hub / Delivery Address
                  </label>
                  <input
                    type="text"
                    required
                    value={destinationAddress}
                    onChange={(e) => setDestinationAddress(e.target.value)}
                    placeholder="e.g. Sector 62, Noida, Delhi NCR"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Recipient Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="e.g. Ananya Sharma"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* Package Type, Service Tier & Declared Value */}
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Package Contents
                  </label>
                  <select
                    value={packageType}
                    onChange={(e) => setPackageType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                  >
                    {PACKAGE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Service Tier
                  </label>
                  <select
                    value={serviceTier}
                    onChange={(e) => setServiceTier(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                  >
                    {SERVICE_TIERS.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.eta})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Declared Value (&#8377; INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={declaredValue}
                    onChange={(e) => setDeclaredValue(e.target.value)}
                    placeholder="1500"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* Weight & Box Dimensions */}
              <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4">
                <div className="grid gap-3.5 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Dead Weight (kg)
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Length (cm)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={lengthCm}
                      onChange={(e) => setLengthCm(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Width (cm)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={widthCm}
                      onChange={(e) => setWidthCm(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Height (cm)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Volumetric Weight:{' '}
                    <strong className="text-slate-900">{pricingSummary.volumetric} kg</strong>{' '}
                    &bull; Chargeable Weight:{' '}
                    <strong className="text-emerald-700">{pricingSummary.chargeable} kg</strong>
                  </span>
                  <input
                    type="text"
                    value={parcelNotes}
                    onChange={(e) => setParcelNotes(e.target.value)}
                    placeholder="Handling instructions (e.g. Folded garments, keep dry)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 sm:w-80"
                  />
                </div>
              </div>

              {/* Dispatcher/Admin-only manifest overrides */}
              {isDispatcher && (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Waybill / Tracking # (Optional — auto-generated if blank)
                    </label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. SWIFT-1005 (or leave blank)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Sender User ID (Defaults to your account)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={senderId}
                      onChange={(e) => setSenderId(e.target.value)}
                      placeholder="Leave blank for your User ID"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {creating
                    ? isDispatcher
                      ? 'Creating Shipment...'
                      : 'Booking Shipment...'
                    : isDispatcher
                    ? `Create Shipment (₹${pricingSummary.rate})`
                    : `Book Shipment (₹${pricingSummary.rate})`}
                </button>
                {createStatus.text && (
                  <span
                    className={`text-xs font-medium ${
                      createStatus.type === 'error' ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {createStatus.text}
                  </span>
                )}
              </div>
            </form>
          </section>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <section
              ref={listSectionRef}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  {isDriver
                    ? `Active Scan Queue (${pagination.total_count})`
                    : isCustomer
                    ? `My Shipments (${pagination.total_count})`
                    : `All Shipments (${pagination.total_count})`}
                </h2>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setPage(1);
                    setStatusFilter(e.target.value);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none transition focus:border-emerald-600"
                >
                  <option value="">All Statuses</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Instant Search Bar */}
              <div className="relative mb-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search waybill #, recipient, or hub..."
                  className="w-full rounded-lg border border-slate-200 bg-[#f8fafc] py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white"
                />
              </div>

              {listError && (
                <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {listError}
                </p>
              )}

              {listLoading && shipments.length === 0 ? (
                <div className="space-y-2.5">
                  <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                </div>
              ) : filteredShipments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-[#f8fafc] p-8 text-center text-sm text-slate-500">
                  {searchQuery
                    ? `No shipments matching "${searchQuery}".`
                    : isDriver
                    ? 'No shipments available for scanning right now.'
                    : isCustomer
                    ? 'You have no booked shipments yet. Click Book Shipment to create one.'
                    : 'No shipments match the current filter.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredShipments.map((s) => {
                    const active = selectedShipment?.shipment_id === s.shipment_id;
                    return (
                      <button
                        key={s.shipment_id}
                        type="button"
                        onClick={() => fetchShipmentDetails(s)}
                        className={`w-full rounded-xl border p-3.5 text-left transition ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
                            : 'border-slate-200 bg-[#f8fafc] hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {s.tracking_number}
                          </span>
                          <StatusBadge status={s.current_status} />
                        </div>
                        <p className="mt-1.5 truncate text-xs font-medium text-slate-700">
                          {s.recipient_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {s.origin_address ? `${s.origin_address} → ` : ''}
                          {s.destination_address}
                        </p>
                        {(s.package_type || s.weight_kg) && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            {s.package_type && (
                              <span className="rounded border border-slate-200 bg-white px-2 py-0.5">
                                {s.package_type}
                              </span>
                            )}
                            {s.weight_kg && (
                              <span className="rounded border border-slate-200 bg-white px-2 py-0.5">
                                {s.weight_kg} kg
                              </span>
                            )}
                            {s.service_tier && (
                              <span className="rounded border border-slate-200 bg-white px-2 py-0.5">
                                {s.service_tier}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>

            {/* Borderless, caption-free dashboard.lottie animation */}
            <div className="flex items-center justify-center py-2">
              <div className="h-72 w-full max-w-md">
                <DotLottieReact
                  src={dashboardAnim}
                  loop
                  autoplay
                />
              </div>
            </div>
          </div>

          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
            {!selectedShipment ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center text-center text-sm text-slate-500">
                <PackageCheck className="mb-2 h-8 w-8 text-slate-400" />
                {isDriver
                  ? 'Select a shipment from the queue to log a hub or delivery scan.'
                  : 'Select a shipment to inspect parcel details and live transit milestones.'}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <span className="text-xs font-medium text-slate-500">Selected Waybill</span>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-xl font-bold text-slate-900">
                        {selectedShipment.tracking_number}
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleCopyWaybill(selectedShipment.tracking_number)}
                        title="Copy waybill number"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#f8fafc] px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                      >
                        {copiedWaybill ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      To:{' '}
                      <span className="font-medium text-slate-900">
                        {selectedShipment.recipient_name}
                      </span>{' '}
                      &bull; {selectedShipment.destination_address}
                    </p>
                  </div>
                  <StatusBadge status={selectedShipment.current_status} />
                </div>

                {/* Route & ETA Summary Banner */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-slate-700">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{selectedShipment.origin_address || 'Origin Hub'}</span>
                    <span className="text-slate-400">→</span>
                    <span>{selectedShipment.destination_address}</span>
                  </div>
                  {selectedShipment.updated_at && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      Updated {new Date(selectedShipment.updated_at).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {/* 5-Stage Transit Progress Stepper */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <span>Transit Progress</span>
                    <span className="text-emerald-700">
                      Step {Math.min(activeMilestoneIdx + 1, MILESTONE_STEPS.length)} of{' '}
                      {MILESTONE_STEPS.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {MILESTONE_STEPS.map((stepLabel, idx) => {
                      const reached = idx <= activeMilestoneIdx;
                      return (
                        <div key={stepLabel} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition ${
                              reached ? 'bg-emerald-600' : 'bg-slate-200'
                            }`}
                          />
                          <span
                            className={`block truncate text-[10px] font-medium ${
                              reached ? 'text-slate-800' : 'text-slate-400'
                            }`}
                          >
                            {stepLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Parcel Specification Strip */}
                <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate-200 bg-[#f8fafc] p-3 text-xs">
                  <div className="flex items-start gap-2">
                    <Box className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                    <div>
                      <span className="block text-[11px] text-slate-500">Contents</span>
                      <span className="font-semibold text-slate-900">
                        {selectedShipment.package_type || 'Standard Box'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Scale className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                    <div>
                      <span className="block text-[11px] text-slate-500">Weight &amp; Size</span>
                      <span className="font-semibold text-slate-900">
                        {selectedShipment.weight_kg ? `${selectedShipment.weight_kg} kg` : '—'}
                        {selectedShipment.dimensions_cm ? ` (${selectedShipment.dimensions_cm})` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <IndianRupee className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                    <div>
                      <span className="block text-[11px] text-slate-500">Tier / Rate</span>
                      <span className="font-semibold text-slate-900">
                        {selectedShipment.service_tier || 'Standard'}
                        {Number(selectedShipment.estimated_cost) > 0
                          ? ` • ₹${selectedShipment.estimated_cost}`
                          : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {canLogScan && (
                  <form
                    ref={scanSectionRef}
                    onSubmit={handleLogScan}
                    className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4"
                  >
                    <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                      <ScanLine className="h-3.5 w-3.5 text-emerald-600" />
                      {isDriver ? 'Driver Checkpoint Scan' : 'Log Checkpoint Scan'}
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={locationHub}
                        onChange={(e) => setLocationHub(e.target.value)}
                        placeholder="Hub / Location (e.g. Gorakhpur Hub)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600"
                      />
                      <select
                        value={scanStatus}
                        onChange={(e) => setScanStatus(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-emerald-600"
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
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                      >
                        Record Scan
                      </button>
                      {scanFeedback.text && (
                        <span
                          className={`text-xs font-medium ${
                            scanFeedback.type === 'error' ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {scanFeedback.text}
                        </span>
                      )}
                    </div>
                  </form>
                )}

                <div ref={timelineSectionRef}>
                  <ScanTimeline
                    latestScanInfo={latestScanInfo}
                    scans={scanHistory}
                    loading={detailLoading}
                  />
                </div>
              </>
            )}
          </section>
        </div>
      </main>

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