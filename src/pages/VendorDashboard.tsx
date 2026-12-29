import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Bike,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  Store,
  Wallet,
} from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { getCity } from '../data';
import {
  getVendorOrders,
  getVendorSummary,
  updateVendorOrderStatus,
  type LedgerEntry,
  type VendorOrder,
  type VendorSummary,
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

function vendorOrderLabel(order: VendorOrder): string {
  if (order.status === 'delivered') return 'Delivered';
  if (order.status === 'rider_assigned') return 'Rider assigned';
  if (order.status === 'picked_up' || order.status === 'on_the_way') return 'With rider';
  if (order.storeStatus === 'new') return 'New order';
  if (order.storeStatus === 'preparing') return 'Preparing';
  return 'Waiting for rider';
}

export function VendorDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [summary, setSummary] = useState<VendorSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const [ordersResult, summaryResult] = await Promise.all([getVendorOrders(), getVendorSummary()]);
      setOrders(ordersResult.orders);
      setSummary(summaryResult);
      setError('');
    } catch (caught) {
      if (!silent) {
        setError(caught instanceof Error ? caught.message : 'Could not load your vendor data.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'vendor') return;
    void load();
    const timer = window.setInterval(() => void load(true), 20000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your vendor account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'vendor') return <Navigate to={dashboardPath(user.role)} replace />;

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function updateStatus(orderId: string, status: 'preparing' | 'ready') {
    setBusyId(orderId);
    setActionError('');
    try {
      await updateVendorOrderStatus(orderId, status);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this order.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const balance = summary?.balance ?? { available: 0, processing: 0, paid: 0, manual: 0 };
  const profile = summary?.profile;
  const storeName = profile?.storeName ?? user.storeName ?? 'Your store';

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <Store size={15} aria-hidden="true" /> Vendor dashboard
          </span>
          <h1>{storeName}</h1>
          <p>Manage your orders and follow your earnings. New paid orders appear here.</p>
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
          <h2>Loading orders and earnings…</h2>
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
              <span>Online paid orders after delivery</span>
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
              <span>Cash orders are settled outside Paystack</span>
            </div>
          </div>

          <div className="dash-info-strip">
            <span>
              <strong>Payout account:</strong>{' '}
              {profile ? `${profile.bankName} ···· ${profile.accountLast4}` : `···· ${user.accountLast4 ?? '----'}`}
            </span>
            <span>
              <strong>Store:</strong> {storeName}
              {profile?.cityId ? ` · ${getCity(profile.cityId).name}` : ''}
            </span>
            <span className="dash-info-note">
              Payouts go out through Paystack after delivery. Cash orders are settled outside
              Paystack.
            </span>
          </div>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Your store orders</span>
                <h2>Orders to fulfil</h2>
              </div>
              <span className="dash-count">
                {orders.length} order{orders.length === 1 ? '' : 's'}
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="dash-empty">
                <h3>No paid orders yet.</h3>
                <p>
                  Paid online orders and cash orders appear here as soon as a customer checks out.
                  Keep this page open; it refreshes by itself.
                </p>
              </div>
            ) : (
              <div className="vendor-orders">
                {orders.map((order) => {
                  const delivered = order.status === 'delivered';
                  const isNew = order.storeStatus === 'new' && !delivered;
                  const canUpdate = order.status === 'awaiting_vendor' || order.status === 'preparing';
                  return (
                    <article className="dash-card" key={order.id}>
                      <div className="dash-card-head">
                        <div className="order-card-id">
                          <span className="order-id">{order.id}</span>
                          <span className="order-date">{formatDate(order.createdAt)}</span>
                        </div>
                        <div className="dash-chip-row">
                          {order.paymentMethod === 'cod' && (
                            <span className="chip chip-soft">Cash on delivery</span>
                          )}
                          <span
                            className={`status-pill ${delivered ? 'status-done' : isNew ? 'status-pending' : ''}`}
                          >
                            {vendorOrderLabel(order)}
                          </span>
                        </div>
                      </div>

                      <div className="dash-card-body">
                        <div className="dash-customer">
                          <strong>
                            {order.customer.fullName} · {getCity(order.cityId).name}
                          </strong>
                          <div className="dash-contact-row">
                            <a href={`tel:${order.customer.phone}`} className="dash-contact-link">
                              <Phone size={14} aria-hidden="true" /> {order.customer.phone}
                            </a>
                            {order.customer.address && (
                              <span className="dash-address">
                                <MapPin size={14} aria-hidden="true" /> {order.customer.address},{' '}
                                {order.customer.area}
                                {order.customer.landmark ? ` · ${order.customer.landmark}` : ''}
                              </span>
                            )}
                          </div>
                          {order.customer.notes && <small>Note: {order.customer.notes}</small>}
                        </div>

                        <div className="dash-lines">
                          {order.lines.map((line) => (
                            <div className="dash-line" key={line.id}>
                              <span>
                                {line.qty} × {line.name}
                              </span>
                              <strong>{formatNaira(line.price * line.qty)}</strong>
                            </div>
                          ))}
                        </div>

                        <div className="dash-earning-row">
                          <span>
                            Your share <small>(82% of your items)</small>
                          </span>
                          <strong>{formatNaira(order.producerShare)}</strong>
                        </div>

                        <div className="dash-meta">
                          <span>
                            Payment:{' '}
                            {order.paymentStatus === 'paid' ? 'Paid online via Paystack' : 'Cash on delivery'}
                          </span>
                          <span>Order total: {formatNaira(order.orderTotal)}</span>
                          <span>Rider needed for: {order.etaLabel}</span>
                        </div>

                        {order.rider && (
                          <p className="dash-hint">
                            <Bike size={15} aria-hidden="true" /> Rider: {order.rider.name} ·{' '}
                            {order.rider.bike} · {order.rider.phone}
                          </p>
                        )}

                        {canUpdate ? (
                          <div className="dash-actions">
                            {order.storeStatus === 'new' && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busyId === order.id}
                                onClick={() => void updateStatus(order.id, 'preparing')}
                              >
                                {busyId === order.id ? 'Saving…' : 'Start preparing'}
                              </button>
                            )}
                            {order.storeStatus === 'preparing' && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busyId === order.id}
                                onClick={() => void updateStatus(order.id, 'ready')}
                              >
                                {busyId === order.id ? 'Saving…' : 'Mark ready for pickup'}
                              </button>
                            )}
                            {order.storeStatus === 'ready' && (
                              <span className="dash-action-note">
                                Ready for pickup. Waiting for a rider to accept the job.
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="dash-action-note">
                            {order.status === 'delivered'
                              ? 'Delivered. This order is complete.'
                              : order.status === 'ready_for_pickup'
                                ? 'Ready for pickup. Waiting for a rider to accept the job.'
                                : 'A rider is handling this order. No action is needed.'}
                          </p>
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
                <p>Your share appears here when an order is delivered.</p>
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
        </>
      )}
    </div>
  );
}
