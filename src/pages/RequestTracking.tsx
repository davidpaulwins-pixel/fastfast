import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock, MapPin, Phone, User } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ServiceRequestDetailsList } from '../components/ServiceRequestDetailsList';
import { ApiError, getServiceRequest, type ServiceRequest } from '../lib/api';
import { formatDate, initials } from '../lib/format';
import { requestStatusLabel, serviceInfo } from '../lib/services';

export function RequestTracking() {
  const { requestId } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t') ?? '';
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRequest = useCallback(
    async (silent = false) => {
      if (!requestId) {
        setLoading(false);
        setError('This request link is not valid.');
        return;
      }
      try {
        const result = await getServiceRequest(requestId, token || undefined);
        setRequest(result.request);
        setError('');
      } catch (caught) {
        if (!silent) {
          setError(
            caught instanceof ApiError ? caught.message : 'Could not load this request from the server.',
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [requestId, token],
  );

  useEffect(() => {
    void loadRequest();
    const timer = window.setInterval(() => void loadRequest(true), 8000);
    return () => window.clearInterval(timer);
  }, [loadRequest]);

  if (loading && !request) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your request…</h2>
          <p>Getting the latest status from the FASTFAST server.</p>
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Request not found.</h2>
          <p>{error || 'Open the tracking link from the services page.'}</p>
          <div className="empty-actions">
            <Link to="/services" className="btn btn-primary">
              Go to services
            </Link>
            <Link to="/" className="btn btn-ghost">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const info = serviceInfo(request.serviceType);
  const steps = [
    {
      title: 'Request sent',
      desc: `Your request is with ${info.providerTitle.toLowerCase()} accounts in ${request.cityName}.`,
    },
    {
      title: 'Accepted',
      desc: 'A shop or rider accepted. Their contact shows below.',
    },
    {
      title: 'Completed',
      desc: 'The service or errand is done.',
    },
  ];
  const currentIndex =
    request.status === 'completed' ? 2 : request.status === 'accepted' ? 1 : 0;

  return (
    <div className="container page">
      <Link to={`/services?type=${request.serviceType}`} className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to {info.shortTitle}
      </Link>

      <div className="track-hero">
        <div>
          <span
            className={`status-pill ${
              request.status === 'completed'
                ? 'status-done'
                : request.status === 'pending'
                  ? 'status-pending'
                  : ''
            }`}
          >
            {requestStatusLabel(request.status)}
          </span>
          <h1>{info.title}</h1>
          <p>
            Request <strong>{request.id}</strong> · {formatDate(request.createdAt)} · {request.cityName}
          </p>
        </div>
        <div className="eta-card">
          <span className="eta-icon">
            <Clock size={21} aria-hidden="true" />
          </span>
          <div>
            <small>Status</small>
            <strong>{requestStatusLabel(request.status)}</strong>
            <span>{request.cityName}</span>
          </div>
        </div>
      </div>

      <div className="track-grid">
        <div className="track-main">
          <section className="track-card timeline-card">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Live progress</span>
                <h2>What happens next?</h2>
              </div>
              <span className="live-chip">Updates by itself</span>
            </div>
            <ol className="timeline">
              {steps.map((step, index) => {
                const done = index < currentIndex || (request.status === 'completed' && index === currentIndex);
                const current = !done && index === currentIndex && request.status !== 'completed';
                const stateClass = done ? 'done' : current ? 'current' : 'upcoming';
                return (
                  <li
                    key={step.title}
                    className={`timeline-step ${stateClass}`}
                    aria-current={current ? 'step' : undefined}
                  >
                    <span className="timeline-dot" aria-hidden="true">
                      {done ? <Check size={15} /> : index + 1}
                    </span>
                    <div>
                      <strong>{step.title}</strong>
                      <p>{step.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {request.provider ? (
            <section className="track-card rider-card">
              <div className="rider-avatar" aria-hidden="true">
                {initials(request.provider.businessName || request.provider.name)}
              </div>
              <div className="rider-info">
                <span className="eyebrow">
                  {request.provider.kind === 'rider' ? 'Your rider' : 'Accepted by'}
                </span>
                <h2>{request.provider.businessName || request.provider.name}</h2>
                <div className="rider-meta">
                  {request.provider.businessName && <span>{request.provider.name}</span>}
                  <a href={`tel:${request.provider.phone}`} className="dash-contact-link">
                    <Phone size={15} aria-hidden="true" /> {request.provider.phone}
                  </a>
                  {request.provider.area && (
                    <span>
                      <MapPin size={15} aria-hidden="true" /> {request.provider.area}
                    </span>
                  )}
                  {request.provider.bike && (
                    <span>
                      <User size={15} aria-hidden="true" /> {request.provider.bike}
                    </span>
                  )}
                </div>
                {request.provider.address && (
                  <p className="form-note">Address: {request.provider.address}</p>
                )}
              </div>
            </section>
          ) : (
            <section className="track-card rider-card rider-card-waiting">
              <div className="rider-avatar" aria-hidden="true">
                {info.emoji}
              </div>
              <div className="rider-info">
                <span className="eyebrow">Waiting</span>
                <h2>No one has accepted yet.</h2>
                <p>
                  {info.providerTitle} accounts in {request.cityName} can see your request. The
                  first one to accept will show their contact here. This page updates by itself.
                </p>
              </div>
            </section>
          )}

          <section className="track-card">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Request details</span>
                <h2>{info.shortTitle}</h2>
              </div>
            </div>
            <div className="dash-customer">
              <strong>
                {request.customer.fullName} · {request.customer.phone}
              </strong>
            </div>
            <ServiceRequestDetailsList request={request} />
          </section>

          <div className="track-actions">
            <Link to="/services" className="btn btn-ghost">
              <ArrowLeft size={17} aria-hidden="true" /> All services
            </Link>
            <Link to="/market" className="btn btn-primary">
              Explore the market
            </Link>
          </div>
        </div>

        <aside className="track-side">
          <section className="track-card receipt-card">
            <span className="eyebrow">Good to know</span>
            <h2>Payment</h2>
            <p className="form-note">
              FASTFAST does not take payment for service requests. You and the shop or rider agree
              on the price when you speak. Pay them directly.
            </p>
            {request.status === 'completed' && request.completedAt && (
              <p className="form-note">Completed on {formatDate(request.completedAt)}.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
