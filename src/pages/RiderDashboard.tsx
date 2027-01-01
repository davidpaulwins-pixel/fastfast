import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Bell,
  BellRing,
  Bike,
  CheckCheck,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Megaphone,
  Phone,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ServiceRequestDetailsList } from '../components/ServiceRequestDetailsList';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { STORE_MAP } from '../data';
import {
  acceptRiderGroceryRequest,
  acceptRiderJob,
  completeRiderGroceryRequest,
  deliverRiderJob,
  getRiderGroceryRequests,
  getRiderJobs,
  getRiderOpportunities,
  getRiderSummary,
  markRiderAlertsRead,
  updateRiderJobStatus,
  updateRiderLocation,
  type GroceryRequests,
  type LedgerEntry,
  type RiderJob,
  type RiderJobs,
  type RiderOpportunities,
  type RiderSummary,
} from '../lib/api';
import { formatDate, formatNaira } from '../lib/format';

const LEDGER_LABELS: Record<LedgerEntry['status'], string> = {
  available: 'Ready for payout',
  processing: 'Payout processing',
  paid: 'Paid out',
  manual: 'Cash / manual',
  creator: 'Creator pool',
  platform: 'Platform',
};

const EMPTY_JOBS: RiderJobs = { available: [], mine: [], completed: [] };
const EMPTY_GROCERY: GroceryRequests = { pending: [], mine: [], completed: [] };
const EMPTY_OPPORTUNITIES: RiderOpportunities = {
  profile: { cityId: '', cityName: '', bikeNumber: '' },
  opportunities: [],
  counts: { deliveryJobs: 0, groceryErrands: 0, total: 0 },
  potentialEarnings: 0,
  alerts: [],
  unreadCount: 0,
  updatedAt: '',
};

function riderJobLabel(job: RiderJob): string {
  if (job.status === 'rider_assigned') return 'Go to pickup';
  if (job.status === 'picked_up') return 'Picked up';
  if (job.status === 'on_the_way') return 'On the way';
  if (job.status === 'delivered') return 'Delivered';
  return job.status === 'ready_for_pickup' ? 'Ready for pickup' : job.status;
}

