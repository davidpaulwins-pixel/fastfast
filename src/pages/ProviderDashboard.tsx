import { useCallback, useEffect, useState } from 'react';
import { BriefcaseBusiness, CheckCircle2, Clock, LogOut, Phone, RefreshCw } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ServiceRequestDetailsList } from '../components/ServiceRequestDetailsList';
import { dashboardPath, useAuth } from '../context/AuthContext';
import {
  acceptProviderRequest,
  completeProviderRequest,
  getProviderRequests,
  type ProviderRequests,
  type ServiceRequest,
} from '../lib/api';
import { formatDate } from '../lib/format';
import { requestStatusLabel, serviceLabel } from '../lib/services';

function RequestCard({
  request,
  actionLabel,
  busy,
  onAction,
  showContact,
}: {
  request: ServiceRequest;
  actionLabel: string;
  busy: boolean;
  onAction: () => void;
  showContact: boolean;
}) {
  return (
    <article className="dash-card">
      <div className="dash-card-head">
        <div className="order-card-id">
          <span className="order-id">{request.id}</span>
          <span className="order-date">
            {formatDate(request.createdAt)} · {request.cityName}
          </span>
        </div>
        <span
          className={`status-pill ${
            request.status === 'pending'
              ? 'status-pending'
              : request.status === 'completed'
                ? 'status-done'
                : ''
          }`}
        >
          {requestStatusLabel(request.status)}
        </span>
      </div>
      <div className="dash-card-body">
        <div className="dash-customer">
          <strong>
            {request.customer.fullName} · {serviceLabel(request.serviceType)}
          </strong>
          {showContact && (
            <div className="dash-contact-row">
              <a href={`tel:${request.customer.phone}`} className="dash-contact-link">
                <Phone size={14} aria-hidden="true" /> {request.customer.phone}
              </a>
            </div>
          )}
        </div>
        <ServiceRequestDetailsList request={request} />
        {actionLabel && (
          <div className="dash-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={onAction}>
              {busy ? 'Saving…' : actionLabel}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export function ProviderDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<ProviderRequests | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const result = await getProviderRequests();
      setData(result);
      setError('');
    } catch (caught) {
      if (!silent) {
        setError(caught instanceof Error ? caught.message : 'Could not load your provider data.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'provider') return;
    void load();
    const timer = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your provider account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'provider') return <Navigate to={dashboardPath(user.role)} replace />;

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function accept(requestId: string) {
    setBusyId(requestId);
    setActionError('');
    try {
      await acceptProviderRequest(requestId);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not accept this request.');
    } finally {
      setBusyId(null);
    }
  }

  async function complete(requestId: string) {
    setBusyId(requestId);
    setActionError('');
    try {
      await completeProviderRequest(requestId);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not complete this request.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const profile = data?.profile;
  const businessName = profile?.businessName ?? user.businessName ?? 'Your service';
  const serviceType = profile?.serviceType ?? user.serviceType ?? 'barber';
  const cityName = profile?.cityName ?? user.cityId ?? 'your city';

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <BriefcaseBusiness size={15} aria-hidden="true" /> Provider dashboard
          </span>
          <h1>{businessName}</h1>
          <p>
            {serviceLabel(serviceType)} · {cityName}. Accept customer requests in your city and call
            them.
          </p>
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

      {loading && !data ? (
        <div className="empty-state">
          <h2>Loading requests…</h2>
        </div>
      ) : (
        <>
          <div className="dash-info-strip">
            <span>
              <strong>Shop:</strong> {businessName}
            </span>
            <span>
              <strong>Service:</strong> {serviceLabel(serviceType)}
            </span>
            <span>
              <strong>Area:</strong> {profile?.area ?? user.area ?? cityName}
            </span>
            <span className="dash-info-note">
              Keep this page open. New requests in {cityName} appear here by themselves.
            </span>
          </div>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">New requests</span>
                <h2>Customers waiting in {cityName}</h2>
              </div>
              <span className="dash-count">
                {data?.pending.length ?? 0} waiting
              </span>
            </div>
            {!data || data.pending.length === 0 ? (
              <div className="dash-empty">
                <h3>No new requests right now.</h3>
                <p>
                  When a customer in {cityName} sends a {serviceLabel(serviceType).toLowerCase()}{' '}
                  request, it shows here.
                </p>
              </div>
            ) : (
              <div className="vendor-orders">
                {data.pending.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    actionLabel="Accept request"
                    busy={busyId === request.id}
                    onAction={() => void accept(request.id)}
                    showContact
                  />
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Accepted</span>
                <h2>Your active requests</h2>
              </div>
              <span className="dash-count">{data?.mine.length ?? 0} active</span>
            </div>
            {!data || data.mine.length === 0 ? (
              <div className="dash-empty">
                <h3>No active requests.</h3>
                <p>Accept a request above. The customer will see your shop name and number.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {data.mine.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    actionLabel="Mark completed"
                    busy={busyId === request.id}
                    onAction={() => void complete(request.id)}
                    showContact
                  />
                ))}
              </div>
            )}
          </section>

          {data && data.completed.length > 0 && (
            <section className="dash-section">
              <div className="section-head small-head">
                <div>
                  <span className="eyebrow">
                    <CheckCircle2 size={15} aria-hidden="true" /> Done
                  </span>
                  <h2>Completed requests</h2>
                </div>
                <span className="dash-count">{data.completed.length} shown</span>
              </div>
              <ul className="completed-list">
                {data.completed.map((request) => (
                  <li key={request.id}>
                    <div>
                      <span className="order-id">{request.id}</span>
                      <small>
                        <Clock size={12} aria-hidden="true" /> {request.customer.fullName} ·{' '}
                        {request.completedAt ? formatDate(request.completedAt) : formatDate(request.createdAt)}
                      </small>
                    </div>
                    <span className="status-pill status-done">Completed</span>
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
