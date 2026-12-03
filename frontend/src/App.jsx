import { useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

const STATUS_OPTIONS = [
  'Order Created',
  'Picked Up',
  'In Transit',
  'At Hub',
  'Out for Delivery',
  'Delivered',
  'Exception',
];

function decodeJwtPayload(token) {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('swiftwake_token') || '');
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('swiftwake_user');
    return saved ? JSON.parse(saved) : null;
  });

  // Auth form
  const [email, setEmail] = useState('nitindispatch@swiftwake.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Quick tracking lookup
  const [lookupInput, setLookupInput] = useState('SWIFT-1001');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');

  // Shipments list
  const [shipments, setShipments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total_count: 0, total_pages: 1 });
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');

  // Selected shipment details + worker summary + scan history
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [latestScanInfo, setLatestScanInfo] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create shipment form (dispatcher/admin)
  const [newTracking, setNewTracking] = useState('');
  const [newSenderId, setNewSenderId] = useState('1');
  const [newRecipient, setNewRecipient] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [createMsg, setCreateMsg] = useState('');

  // Log scan form (driver/dispatcher/admin)
  const [scanHub, setScanHub] = useState('');
  const [scanStatus, setScanStatus] = useState('In Transit');
  const [scanMsg, setScanMsg] = useState('');

  const effectiveRole = user?.role || decodeJwtPayload(token)?.role || '';
  const canCreateShipment = ['dispatcher', 'admin'].includes(effectiveRole);
  const canLogScan = ['driver', 'dispatcher', 'admin'].includes(effectiveRole);

  async function apiFetch(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Request failed (${res.status})`);
    }
    return data;
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const resolvedUser = data.user || decodeJwtPayload(data.token) || { email };
      localStorage.setItem('swiftwake_token', data.token);
      localStorage.setItem('swiftwake_user', JSON.stringify(resolvedUser));
      setToken(data.token);
      setUser(resolvedUser);
      setPassword('');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('swiftwake_token');
    localStorage.removeItem('swiftwake_user');
    setToken('');
    setUser(null);
    setShipments([]);
    setSelectedShipment(null);
    setLatestScanInfo(null);
    setScanHistory([]);
  }

  async function handleQuickTrack(e) {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    const code = lookupInput.trim().toUpperCase();
    if (!code) return;

    try {
      const data = await apiFetch(`/api/shipments/${encodeURIComponent(code)}`);
      setLookupResult(data);
      if (token && data.shipment) {
        selectShipment(data.shipment);
      }
    } catch (err) {
      setLookupError(err.message);
    }
  }

  async function loadShipments(targetPage = page, targetStatus = statusFilter) {
    if (!token) return;
    setListLoading(true);
    setListError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '10',
      });
      if (targetStatus) params.set('status', targetStatus);

      const data = await apiFetch(`/api/shipments?${params.toString()}`);
      setShipments(data.shipments || []);
      setPagination(data.pagination || { page: targetPage, limit: 10, total_count: 0, total_pages: 1 });
    } catch (err) {
      setListError(err.message);
    } finally {
      setListLoading(false);
    }
  }

  async function selectShipment(shipment) {
    setSelectedShipment(shipment);
    setScanMsg('');
    if (!token) return;

    setDetailLoading(true);
    try {
      const [latestRes, historyRes] = await Promise.all([
        apiFetch(`/api/shipments/${encodeURIComponent(shipment.tracking_number)}/latest-scan`),
        apiFetch(`/api/shipments/${shipment.shipment_id}/scans`),
      ]);
      setLatestScanInfo(latestRes);
      setScanHistory(historyRes.scans || []);
    } catch (err) {
      setLatestScanInfo({ error: err.message });
      setScanHistory([]);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreateShipment(e) {
    e.preventDefault();
    setCreateMsg('');
    try {
      const data = await apiFetch('/api/shipments', {
        method: 'POST',
        body: JSON.stringify({
          tracking_number: newTracking.trim().toUpperCase(),
          sender_id: Number(newSenderId),
          recipient_name: newRecipient.trim(),
          destination_address: newAddress.trim(),
        }),
      });
      setCreateMsg(`Created ${data.shipment.tracking_number}`);
      setNewTracking('');
      setNewRecipient('');
      setNewAddress('');
      await loadShipments(1, statusFilter);
      setPage(1);
    } catch (err) {
      setCreateMsg(`Error: ${err.message}`);
    }
  }

  async function handleLogScan(e) {
    e.preventDefault();
    if (!selectedShipment) return;
    setScanMsg('');
    try {
      const data = await apiFetch(`/api/shipments/${selectedShipment.shipment_id}/scans`, {
        method: 'POST',
        body: JSON.stringify({
          location_hub: scanHub.trim(),
          scan_status: scanStatus,
        }),
      });
      setScanMsg(`Logged "${scanStatus}" at ${scanHub.trim()}`);
      setScanHub('');

      const updated = data.updated_shipment || { ...selectedShipment, current_status: scanStatus };
      await loadShipments(page, statusFilter);
      // Small delay lets the background Redis stream worker update shipment:latest-scan:<tracking>
      setTimeout(() => {
        selectShipment(updated);
      }, 300);
    } catch (err) {
      setScanMsg(`Error: ${err.message}`);
    }
  }

  useEffect(() => {
    if (token) {
      loadShipments(page, statusFilter);
    }
  }, [token, page, statusFilter]);

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>Swiftwake</h1>
          <p style={styles.subtitle}>Event-Driven Logistics &amp; Shipment Tracking Console</p>
        </div>
        {token && (
          <div style={styles.userBadge}>
            <span>
              <strong>{user?.name || user?.email || 'Authenticated User'}</strong>{' '}
              {effectiveRole ? `(${effectiveRole})` : ''}
            </span>
            <button onClick={handleLogout} style={styles.secondaryBtn}>
              Logout
            </button>
          </div>
        )}
      </header>

      {/* Quick Public Tracking Bar */}
      <section style={styles.card}>
        <h2 style={styles.cardTitle}>Quick Tracking Lookup</h2>
        <form onSubmit={handleQuickTrack} style={styles.rowForm}>
          <input
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Enter tracking number (e.g. SWIFT-1001)"
            style={styles.input}
          />
          <button type="submit" style={styles.primaryBtn}>
            Track
          </button>
        </form>
        {lookupError && <p style={styles.errorText}>{lookupError}</p>}
        {lookupResult?.shipment && (
          <div style={styles.infoBox}>
            <div>
              <strong>{lookupResult.shipment.tracking_number}</strong> — Status:{' '}
              <span style={styles.pill}>{lookupResult.shipment.current_status}</span>{' '}
              <span style={styles.muted}>(source: {lookupResult.source})</span>
            </div>
            <div style={styles.muted}>
              Recipient: {lookupResult.shipment.recipient_name} | Destination:{' '}
              {lookupResult.shipment.destination_address}
            </div>
          </div>
        )}
      </section>

      {!token ? (
        <section style={{ ...styles.card, maxWidth: 440 }}>
          <h2 style={styles.cardTitle}>Operator / Customer Login</h2>
          <form onSubmit={handleLogin} style={styles.stackForm}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              required
              style={styles.input}
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              required
              style={styles.input}
            />
            <button type="submit" disabled={authLoading} style={styles.primaryBtn}>
              {authLoading ? 'Signing in...' : 'Sign In'}
            </button>
            {authError && <p style={styles.errorText}>{authError}</p>}
          </form>
        </section>
      ) : (
        <div style={styles.grid}>
          {/* Left Column: Shipments List & Create Shipment */}
          <div style={styles.column}>
            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <h2 style={styles.cardTitle}>Shipments ({pagination.total_count})</h2>
                <div style={styles.rowForm}>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setPage(1);
                      setStatusFilter(e.target.value);
                    }}
                    style={styles.input}
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => loadShipments(page, statusFilter)}
                    style={styles.secondaryBtn}
                  >
                    Refresh
                  </button>
                </div>
              </div>

              {listError && <p style={styles.errorText}>{listError}</p>}
              {listLoading ? (
                <p style={styles.muted}>Loading shipments...</p>
              ) : shipments.length === 0 ? (
                <p style={styles.muted}>No shipments found.</p>
              ) : (
                <div style={styles.list}>
                  {shipments.map((s) => {
                    const isSelected = selectedShipment?.shipment_id === s.shipment_id;
                    return (
                      <div
                        key={s.shipment_id}
                        onClick={() => selectShipment(s)}
                        style={{
                          ...styles.listItem,
                          borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                          backgroundColor: isSelected ? '#eff6ff' : '#fff',
                        }}
                      >
                        <div style={styles.cardHeader}>
                          <strong>{s.tracking_number}</strong>
                          <span style={styles.pill}>{s.current_status}</span>
                        </div>
                        <div style={styles.muted}>
                          To: {s.recipient_name} — {s.destination_address}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={styles.paginationRow}>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={styles.secondaryBtn}
                >
                  Prev
                </button>
                <span style={styles.muted}>
                  Page {pagination.page} of {Math.max(1, pagination.total_pages)}
                </span>
                <button
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  style={styles.secondaryBtn}
                >
                  Next
                </button>
              </div>
            </section>

            {canCreateShipment && (
              <section style={styles.card}>
                <h2 style={styles.cardTitle}>Create Shipment</h2>
                <form onSubmit={handleCreateShipment} style={styles.stackForm}>
                  <input
                    value={newTracking}
                    onChange={(e) => setNewTracking(e.target.value)}
                    placeholder="Tracking Number (e.g. SWIFT-1002)"
                    required
                    style={styles.input}
                  />
                  <input
                    type="number"
                    min="1"
                    value={newSenderId}
                    onChange={(e) => setNewSenderId(e.target.value)}
                    placeholder="Sender User ID"
                    required
                    style={styles.input}
                  />
                  <input
                    value={newRecipient}
                    onChange={(e) => setNewRecipient(e.target.value)}
                    placeholder="Recipient Name"
                    required
                    style={styles.input}
                  />
                  <input
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="Destination Address"
                    required
                    style={styles.input}
                  />
                  <button type="submit" style={styles.primaryBtn}>
                    Create Shipment
                  </button>
                  {createMsg && <p style={styles.muted}>{createMsg}</p>}
                </form>
              </section>
            )}
          </div>

          {/* Right Column: Worker Summary, Scan History & Log Scan */}
          <div style={styles.column}>
            <section style={styles.card}>
              <h2 style={styles.cardTitle}>Shipment Inspector &amp; Audit Timeline</h2>
              {!selectedShipment ? (
                <p style={styles.muted}>
                  Select a shipment from the list to view its live worker summary and scan history.
                </p>
              ) : (
                <>
                  <div style={styles.infoBox}>
                    <div style={styles.cardHeader}>
                      <strong>
                        {selectedShipment.tracking_number} (#{selectedShipment.shipment_id})
                      </strong>
                      <span style={styles.pill}>{selectedShipment.current_status}</span>
                    </div>
                    <div style={styles.muted}>
                      Recipient: {selectedShipment.recipient_name} | Destination:{' '}
                      {selectedShipment.destination_address}
                    </div>
                  </div>

                  {/* Live Redis Worker Summary */}
                  <div style={styles.subSection}>
                    <h3 style={styles.subTitle}>Latest Worker Scan Summary</h3>
                    {detailLoading ? (
                      <p style={styles.muted}>Loading summary...</p>
                    ) : latestScanInfo?.latest_scan ? (
                      <div style={styles.summaryBox}>
                        <div>
                          <strong>{latestScanInfo.latest_scan.scan_status}</strong> at{' '}
                          <strong>{latestScanInfo.latest_scan.location_hub}</strong>
                        </div>
                        <div style={styles.muted}>
                          Source: {latestScanInfo.source} | Occurred:{' '}
                          {new Date(latestScanInfo.latest_scan.occurred_at).toLocaleString()}
                        </div>
                      </div>
                    ) : (
                      <p style={styles.muted}>No scan summary recorded yet.</p>
                    )}
                  </div>

                  {/* Staff Log Scan Form */}
                  {canLogScan && (
                    <div style={styles.subSection}>
                      <h3 style={styles.subTitle}>Log Checkpoint Scan</h3>
                      <form onSubmit={handleLogScan} style={styles.stackForm}>
                        <input
                          value={scanHub}
                          onChange={(e) => setScanHub(e.target.value)}
                          placeholder="Location Hub (e.g. Lucknow Sorting Hub)"
                          required
                          style={styles.input}
                        />
                        <select
                          value={scanStatus}
                          onChange={(e) => setScanStatus(e.target.value)}
                          style={styles.input}
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button type="submit" style={styles.primaryBtn}>
                          Record Scan Event
                        </button>
                        {scanMsg && <p style={styles.muted}>{scanMsg}</p>}
                      </form>
                    </div>
                  )}

                  {/* Chronological Scan History */}
                  <div style={styles.subSection}>
                    <h3 style={styles.subTitle}>Scan Audit History ({scanHistory.length})</h3>
                    {detailLoading ? (
                      <p style={styles.muted}>Loading scan history...</p>
                    ) : scanHistory.length === 0 ? (
                      <p style={styles.muted}>No checkpoint scans logged yet.</p>
                    ) : (
                      <ol style={styles.timeline}>
                        {scanHistory.map((ev) => (
                          <li key={ev.event_id} style={styles.timelineItem}>
                            <div>
                              <strong>{ev.scan_status}</strong> — {ev.location_hub}
                            </div>
                            <div style={styles.muted}>
                              {new Date(ev.timestamp).toLocaleString()}
                              {ev.scanned_by_name ? ` • Scanned by ${ev.scanned_by_name}` : ''}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    maxWidth: 1120,
    margin: '0 auto',
    padding: '24px 16px 48px',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    color: '#0f172a',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  title: { margin: 0, fontSize: 28 },
  subtitle: { margin: '4px 0 0', color: '#475569', fontSize: 14 },
  userBadge: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
    gap: 16,
    alignItems: 'start',
  },
  column: { display: 'flex', flexDirection: 'column', gap: 16 },
  card: {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  cardTitle: { margin: '0 0 12px', fontSize: 17 },
  subSection: { marginTop: 16, paddingTop: 14, borderTop: '1px solid #e2e8f0' },
  subTitle: { margin: '0 0 10px', fontSize: 15 },
  rowForm: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  stackForm: { display: 'flex', flexDirection: 'column', gap: 10 },
  input: {
    padding: '8px 10px',
    borderRadius: 6,
    border: '1px solid #cbd5e1',
    fontSize: 14,
    flex: 1,
  },
  primaryBtn: {
    padding: '8px 14px',
    borderRadius: 6,
    border: 'none',
    background: '#2563eb',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  secondaryBtn: {
    padding: '7px 12px',
    borderRadius: 6,
    border: '1px solid #cbd5e1',
    background: '#f8fafc',
    color: '#0f172a',
    cursor: 'pointer',
  },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  listItem: {
    padding: 12,
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    cursor: 'pointer',
  },
  paginationRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  infoBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 8,
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
  },
  summaryBox: {
    padding: 12,
    borderRadius: 8,
    background: '#ecfdf5',
    border: '1px solid #a7f3d0',
  },
  timeline: { margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 },
  timelineItem: { fontSize: 14 },
  pill: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 999,
    background: '#dbeafe',
    color: '#1e40af',
    fontSize: 12,
    fontWeight: 600,
  },
  muted: { color: '#64748b', fontSize: 13, margin: '4px 0 0' },
  errorText: { color: '#dc2626', fontSize: 13, margin: '8px 0 0' },
};