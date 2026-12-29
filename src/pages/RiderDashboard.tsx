import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Bike,
  CheckCircle2,
  Clock,
  LogOut,
  Phone,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { STORE_MAP } from '../data';
import {
  acceptRiderJob,
  deliverRiderJob,
  getRiderJobs,
  getRiderSummary,
  updateRiderJobStatus,
  type LedgerEntry,
  type RiderJob,
  type RiderJobs,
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
  const [summary, setSummary] = useState<RiderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [jobErrors, setJobErrors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const [jobsResult, summaryResult] = await Promise.all([getRiderJobs(), getRiderSummary()]);
      setJobs(jobsResult);
      setSummary(summaryResult);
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
    const timer = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(timer);
  }, [user, load]);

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