function JobRoute({ job, masked }: { job: RiderJob; masked: boolean }) {
  const productLines = job.lines.filter((line) => line.kind === 'product');
  const shipmentLines = job.lines.filter((line) => line.kind === 'shipment');

  return (
    <div className="job-route">
      {productLines.length > 0 && (
        <>
          <div className="job-stop-row">
            <span className="route-dot" aria-hidden="true" />
            <div>
              <small>Pick up from</small>
              <strong>{job.stores.map((store) => store.storeName).join(' · ')}</strong>
              <span>
                {job.stores
                  .map((store) => STORE_MAP[store.storeId]?.area)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          </div>
          <div className="job-stop-row">
            <span className="route-dot route-dot-orange" aria-hidden="true" />
            <div>
              <small>Drop off</small>
              <strong>
                {masked
                  ? `${job.customer.area}${job.customer.landmark ? ` · ${job.customer.landmark}` : ''}`
                  : job.customer.address}
              </strong>
              {!masked && (
                <span>
                  {job.customer.area}, {job.cityName}
                  {job.customer.landmark ? ` · ${job.customer.landmark}` : ''}
                </span>
              )}
              {masked && <span>Full address and phone appear after you accept.</span>}
            </div>
          </div>
        </>
      )}

      {shipmentLines.map((line) =>
        line.shipment ? (
          <div className="job-shipment-block" key={line.id}>
            <div className="job-stop-row">
              <span className="route-dot" aria-hidden="true" />
              <div>
                <small>Pick up · {line.name}</small>
                <strong>{line.shipment.pickupAddress}</strong>
              </div>
            </div>
            <div className="job-stop-row">
              <span className="route-dot route-dot-orange" aria-hidden="true" />
              <div>
                <small>Drop off · receiver {line.shipment.receiverName}</small>
                <strong>{line.shipment.dropoffAddress}</strong>
                {!masked && <span>Receiver phone: {line.shipment.receiverPhone}</span>}
                {line.shipment.note && <span>Note: {line.shipment.note}</span>}
              </div>
            </div>
          </div>
        ) : null,
      )}
    </div>
  );
}

export function RiderDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<RiderJobs>(EMPTY_JOBS);
  const [groceryRequests, setGroceryRequests] = useState<GroceryRequests>(EMPTY_GROCERY);
  const [summary, setSummary] = useState<RiderSummary | null>(null);
  const [opportunities, setOpportunities] = useState<RiderOpportunities>(EMPTY_OPPORTUNITIES);
  const [alertsEnabled, setAlertsEnabled] = useState(() => {
    try {
      return window.localStorage.getItem('fastfast_rider_alerts') === 'on';
    } catch {
      return false;
    }
  });
  const [alertNote, setAlertNote] = useState('');
  const [alertsBusy, setAlertsBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [busyGroceryId, setBusyGroceryId] = useState<string | null>(null);
  const [groceryError, setGroceryError] = useState('');
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [jobErrors, setJobErrors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [sharingJobId, setSharingJobId] = useState<string | null>(null);
  const [locationNote, setLocationNote] = useState<Record<string, string>>({});
  const [locationError, setLocationError] = useState<Record<string, string>>({});
  const watchRef = useRef<number | null>(null);
  const lastSentRef = useRef(0);
  const seenAlertIdsRef = useRef<Set<number> | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const [jobsResult, summaryResult, groceryResult, opportunitiesResult] = await Promise.all([
        getRiderJobs(),
        getRiderSummary(),
        getRiderGroceryRequests(),
        getRiderOpportunities(),
      ]);
      setJobs(jobsResult);
      setSummary(summaryResult);
      setGroceryRequests(groceryResult);
      setOpportunities(opportunitiesResult);
      setError('');
    } catch (caught) {
      if (!silent) {
        setError(caught instanceof Error ? caught.message : 'Could not load your rider data.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'rider') return;
    void load();
    const timer = window.setInterval(() => void load(true), 10000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  useEffect(() => {
    const alerts = opportunities.alerts;
    if (seenAlertIdsRef.current === null) {
      seenAlertIdsRef.current = new Set(alerts.map((alert) => alert.id));
      return;
    }
    const seen = seenAlertIdsRef.current;
    const fresh = alerts.filter((alert) => !seen.has(alert.id));
    for (const alert of fresh) seen.add(alert.id);
    if (fresh.length === 0) return;
    if (alertsEnabled && 'Notification' in window && Notification.permission === 'granted') {
      for (const alert of fresh.slice(0, 3)) {
        try {
          new Notification(alert.title, {
            body: alert.message,
            tag: `fastfast-rider-alert-${alert.id}`,
          });
        } catch {
          // The in-app alert list still shows the new opportunity.
        }
      }
    }
  }, [opportunities.alerts, alertsEnabled]);

  useEffect(() => {
    return () => {
      if (watchRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (sharingJobId && !jobs.mine.some((job) => job.id === sharingJobId)) {
      stopSharing();
    }
  }, [jobs.mine, sharingJobId]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your rider account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'rider') return <Navigate to={dashboardPath(user.role)} replace />;

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function acceptJob(jobId: string) {
    setBusyJobId(jobId);
    setActionError('');
    setJobErrors((prev) => ({ ...prev, [jobId]: '' }));
    try {
      await acceptRiderJob(jobId);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not accept this job.');
    } finally {
      setBusyJobId(null);
    }
  }

  async function advanceJob(jobId: string, status: 'picked_up' | 'on_the_way') {
    setBusyJobId(jobId);
    setActionError('');
    setJobErrors((prev) => ({ ...prev, [jobId]: '' }));
    try {
      await updateRiderJobStatus(jobId, status);
      await load(true);
    } catch (caught) {
      setJobErrors((prev) => ({
        ...prev,
        [jobId]: caught instanceof Error ? caught.message : 'Could not update this job.',
      }));
    } finally {
      setBusyJobId(null);
    }
  }

  async function completeJob(jobId: string) {
    const code = (codes[jobId] ?? '').trim();
    if (!/^\d{4}$/.test(code)) {
      setJobErrors((prev) => ({ ...prev, [jobId]: 'Enter the 4-digit delivery code from the customer.' }));
      return;
    }
    setBusyJobId(jobId);
    setActionError('');
    setJobErrors((prev) => ({ ...prev, [jobId]: '' }));
    try {
      await deliverRiderJob(jobId, code);
      setCodes((prev) => ({ ...prev, [jobId]: '' }));
      await load(true);
    } catch (caught) {
      setJobErrors((prev) => ({
        ...prev,
        [jobId]: caught instanceof Error ? caught.message : 'Could not complete this delivery.',
      }));
    } finally {
      setBusyJobId(null);
    }
  }

  function stopSharing() {
    if (watchRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchRef.current);
    }
    watchRef.current = null;
    setSharingJobId(null);
  }

  function startSharing(job: RiderJob) {
    if (!('geolocation' in navigator)) {
      setLocationError((prev) => ({ ...prev, [job.id]: 'This browser cannot share location.' }));
      return;
    }
    stopSharing();
    setLocationError((prev) => ({ ...prev, [job.id]: '' }));
    setLocationNote((prev) => ({ ...prev, [job.id]: 'Getting your location…' }));
    lastSentRef.current = 0;
    setSharingJobId(job.id);
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const stamp = Date.now();
        if (stamp - lastSentRef.current < 8000) return;
        lastSentRef.current = stamp;
        void updateRiderLocation(job.id, position.coords.latitude, position.coords.longitude)
          .then(() => {
            setLocationNote((prev) => ({
              ...prev,
              [job.id]: `Live location shared. Updated ${new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}.`,
            }));
          })
          .catch((caught) => {
            setLocationError((prev) => ({
              ...prev,
              [job.id]: caught instanceof Error ? caught.message : 'Could not share your location.',
            }));
          });
      },
      (geoError) => {
        setLocationError((prev) => ({
          ...prev,
          [job.id]:
            geoError.code === 1
              ? 'Location permission was blocked. Allow location access in your browser and try again.'
              : 'Could not get your location. Check that GPS or location services are on.',
        }));
        stopSharing();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  }

  async function acceptGrocery(requestId: string) {
    setBusyGroceryId(requestId);
    setGroceryError('');
    try {
      await acceptRiderGroceryRequest(requestId);
      await load(true);
    } catch (caught) {
      setGroceryError(caught instanceof Error ? caught.message : 'Could not accept this grocery request.');
    } finally {
      setBusyGroceryId(null);
    }
  }

  async function completeGrocery(requestId: string) {
    setBusyGroceryId(requestId);
    setGroceryError('');
    try {
      await completeRiderGroceryRequest(requestId);
      await load(true);
    } catch (caught) {
      setGroceryError(caught instanceof Error ? caught.message : 'Could not complete this grocery request.');
    } finally {
      setBusyGroceryId(null);
    }
  }

  async function enableAlerts() {
    if (!('Notification' in window)) {
      setAlertNote('This browser does not support notifications. New alerts still show here.');
      return;
    }
    if (Notification.permission === 'denied') {
      setAlertNote('Notifications are blocked in your browser settings. New alerts still show here.');
      return;
    }
    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (permission === 'granted') {
      try {
        window.localStorage.setItem('fastfast_rider_alerts', 'on');
      } catch {
        // Storage can be blocked in private mode. Alerts still work on this page.
      }
      setAlertsEnabled(true);
      setAlertNote('Browser alerts are on. Keep this page open to get alerts for new jobs.');
    } else {
      setAlertNote('Notifications were not allowed. New alerts still show here.');
    }
  }

  function disableAlerts() {
    try {
      window.localStorage.setItem('fastfast_rider_alerts', 'off');
    } catch {
      // Ignore storage failure.
    }
    setAlertsEnabled(false);
    setAlertNote('Browser alerts are off. New alerts still show here.');
  }

  async function markAlertsRead() {
    setAlertsBusy(true);
    try {
      await markRiderAlertsRead();
      await load(true);
    } catch (caught) {
      setAlertNote(caught instanceof Error ? caught.message : 'Could not mark alerts as read.');
    } finally {
      setAlertsBusy(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const balance = summary?.balance ?? { available: 0, processing: 0, paid: 0, manual: 0 };
  const profile = summary?.profile;
  const cityName = profile?.cityName ?? 'your city';

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <Bike size={15} aria-hidden="true" /> Rider dashboard
          </span>
          <h1>Jobs in {cityName}</h1>
          <p>Accept a job, follow the steps and complete it with the customer&apos;s delivery code.</p>
        </div>
        <div className="dashboard-head-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw size={16} aria-hidden="true" /> {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void handleLogout()}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      </div>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      {actionError && (
        <div className="form-error" role="alert">
          {actionError}
        </div>
      )}

      {loading && !summary ? (
        <div className="empty-state">
          <h2>Loading jobs and earnings…</h2>
        </div>
      ) : (
        <>
          <div className="dash-stats">
            <div className="dash-stat">
              <span className="dash-stat-icon">
                <Wallet size={18} aria-hidden="true" />
              </span>
              <small>Available for payout</small>
              <strong>{formatNaira(balance.available)}</strong>
              <span>Online paid deliveries after handover</span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-gold">
                <Clock size={18} aria-hidden="true" />
              </span>
              <small>Payout processing</small>
              <strong>{formatNaira(balance.processing)}</strong>
              <span>Sent to your bank through Paystack</span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-green">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <small>Paid out</small>
              <strong>{formatNaira(balance.paid)}</strong>
              <span>Completed Paystack transfers</span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-grey">
                <Banknote size={18} aria-hidden="true" />
              </span>
              <small>Cash / manual</small>
              <strong>{formatNaira(balance.manual)}</strong>
              <span>Cash already collected by you on delivery</span>
            </div>
          </div>

          <div className="dash-info-strip">
            <span>
              <strong>Rider:</strong> {user.fullName} · {profile?.bikeNumber ?? user.bikeNumber ?? 'Bike'}
            </span>
            <span>
              <strong>Payout account:</strong>{' '}
              {profile ? `${profile.bankName} ···· ${profile.accountLast4}` : `···· ${user.accountLast4 ?? '----'}`}
            </span>
            <span className="dash-info-note">
              Work only in {cityName}. Cash jobs pay you at handover. Online paid jobs are sent
              through Paystack by FASTFAST admin.
            </span>
          </div>

          <section className="dash-section opportunities-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">
                  <Megaphone size={15} aria-hidden="true" /> Transport opportunities
                </span>
                <h2>Opportunities in {cityName}</h2>
              </div>
              <span className="dash-count">
                {opportunities.counts.total} open
              </span>
            </div>
            <div className="opportunity-stats">
              <div className="opportunity-stat">
                <small>Delivery jobs</small>
                <strong>{opportunities.counts.deliveryJobs}</strong>
              </div>
              <div className="opportunity-stat">
                <small>Grocery errands</small>
                <strong>{opportunities.counts.groceryErrands}</strong>
              </div>
              <div className="opportunity-stat">
                <small>Open delivery earnings</small>
                <strong>{formatNaira(opportunities.potentialEarnings)}</strong>
              </div>
            </div>
            <div className="rider-alert-panel">
              <div className="rider-alert-head">
                <span className="rider-alert-icon">
                  <BellRing size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>Job alerts</strong>
                  <small>
                    {alertsEnabled
                      ? 'Browser alerts are on. New opportunities alert you while this page is open.'
                      : 'Turn on alerts to hear about new transport jobs in your city.'}
                  </small>
                </div>
                {alertsEnabled ? (
                  <button type="button" className="btn btn-ghost" onClick={disableAlerts}>
                    <Bell size={15} aria-hidden="true" /> Turn off alerts
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => void enableAlerts()}>
                    <Bell size={15} aria-hidden="true" /> Enable alerts
                  </button>
                )}
              </div>
              {alertNote && <p className="dash-action-note">{alertNote}</p>}
              {opportunities.alerts.length === 0 ? (
                <p className="dash-action-note">
                  No alerts yet. New transport jobs and grocery errands in {cityName} appear here.
                </p>
              ) : (
                <ul className="rider-alert-list">
                  {opportunities.alerts.slice(0, 5).map((alert) => (
                    <li
                      key={alert.id}
                      className={alert.readAt ? 'rider-alert-read' : 'rider-alert-unread'}
                    >
                      <span className="alert-dot" aria-hidden="true" />
                      <div>
                        <strong>{alert.title}</strong>
                        <small>{alert.message}</small>
                        <small>{formatDate(alert.createdAt)}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {opportunities.unreadCount > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={alertsBusy}
                  onClick={() => void markAlertsRead()}
                >
                  <CheckCheck size={15} aria-hidden="true" />{' '}
                  {alertsBusy ? 'Saving…' : `Mark all read (${opportunities.unreadCount})`}
                </button>
              )}
            </div>
            {opportunities.opportunities.length === 0 ? (
              <div className="dash-empty">
                <h3>No transport opportunities right now.</h3>
                <p>New delivery jobs and grocery errands appear here. Keep this page open.</p>
              </div>
            ) : (
              <div className="opportunity-grid">
                {opportunities.opportunities.map((opportunity) => (
                  <article className="dash-card opportunity-card" key={opportunity.key}>
                    <div className="dash-card-head">
                      <div className="order-card-id">
                        <span
                          className={`status-pill ${opportunity.kind === 'delivery_job' ? 'status-pending' : 'status-paid'}`}
                        >
                          {opportunity.kind === 'delivery_job' ? 'Delivery' : 'Grocery errand'}
                        </span>
                        <span className="order-id">{opportunity.refId}</span>
                        <span className="order-date">{formatDate(opportunity.createdAt)}</span>
                      </div>
                      {opportunity.earnings !== null && (
                        <div className="job-earnings">
                          <small>You earn</small>
                          <strong>{formatNaira(opportunity.earnings)}</strong>
                        </div>
                      )}
                    </div>
                    <div className="dash-card-body">
                      <strong>{opportunity.title}</strong>
                      <p className="opportunity-route">
                        <MapPin size={14} aria-hidden="true" /> {opportunity.summary}
                      </p>
                      {opportunity.collectsCash && (
                        <span className="chip chip-cash">
                          <Banknote size={14} aria-hidden="true" /> Collect{' '}
                          {formatNaira(opportunity.cashAmount)} cash
                        </span>
                      )}
                      <div className="dash-actions">
                        {opportunity.kind === 'delivery_job' ? (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyJobId === opportunity.refId}
                            onClick={() => void acceptJob(opportunity.refId)}
                          >
                            {busyJobId === opportunity.refId ? 'Accepting…' : 'Accept job'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyGroceryId === opportunity.refId}
                            onClick={() => void acceptGrocery(opportunity.refId)}
                          >
                            {busyGroceryId === opportunity.refId ? 'Accepting…' : 'Accept errand'}
                          </button>
                        )}
                        <span className="dash-action-note">Full details show after you accept.</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Ready for pickup</span>
                <h2>New jobs in {cityName}</h2>
              </div>
              <span className="dash-count">
                {jobs.available.length} job{jobs.available.length === 1 ? '' : 's'}
              </span>
            </div>
            {jobs.available.length === 0 ? (
              <div className="dash-empty">
                <h3>No jobs ready right now.</h3>
                <p>New orders appear here after stores mark them ready for pickup. Keep this page open.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {jobs.available.map((job) => (
                  <article className="dash-card job-card" key={job.id}>
                    <div className="dash-card-head">
                      <div className="order-card-id">
                        <span className="order-id">{job.id}</span>
                        <span className="order-date">
                          {formatDate(job.createdAt)} · {job.etaLabel}
                        </span>
                      </div>
                      <div className="job-earnings">
                        <small>You earn</small>
                        <strong>{formatNaira(job.earnings)}</strong>
                      </div>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-chip-row">
                        {job.collectsCash ? (
                          <span className="chip chip-cash">
                            <Banknote size={14} aria-hidden="true" /> Collect{' '}
                            {formatNaira(job.cashAmount)} cash
                          </span>
                        ) : (
                          <span className="chip chip-paid">
                            <CheckCircle2 size={14} aria-hidden="true" /> Paid online
                          </span>
                        )}
                        {job.lines.length > 1 && (
                          <span className="chip chip-soft">{job.lines.length} pickups</span>
                        )}
                      </div>
                      <JobRoute job={job} masked />
                      <div className="dash-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyJobId === job.id}
                          onClick={() => void acceptJob(job.id)}
                        >
                          {busyJobId === job.id ? 'Accepting…' : 'Accept job'}
                        </button>
                        <span className="dash-action-note">Accepting locks the job to you.</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Your active work</span>
                <h2>Deliveries in progress</h2>
              </div>
              <span className="dash-count">{jobs.mine.length} active</span>
            </div>
            {jobs.mine.length === 0 ? (
              <div className="dash-empty">
                <h3>No active deliveries.</h3>
                <p>Accept a job above to start a delivery.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {jobs.mine.map((job) => {
                  const busy = busyJobId === job.id;
                  return (
                    <article className="dash-card job-card job-card-active" key={job.id}>
                      <div className="dash-card-head">
                        <div className="order-card-id">
                          <span className="order-id">{job.id}</span>
                          <span className="order-date">
                            {formatDate(job.createdAt)} · {job.etaLabel}
                          </span>
                        </div>
                        <div className="job-head-right">
                          <span className="status-pill status-pending">{riderJobLabel(job)}</span>
                          <div className="job-earnings">
                            <small>You earn</small>
                            <strong>{formatNaira(job.earnings)}</strong>
                          </div>
                        </div>
                      </div>
                      <div className="dash-card-body">
                        <div className={`job-cash-banner ${job.collectsCash ? 'job-cash-collect' : 'job-cash-paid'}`}>
                          {job.collectsCash ? (
                            <>
                              <Banknote size={16} aria-hidden="true" /> Collect{' '}
                              <strong>{formatNaira(job.cashAmount)}</strong> in cash on delivery. This
                              is a cash order.
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} aria-hidden="true" /> Paid online. Do not
                              collect cash from the customer.
                            </>
                          )}
                        </div>

                        <JobRoute job={job} masked={false} />

                        <div className="job-location-row">
                          <div>
                            <strong>Live location for the customer</strong>
                            <span className="dash-action-note">
                              {locationNote[job.id] ||
                                'Share your location so the customer can see you on the map.'}
                            </span>
                          </div>
                          {sharingJobId === job.id ? (
                            <button type="button" className="btn btn-ghost" onClick={stopSharing}>
                              Stop sharing
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => startSharing(job)}
                            >
                              Share live location
                            </button>
                          )}
                        </div>
                        {locationError[job.id] && (
                          <div className="form-error" role="alert">
                            {locationError[job.id]}
                          </div>
                        )}

                        <div className="dash-customer">
                          <div className="dash-contact-row">
                            <a href={`tel:${job.customer.phone}`} className="dash-contact-link">
                              <Phone size={14} aria-hidden="true" /> {job.customer.fullName} ·{' '}
                              {job.customer.phone}
                            </a>
                          </div>
                          {job.customer.notes && <small>Note: {job.customer.notes}</small>}
                        </div>

                        {job.status === 'rider_assigned' && (
                          <div className="dash-actions">
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() => void advanceJob(job.id, 'picked_up')}
                            >
                              {busy ? 'Saving…' : 'Mark picked up'}
                            </button>
                            <span className="dash-action-note">Tap this when you have the parcel in hand.</span>
                          </div>
                        )}

                        {job.status === 'picked_up' && (
                          <div className="dash-actions">
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() => void advanceJob(job.id, 'on_the_way')}
                            >
                              {busy ? 'Saving…' : 'Start delivery'}
                            </button>
                            <span className="dash-action-note">The customer can see that you have the parcel.</span>
                          </div>
                        )}

                        {job.status === 'on_the_way' && (
                          <div className="delivery-form">
                            <label className="field">
                              <span>Customer&apos;s 4-digit delivery code</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={codes[job.id] ?? ''}
                                onChange={(event) => {
                                  setCodes((prev) => ({
                                    ...prev,
                                    [job.id]: event.target.value.replace(/\D/g, '').slice(0, 4),
                                  }));
                                  setJobErrors((prev) => ({ ...prev, [job.id]: '' }));
                                }}
                                placeholder="Enter code at handover"
                                autoComplete="off"
                              />
                            </label>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busy}
                              onClick={() => void completeJob(job.id)}
                            >
                              {busy ? 'Completing…' : 'Complete delivery'}
                            </button>
                          </div>
                        )}

                        {jobErrors[job.id] && (
                          <div className="form-error" role="alert">
                            {jobErrors[job.id]}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Grocery errands</span>
                <h2>Grocery requests in {cityName}</h2>
              </div>
              <span className="dash-count">
                {groceryRequests.pending.length} waiting
              </span>
            </div>
            {groceryError && (
              <div className="form-error" role="alert">
                {groceryError}
              </div>
            )}
            {groceryRequests.pending.length === 0 ? (
              <div className="dash-empty">
                <h3>No grocery requests right now.</h3>
                <p>
                  When a customer in {cityName} sends a grocery list, it shows here. You can buy
                  the items and bring them to the customer.
                </p>
              </div>
            ) : (
              <div className="vendor-orders">
                {groceryRequests.pending.map((request) => (
                  <article className="dash-card job-card" key={request.id}>
                    <div className="dash-card-head">
                      <div className="order-card-id">
                        <span className="order-id">{request.id}</span>
                        <span className="order-date">{formatDate(request.createdAt)}</span>
                      </div>
                      <span className="status-pill status-pending">Grocery errand</span>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-customer">
                        <strong>{request.customer.fullName}</strong>
                        <div className="dash-contact-row">
                          <a href={`tel:${request.customer.phone}`} className="dash-contact-link">
                            <Phone size={14} aria-hidden="true" /> {request.customer.phone}
                          </a>
                        </div>
                      </div>
                      <ServiceRequestDetailsList request={request} />
                      <div className="dash-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyGroceryId === request.id}
                          onClick={() => void acceptGrocery(request.id)}
                        >
                          {busyGroceryId === request.id ? 'Accepting…' : 'Accept grocery request'}
                        </button>
                        <span className="dash-action-note">
                          Accepting shows the customer your name and number.
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {groceryRequests.mine.length > 0 && (
              <>
                <div className="section-head small-head">
                  <div>
                    <span className="eyebrow">Your errands</span>
                    <h2>Grocery errands in progress</h2>
                  </div>
                  <span className="dash-count">{groceryRequests.mine.length} active</span>
                </div>
                <div className="vendor-orders">
                  {groceryRequests.mine.map((request) => (
                    <article className="dash-card job-card job-card-active" key={request.id}>
                      <div className="dash-card-head">
                        <div className="order-card-id">
                          <span className="order-id">{request.id}</span>
                          <span className="order-date">{formatDate(request.createdAt)}</span>
                        </div>
                        <span className="status-pill status-pending">In progress</span>
                      </div>
                      <div className="dash-card-body">
                        <div className="dash-customer">
                          <strong>{request.customer.fullName}</strong>
                          <div className="dash-contact-row">
                            <a href={`tel:${request.customer.phone}`} className="dash-contact-link">
                              <Phone size={14} aria-hidden="true" /> {request.customer.phone}
                            </a>
                          </div>
                        </div>
                        <ServiceRequestDetailsList request={request} />
                        <div className="dash-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyGroceryId === request.id}
                            onClick={() => void completeGrocery(request.id)}
                          >
                            {busyGroceryId === request.id ? 'Saving…' : 'Mark completed'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Earnings history</span>
                <h2>Your share ledger</h2>
              </div>
            </div>
            {!summary || summary.entries.length === 0 ? (
              <div className="dash-empty">
                <h3>No earnings yet.</h3>
                <p>Complete a delivery and your 85% share appears here.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th className="num-col">Your share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <span className="order-id">{entry.orderId}</span>
                          {entry.note && <small className="table-note">{entry.note}</small>}
                        </td>
                        <td>{formatDate(entry.createdAt)}</td>
                        <td>
                          <span className={`ledger-chip ledger-${entry.status}`}>
                            {LEDGER_LABELS[entry.status]}
                          </span>
                        </td>
                        <td className="num-col">
                          <strong>{formatNaira(entry.amount)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {jobs.completed.length > 0 && (
            <section className="dash-section">
              <div className="section-head small-head">
                <div>
                  <span className="eyebrow">Recent handovers</span>
                  <h2>Completed deliveries</h2>
                </div>
                <span className="dash-count">{jobs.completed.length} shown</span>
              </div>
              <ul className="completed-list">
                {jobs.completed.map((job) => (
                  <li key={job.id}>
                    <div>
                      <span className="order-id">{job.id}</span>
                      <small>
                        Delivered {job.deliveredAt ? formatDate(job.deliveredAt) : formatDate(job.createdAt)} ·{' '}
                        {job.collectsCash ? 'Cash collected' : 'Paid online'}
                      </small>
                    </div>
                    <strong>{formatNaira(job.earnings)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
