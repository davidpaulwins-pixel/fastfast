import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, MapPin, Phone, RefreshCw, Wrench } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  createServiceRequest,
  getCustomerRequests,
  getServiceProviders,
  type CreateServiceRequestPayload,
  type ProviderType,
  type ServiceProvider,
  type ServiceRequest,
  type ServiceType,
} from '../lib/api';
import { formatDate } from '../lib/format';
import { SERVICE_TYPES, requestStatusLabel, serviceInfo } from '../lib/services';

const INITIAL_FORM = {
  fullName: '',
  phone: '',
  service: '',
  time: '',
  notes: '',
  vehicle: '',
  address: '',
  problem: 'Faulty car',
  problemDetails: '',
  location: '',
  list: '',
  budget: '',
};

export function Services() {
  const { cityId, city } = useStore();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawType = searchParams.get('type') ?? 'barber';
  const activeType: ServiceType = SERVICE_TYPES.some((item) => item.id === rawType)
    ? (rawType as ServiceType)
    : 'barber';
  const info = serviceInfo(activeType);

  const [providers, setProviders] = useState<ServiceProvider[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ request: ServiceRequest; token: string } | null>(null);
  const [customerRequests, setCustomerRequests] = useState<ServiceRequest[]>([]);
  const [requestsVersion, setRequestsVersion] = useState(0);

  useEffect(() => {
    if (user?.role !== 'customer') return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.fullName,
      phone: prev.phone || user.phone,
    }));
  }, [user]);

  useEffect(() => {
    let active = true;
    setCreated(null);
    setErrors({});
    setSubmitError('');
    if (activeType === 'groceries') {
      setProviders([]);
      setProvidersLoading(false);
      return () => {
        active = false;
      };
    }
    setProvidersLoading(true);
    getServiceProviders(activeType as ProviderType, cityId)
      .then((result) => {
        if (active) setProviders(result.providers);
      })
      .catch(() => {
        if (active) setProviders([]);
      })
      .finally(() => {
        if (active) setProvidersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeType, cityId]);

  const loadCustomerRequests = useCallback(async () => {
    if (user?.role !== 'customer') {
      setCustomerRequests([]);
      return;
    }
    try {
      const result = await getCustomerRequests();
      setCustomerRequests(result.requests);
    } catch {
      setCustomerRequests([]);
    }
  }, [user]);

  useEffect(() => {
    void loadCustomerRequests();
  }, [loadCustomerRequests, requestsVersion]);

  function chooseType(type: ServiceType) {
    setSearchParams(type === 'barber' ? {} : { type }, { replace: true });
  }

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(form.phone.replace(/[\s-]/g, ''))) {
      next.phone = 'Enter a valid Nigerian phone number, e.g. 0803 000 0000.';
    }

    if (['barber', 'hair_salon', 'nail_salon'].includes(activeType)) {
      if (form.service.trim().length < 2) next.service = 'Say what service you want.';
      if (!form.time.trim()) next.time = 'Choose the time you will come in.';
    } else if (activeType === 'car_wash') {
      if (form.vehicle.trim().length < 2) next.vehicle = 'Enter your car make or colour.';
      if (form.address.trim().length < 3) next.address = 'Enter where the car is.';
      if (!form.time.trim()) next.time = 'Choose the time you want the wash.';
    } else if (activeType === 'mechanic') {
      if (form.vehicle.trim().length < 2) next.vehicle = 'Enter your car make or colour.';
      if (form.problemDetails.trim().length < 3) next.problemDetails = 'Describe the problem.';
      if (form.location.trim().length < 3) next.location = 'Enter where the car is.';
    } else {
      if (form.list.trim().length < 3) next.list = 'Write the groceries you need.';
      if (form.address.trim().length < 3) next.address = 'Enter your delivery address.';
      if (form.budget.trim()) {
        const value = Number(form.budget);
        if (!Number.isFinite(value) || value < 0) next.budget = 'Enter a valid budget in naira.';
      }
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    const base = {
      serviceType: activeType,
      cityId,
      fullName: form.fullName.trim(),
      phone: form.phone.replace(/[\s-]/g, ''),
    };
    let payload: CreateServiceRequestPayload;
    if (['barber', 'hair_salon', 'nail_salon'].includes(activeType)) {
      payload = {
        ...base,
        service: form.service.trim(),
        time: form.time.trim(),
        notes: form.notes.trim() || undefined,
      };
    } else if (activeType === 'car_wash') {
      payload = {
        ...base,
        vehicle: form.vehicle.trim(),
        address: form.address.trim(),
        time: form.time.trim(),
        notes: form.notes.trim() || undefined,
      };
    } else if (activeType === 'mechanic') {
      payload = {
        ...base,
        vehicle: form.vehicle.trim(),
        problem: form.problem,
        problemDetails: form.problemDetails.trim(),
        location: form.location.trim(),
        time: form.time.trim() || undefined,
      };
    } else {
      payload = {
        ...base,
        list: form.list.trim(),
        budget: form.budget.trim() || undefined,
        address: form.address.trim(),
        time: form.time.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await createServiceRequest(payload);
      setCreated({ request: result.request, token: result.accessToken });
      setForm((prev) => ({
        ...INITIAL_FORM,
        fullName: prev.fullName,
        phone: prev.phone,
      }));
      setRequestsVersion((value) => value + 1);
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not send your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const servicePlaceholder =
    activeType === 'barber'
      ? 'Haircut, beard trim, dye...'
      : activeType === 'hair_salon'
        ? 'Wash and blow dry, braids, weave, styling...'
        : 'Manicure, pedicure, gel nails, nail art...';

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <Wrench size={15} aria-hidden="true" /> Services near you
        </span>
        <h1>Book a service or send an errand.</h1>
        <p>
          Choose a service in <strong>{city.name}</strong>. Send your name, number and details. A
          nearby shop or rider accepts and contacts you.
        </p>
      </div>

      <div className="service-tabs" role="tablist" aria-label="Service types">
        {SERVICE_TYPES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeType === item.id}
            className={`service-tab ${activeType === item.id ? 'active' : ''}`}
            onClick={() => chooseType(item.id)}
          >
            <span aria-hidden="true">{item.emoji}</span> {item.shortTitle}
          </button>
        ))}
      </div>

      <div className="service-layout">
        <div className="service-main">
          <div className="service-intro" style={{ background: info.tint }}>
            <span className="service-intro-emoji" aria-hidden="true">
              {info.emoji}
            </span>
            <div>
              <h2>{info.title}</h2>
              <p>{info.blurb}</p>
            </div>
          </div>

          {activeType !== 'groceries' && (
            <section className="track-card">
              <div className="section-head small-head">
                <div>
                  <span className="eyebrow">Shops in {city.name}</span>
                  <h2>{info.title}</h2>
                </div>
                <Link to="/register/provider" className="text-link">
                  List your service
                </Link>
              </div>
              {providersLoading ? (
                <p className="form-note">Looking for {info.providerTitle.toLowerCase()} accounts near you…</p>
              ) : providers.length === 0 ? (
                <div className="dash-empty">
                  <h3>No {info.providerTitle.toLowerCase()} has joined in {city.name} yet.</h3>
                  <p>
                    You can still send a request. It stays open for the first shop that joins or
                    accepts it. If you own a shop,{' '}
                    <Link to="/register/provider" className="text-link">
                      create a provider account
                    </Link>
                    .
                  </p>
                </div>
              ) : (
                <div className="provider-grid">
                  {providers.map((provider) => (
                    <article className="provider-card" key={provider.id}>
                      <div className="provider-card-head">
                        <div>
                          <strong>{provider.businessName}</strong>
                          <span>
                            <MapPin size={13} aria-hidden="true" /> {provider.area}, {city.name}
                          </span>
                        </div>
                        <span className="status-pill status-done">Open</span>
                      </div>
                      {provider.description && <p>{provider.description}</p>}
                      {provider.address && <small>{provider.address}</small>}
                      <a href={`tel:${provider.phone}`} className="btn btn-ghost btn-block">
                        <Phone size={15} aria-hidden="true" /> Call {provider.phone}
                      </a>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="form-card request-form-card">
            <div className="card-head">
              <span className="step-num">1</span>
              <div>
                <h2>Send a request</h2>
                <p>
                  {activeType === 'groceries'
                    ? 'A rider in your city will see your list and contact you.'
                    : `${info.providerTitle} accounts in ${city.name} will see your request. The first one to accept will call you.`}
                </p>
              </div>
            </div>

            <form className="auth-form" onSubmit={submit} noValidate>
              <div className="form-grid">
                <label className="field">
                  <span>Your name</span>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(event) => update('fullName', event.target.value)}
                    placeholder="e.g. Amaka Obi"
                    autoComplete="name"
                  />
                  {errors.fullName && <small className="field-error">{errors.fullName}</small>}
                </label>
                <label className="field">
                  <span>Your phone number</span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) => update('phone', event.target.value)}
                    placeholder="0803 000 0000"
                    autoComplete="tel"
                  />
                  {errors.phone && <small className="field-error">{errors.phone}</small>}
                </label>

                {['barber', 'hair_salon', 'nail_salon'].includes(activeType) && (
                  <>
                    <label className="field">
                      <span>Service you want</span>
                      <input
                        type="text"
                        value={form.service}
                        onChange={(event) => update('service', event.target.value)}
                        placeholder={servicePlaceholder}
                      />
                      {errors.service && <small className="field-error">{errors.service}</small>}
                    </label>
                    <label className="field">
                      <span>Time you will come in</span>
                      <input
                        type="datetime-local"
                        value={form.time}
                        onChange={(event) => update('time', event.target.value)}
                      />
                      {errors.time && <small className="field-error">{errors.time}</small>}
                    </label>
                    <label className="field field-full">
                      <span>Note (optional)</span>
                      <input
                        type="text"
                        value={form.notes}
                        onChange={(event) => update('notes', event.target.value)}
                        placeholder="Anything the shop should know"
                      />
                    </label>
                  </>
                )}

                {activeType === 'car_wash' && (
                  <>
                    <label className="field">
                      <span>Your car</span>
                      <input
                        type="text"
                        value={form.vehicle}
                        onChange={(event) => update('vehicle', event.target.value)}
                        placeholder="e.g. Toyota Corolla, black"
                      />
                      {errors.vehicle && <small className="field-error">{errors.vehicle}</small>}
                    </label>
                    <label className="field">
                      <span>Time you want the wash</span>
                      <input
                        type="datetime-local"
                        value={form.time}
                        onChange={(event) => update('time', event.target.value)}
                      />
                      {errors.time && <small className="field-error">{errors.time}</small>}
                    </label>
                    <label className="field field-full">
                      <span>Where is the car?</span>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(event) => update('address', event.target.value)}
                        placeholder="Street, area or landmark"
                      />
                      {errors.address && <small className="field-error">{errors.address}</small>}
                    </label>
                    <label className="field field-full">
                      <span>Note (optional)</span>
                      <input
                        type="text"
                        value={form.notes}
                        onChange={(event) => update('notes', event.target.value)}
                        placeholder="e.g. Inside wash only, or full wash"
                      />
                    </label>
                  </>
                )}

                {activeType === 'mechanic' && (
                  <>
                    <label className="field">
                      <span>Your car</span>
                      <input
                        type="text"
                        value={form.vehicle}
                        onChange={(event) => update('vehicle', event.target.value)}
                        placeholder="e.g. Honda Accord, silver"
                      />
                      {errors.vehicle && <small className="field-error">{errors.vehicle}</small>}
                    </label>
                    <label className="field">
                      <span>What do you need?</span>
                      <select
                        value={form.problem}
                        onChange={(event) => update('problem', event.target.value)}
                      >
                        <option>Faulty car</option>
                        <option>Flat tire</option>
                        <option>Gas fill up</option>
                        <option>Other</option>
                      </select>
                    </label>
                    <label className="field field-full">
                      <span>Describe the problem</span>
                      <textarea
                        value={form.problemDetails}
                        onChange={(event) => update('problemDetails', event.target.value)}
                        placeholder="e.g. The car will not start, or the front tire is flat."
                        rows={3}
                      />
                      {errors.problemDetails && (
                        <small className="field-error">{errors.problemDetails}</small>
                      )}
                    </label>
                    <label className="field">
                      <span>Where is the car?</span>
                      <input
                        type="text"
                        value={form.location}
                        onChange={(event) => update('location', event.target.value)}
                        placeholder="Street, area or landmark"
                      />
                      {errors.location && <small className="field-error">{errors.location}</small>}
                    </label>
                    <label className="field">
                      <span>When do you need help? (optional)</span>
                      <input
                        type="datetime-local"
                        value={form.time}
                        onChange={(event) => update('time', event.target.value)}
                      />
                    </label>
                  </>
                )}

                {activeType === 'groceries' && (
                  <>
                    <label className="field field-full">
                      <span>Grocery list</span>
                      <textarea
                        value={form.list}
                        onChange={(event) => update('list', event.target.value)}
                        placeholder="e.g. 5kg rice, beans, tomatoes, pepper, eggs, bread, milk"
                        rows={4}
                      />
                      {errors.list && <small className="field-error">{errors.list}</small>}
                    </label>
                    <label className="field">
                      <span>Budget in naira (optional)</span>
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={form.budget}
                        onChange={(event) => update('budget', event.target.value)}
                        placeholder="e.g. 15000"
                      />
                      {errors.budget && <small className="field-error">{errors.budget}</small>}
                    </label>
                    <label className="field">
                      <span>When do you need it? (optional)</span>
                      <input
                        type="datetime-local"
                        value={form.time}
                        onChange={(event) => update('time', event.target.value)}
                      />
                    </label>
                    <label className="field field-full">
                      <span>Delivery address</span>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(event) => update('address', event.target.value)}
                        placeholder="Street, area and landmark"
                      />
                      {errors.address && <small className="field-error">{errors.address}</small>}
                    </label>
                    <label className="field field-full">
                      <span>Note for the rider (optional)</span>
                      <input
                        type="text"
                        value={form.notes}
                        onChange={(event) => update('notes', event.target.value)}
                        placeholder="e.g. Buy fresh tomatoes from the market"
                      />
                    </label>
                  </>
                )}
              </div>

              {submitError && (
                <div className="form-error" role="alert">
                  {submitError}
                </div>
              )}
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send request'} {!submitting && <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </form>
          </section>
        </div>

        <aside className="service-side">
          {created && (
            <section className="track-card service-success" role="status">
              <span className="eyebrow">
                <CheckCircle2 size={15} aria-hidden="true" /> Request sent
              </span>
              <h2>Your request is open.</h2>
              <p>
                {created.request.serviceType === 'groceries'
                  ? `Riders in ${created.request.cityName} can now see your grocery list. The first rider to accept will call you.`
                  : `${serviceInfo(created.request.serviceType).providerTitle} accounts in ${created.request.cityName} can see your request. The first one to accept will call you.`}
              </p>
              <p className="form-note">
                Request ID: <strong>{created.request.id}</strong>
              </p>
              <Link
                to={`/request/${encodeURIComponent(created.request.id)}?t=${encodeURIComponent(created.token)}`}
                className="btn btn-primary btn-block"
              >
                Track this request
              </Link>
              <p className="form-note">Save the tracking page link. It shows the shop contact when accepted.</p>
            </section>
          )}

          <section className="track-card service-side-card">
            <span className="eyebrow">How it works</span>
            <h2>No stress. We connect you.</h2>
            <ol className="service-steps">
              <li>Send your name, number and details.</li>
              <li>Nearby shops or riders see the request.</li>
              <li>The first one to accept calls you.</li>
              <li>You agree on the time and price. You pay them directly.</li>
            </ol>
            <p className="form-note">
              For groceries,{' '}
              <Link to="/market?category=groceries" className="text-link">
                you can also shop groceries in the market
              </Link>
              .
            </p>
          </section>

          {user?.role === 'customer' && customerRequests.length > 0 && (
            <section className="track-card service-side-card">
              <div className="section-head small-head">
                <div>
                  <span className="eyebrow">Your requests</span>
                  <h2>Recent requests</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRequestsVersion((value) => value + 1)}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                </button>
              </div>
              <ul className="customer-request-list">
                {customerRequests.slice(0, 8).map((request) => (
                  <li key={request.id}>
                    <Link to={`/request/${encodeURIComponent(request.id)}`}>
                      <div>
                        <strong>
                          {serviceInfo(request.serviceType).shortTitle} · {request.id}
                        </strong>
                        <small>{formatDate(request.createdAt)}</small>
                      </div>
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
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
