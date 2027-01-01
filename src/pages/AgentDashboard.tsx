import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, CheckCircle2, LogOut, RefreshCw } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { PLATFORM_PAYOUT } from '../config';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { CITIES, getCity } from '../data';
import {
  createProperty,
  getAgentProperties,
  getConfig,
  markPropertySold,
  payPropertyFee,
  type AgentPropertiesResponse,
  type PropertyListing,
  type PropertyType,
} from '../lib/api';
import { formatNaira } from '../lib/format';
import {
  PROOF_CONTACTS,
  PROPERTY_FEE,
  PROPERTY_SUCCESS_RATE,
  propertyStatusLabel,
  propertyTypeLabel,
  successFeeLabel,
  verificationStatusLabel,
} from '../lib/realEstate';

const INITIAL_FORM = {
  title: '',
  propertyType: 'house' as PropertyType,
  cityId: 'lagos',
  area: '',
  location: '',
  size: '',
  price: '',
  description: '',
  imageUrl: '',
  proofNote: '',
  proofConfirmed: false,
};

function ProofNotice() {
  return (
    <div className="proof-notice">
      <strong>Pictures and proof are uploaded on FASTFAST.</strong>
      <p>
        After FASTFAST confirms your ₦150,000 service fee, you will upload pictures, proof of
        ownership, your government ID and proof of your real estate business on this platform. For
        payment proof or questions, contact{' '}
        <a href={`tel:${PROOF_CONTACTS.phones[0]}`}>{PROOF_CONTACTS.phones[0]}</a>,{' '}
        <a href={`tel:${PROOF_CONTACTS.phones[1]}`}>{PROOF_CONTACTS.phones[1]}</a> or{' '}
        <a href={`mailto:${PROOF_CONTACTS.email}`}>{PROOF_CONTACTS.email}</a>.
      </p>
    </div>
  );
}

function PropertyCard({
  property,
  paystackReady,
  busy,
  salePrice,
  onSalePrice,
  onPay,
  onMarkSold,
}: {
  property: PropertyListing;
  paystackReady: boolean;
  busy: boolean;
  salePrice: string;
  onSalePrice: (value: string) => void;
  onPay: () => void;
  onMarkSold: () => void;
}) {
  const feePaid = property.feeStatus === 'paid';
  return (
    <article className="dash-card">
      <div className="dash-card-head">
        <div className="order-card-id">
          <span className="order-id">{property.title}</span>
          <span className="order-date">
            {property.id} · {propertyTypeLabel(property.propertyType)} · {getCity(property.cityId).name}
          </span>
        </div>
        <span
          className={`status-pill ${
            property.status === 'active' || property.status === 'sold'
              ? 'status-done'
              : property.status === 'rejected'
                ? 'status-pending'
                : 'status-pending'
          }`}
        >
          {propertyStatusLabel(property.status)}
        </span>
      </div>
      <div className="dash-card-body">
        <div className="dash-meta">
          <span>{formatNaira(property.price)}</span>
          <span>
            <strong>{property.size}</strong>
          </span>
          <span>
            {property.area}, {property.cityName}
          </span>
          <span>{property.location}</span>
          {property.verificationStatus && (
            <span>Verification: {verificationStatusLabel(property.verificationStatus)}</span>
          )}
        </div>
        <p className="form-note">{property.description}</p>
        {property.proofNote && (
          <p className="form-note">
            <strong>Proof stated by agent:</strong> {property.proofNote}
          </p>
        )}

        {property.status === 'rejected' && property.reviewNote && (
          <div className="form-error" role="alert">
            {property.reviewNote}
          </div>
        )}

        {!feePaid && (
          <div className="proof-notice">
            <strong>Service fee: {formatNaira(PROPERTY_FEE)}</strong>
            <p>
              Pay to FASTFAST {PLATFORM_PAYOUT.provider} · {PLATFORM_PAYOUT.accountNumber}. Then send
              your payment proof and proof of business to {PROOF_CONTACTS.phones[0]},{' '}
              {PROOF_CONTACTS.phones[1]} or {PROOF_CONTACTS.email}. Admin will confirm the payment
              and send your listing for review.
            </p>
            {paystackReady && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={onPay}>
                {busy ? 'Opening Paystack…' : `Pay ${formatNaira(PROPERTY_FEE)} with Paystack`}
              </button>
            )}
          </div>
        )}

        {feePaid && property.status === 'pending_review' && (
          <>
            <div className="dash-hint">
              <CheckCircle2 size={15} aria-hidden="true" />{' '}
              {property.verificationStatus === 'submitted'
                ? 'Service fee confirmed and documents submitted. FASTFAST is reviewing your listing.'
                : property.verificationStatus === 'verified'
                  ? 'Service fee confirmed and documents verified. FASTFAST is reviewing your listing.'
                  : 'Service fee confirmed. Upload your pictures and proof to send this listing for review.'}
            </div>
            {property.verificationStatus !== 'submitted' &&
              property.verificationStatus !== 'verified' && (
                <Link
                  to={`/agent/property/${encodeURIComponent(property.id)}/upload`}
                  className="btn btn-primary"
                >
                  Upload pictures and proof
                </Link>
              )}
          </>
        )}

        {property.status === 'active' && (
          <>
            <p className="dash-hint">
              <CheckCircle2 size={15} aria-hidden="true" /> Live on FASTFAST.{' '}
              <Link to={`/property/${encodeURIComponent(property.id)}`} className="text-link">
                View public listing
              </Link>
            </p>
            <div className="dash-actions property-sold-row">
              <label className="field">
                <span>Final sale price</span>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={salePrice}
                  onChange={(event) => onSalePrice(event.target.value)}
                  placeholder={String(property.price)}
                />
              </label>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={onMarkSold}>
                {busy ? 'Saving…' : 'Mark as sold'}
              </button>
            </div>
            <p className="form-note">
              When you mark it sold, a 1% success fee ({formatNaira(Math.round(property.price * PROPERTY_SUCCESS_RATE))}{' '}
              on the asking price) becomes due to FASTFAST.
            </p>
          </>
        )}

        {property.status === 'sold' && (
          <div className="proof-notice">
            <strong>Sold for {formatNaira(property.salePrice || property.price)}</strong>
            <p>
              Success fee (1%): <strong>{formatNaira(property.successFee || 0)}</strong> ·{' '}
              {successFeeLabel(property.successFeeStatus)}
            </p>
            {property.successFeeStatus === 'due' && (
              <p>
                Pay the success fee to FASTFAST {PLATFORM_PAYOUT.provider} ·{' '}
                {PLATFORM_PAYOUT.accountNumber}, then send the payment proof to{' '}
                {PROOF_CONTACTS.phones[0]}, {PROOF_CONTACTS.phones[1]} or {PROOF_CONTACTS.email}.
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function AgentDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<AgentPropertiesResponse | null>(null);
  const [paystackReady, setPaystackReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [salePrices, setSalePrices] = useState<Record<string, string>>({});

  const load = useCallback(async (silent = false) => {
    try {
      const result = await getAgentProperties();
      setData(result);
      setForm((prev) => ({
        ...prev,
        cityId: prev.cityId || result.profile.cityId,
        area: prev.area || result.profile.area,
      }));
      setError('');
    } catch (caught) {
      if (!silent) setError(caught instanceof Error ? caught.message : 'Could not load your properties.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'agent') return;
    void load();
    const timer = window.setInterval(() => void load(true), 20000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => {
        if (active) setPaystackReady(config.paystackConfigured);
      })
      .catch(() => {
        if (active) setPaystackReady(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const fee = searchParams.get('fee');
    if (fee === '1') setMessage('Payment received. Upload your pictures and proof for review.');
    if (fee === '0') setActionError('Payment was not confirmed. Try again or pay to the OPAY account and send proof.');
  }, [searchParams]);

  useEffect(() => {
    if (!data || !user || user.role !== 'agent') return;
    const needsUpload = data.properties.find(
      (property) =>
        property.feeStatus === 'paid' &&
        property.status === 'pending_review' &&
        property.verificationStatus === 'awaiting_documents',
    );
    if (needsUpload) {
      navigate(`/agent/property/${encodeURIComponent(needsUpload.id)}/upload`, { replace: true });
    }
  }, [data, user, navigate]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your agent account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'agent') return <Navigate to={dashboardPath(user.role)} replace />;

  function update(field: keyof typeof form, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setActionError('');
  }

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function createListing(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (form.title.trim().length < 3) next.title = 'Enter a title for the property.';
    if (form.area.trim().length < 2) next.area = 'Enter the area.';
    if (form.location.trim().length < 3) next.location = 'Enter the street or landmark.';
    if (form.size.trim().length < 1) next.size = 'Enter the size, e.g. 4 bedrooms or 500 sqm.';
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 50000) next.price = 'Enter a valid price in naira.';
    if (form.description.trim().length < 10) next.description = 'Write at least 10 characters about the property.';
    if (form.proofNote.trim().length < 3) next.proofNote = 'State the proof you sent to FASTFAST.';
    if (!form.proofConfirmed) next.proofConfirmed = 'Confirm that you sent your proof to FASTFAST.';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setSubmitting(true);
    setActionError('');
    setMessage('');
    try {
      await createProperty({
        title: form.title.trim(),
        propertyType: form.propertyType,
        cityId: form.cityId,
        area: form.area.trim(),
        location: form.location.trim(),
        size: form.size.trim(),
        price,
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim() || undefined,
        proofNote: form.proofNote.trim(),
        proofConfirmed: form.proofConfirmed,
      });
      setForm({
        ...INITIAL_FORM,
        cityId: form.cityId,
        area: form.area,
      });
      setMessage('Listing created. Pay the ₦150,000 service fee to send it for review.');
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not create your listing.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePay(property: PropertyListing) {
    setBusyId(property.id);
    setActionError('');
    setMessage('');
    try {
      const result = await payPropertyFee(property.id);
      window.location.assign(result.authorizationUrl);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not start payment.');
      setBusyId(null);
    }
  }

  async function handleSold(property: PropertyListing) {
    setBusyId(property.id);
    setActionError('');
    setMessage('');
    try {
      const raw = salePrices[property.id];
      const salePrice = raw && raw.trim() ? Number(raw) : property.price;
      if (!Number.isFinite(salePrice) || salePrice <= 0) {
        setActionError('Enter a valid sale price.');
        return;
      }
      const result = await markPropertySold(property.id, salePrice);
      setMessage(
        `Marked sold. Success fee due to FASTFAST: ${formatNaira(result.property.successFee || 0)}.`,
      );
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not mark this property sold.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const profile = data?.profile;
  const agencyName = profile?.agencyName ?? user.agencyName ?? 'Your agency';

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <Building2 size={15} aria-hidden="true" /> Real estate agent dashboard
          </span>
          <h1>{agencyName}</h1>
          <p>
            Advertise houses and land. Pay {formatNaira(PROPERTY_FEE)} per listing. FASTFAST takes a
            1% success fee when a property sells.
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
      {message && <div className="form-success">{message}</div>}

      {loading && !data ? (
        <div className="empty-state">
          <h2>Loading your listings…</h2>
        </div>
      ) : (
        <>
          <div className="dash-info-strip">
            <span>
              <strong>Agency:</strong> {agencyName}
            </span>
            <span>
              <strong>Service area:</strong> {profile?.area ?? user.area ?? '—'},{' '}
              {profile?.cityName ?? user.cityId ?? ''}
            </span>
            <span>
              <strong>Listing fee:</strong> {formatNaira(PROPERTY_FEE)} per property
            </span>
            <span>
              <strong>Success fee:</strong> 1% of sale price when sold
            </span>
          </div>

          <ProofNotice />

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">New listing</span>
                <h2>Add a house or land</h2>
              </div>
            </div>
            <form className="form-card request-form-card" onSubmit={createListing} noValidate>
              <div className="form-grid">
                <label className="field">
                  <span>Title</span>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(event) => update('title', event.target.value)}
                    placeholder="e.g. 4-bedroom duplex in Lekki"
                  />
                  {errors.title && <small className="field-error">{errors.title}</small>}
                </label>
                <label className="field">
                  <span>Property type</span>
                  <select
                    value={form.propertyType}
                    onChange={(event) => update('propertyType', event.target.value as PropertyType)}
                  >
                    <option value="house">House</option>
                    <option value="land">Land</option>
                  </select>
                </label>
                <label className="field">
                  <span>City</span>
                  <select
                    value={form.cityId}
                    onChange={(event) => update('cityId', event.target.value)}
                  >
                    {CITIES.map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Area</span>
                  <input
                    type="text"
                    value={form.area}
                    onChange={(event) => update('area', event.target.value)}
                    placeholder="e.g. Lekki Phase 1"
                  />
                  {errors.area && <small className="field-error">{errors.area}</small>}
                </label>
                <label className="field field-full">
                  <span>Location / address</span>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(event) => update('location', event.target.value)}
                    placeholder="Street, estate or landmark"
                  />
                  {errors.location && <small className="field-error">{errors.location}</small>}
                </label>
                <label className="field">
                  <span>Size</span>
                  <input
                    type="text"
                    value={form.size}
                    onChange={(event) => update('size', event.target.value)}
                    placeholder="e.g. 4 bedrooms or 600 sqm"
                  />
                  {errors.size && <small className="field-error">{errors.size}</small>}
                </label>
                <label className="field">
                  <span>Price in naira</span>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={form.price}
                    onChange={(event) => update('price', event.target.value)}
                    placeholder="e.g. 45000000"
                  />
                  {errors.price && <small className="field-error">{errors.price}</small>}
                </label>
                <label className="field field-full">
                  <span>Photo link (optional)</span>
                  <input
                    type="url"
                    value={form.imageUrl}
                    onChange={(event) => update('imageUrl', event.target.value)}
                    placeholder="https://..."
                  />
                </label>
                <label className="field field-full">
                  <span>Description</span>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(event) => update('description', event.target.value)}
                    placeholder="Describe the house or land, title documents and what makes it good."
                  />
                  {errors.description && <small className="field-error">{errors.description}</small>}
                </label>
                <label className="field field-full">
                  <span>Proof you sent to FASTFAST</span>
                  <input
                    type="text"
                    value={form.proofNote}
                    onChange={(event) => update('proofNote', event.target.value)}
                    placeholder="e.g. C of O, survey plan, ID and CAC certificate sent by email"
                  />
                  {errors.proofNote && <small className="field-error">{errors.proofNote}</small>}
                </label>
              </div>

              <ProofNotice />

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.proofConfirmed}
                  onChange={(event) => update('proofConfirmed', event.target.checked)}
                />
                <span>
                  I will upload true pictures, proof of ownership, my government ID and proof of
                  real estate business after FASTFAST confirms the service fee. I sent payment
                  proof to FASTFAST at {PROOF_CONTACTS.phones[0]}, {PROOF_CONTACTS.phones[1]} or{' '}
                  {PROOF_CONTACTS.email}.
                </span>
              </label>
              {errors.proofConfirmed && <small className="field-error">{errors.proofConfirmed}</small>}

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Creating listing…' : 'Create listing'}
              </button>
              <p className="form-note">
                After you create the listing, pay the {formatNaira(PROPERTY_FEE)} service fee. Once
                FASTFAST confirms it, you will upload pictures and proof. FASTFAST checks every
                document before the listing goes live.
              </p>
            </form>
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Your listings</span>
                <h2>Houses and land you advertise</h2>
              </div>
              <span className="dash-count">
                {data?.properties.length ?? 0} listing{data?.properties.length === 1 ? '' : 's'}
              </span>
            </div>
            {!data || data.properties.length === 0 ? (
              <div className="dash-empty">
                <h3>No listings yet.</h3>
                <p>Use the form above to add your first house or land.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {data.properties.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    paystackReady={paystackReady}
                    busy={busyId === property.id}
                    salePrice={salePrices[property.id] ?? ''}
                    onSalePrice={(value) =>
                      setSalePrices((prev) => ({ ...prev, [property.id]: value }))
                    }
                    onPay={() => void handlePay(property)}
                    onMarkSold={() => void handleSold(property)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
