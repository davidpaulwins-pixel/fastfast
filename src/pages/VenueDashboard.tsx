import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, LogOut, RefreshCw, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import {
  createVenueListing,
  getVenueDashboard,
  submitVenueDocuments,
  uploadVenueDocument,
  venueBookingAction,
  type VenueBooking,
  type VenueDashboardResponse,
  type VenueDocumentKind,
  type VenueType,
} from '../lib/api';
import { formatDate, formatNaira } from '../lib/format';
import {
  VENUE_DOCUMENT_SECTIONS,
  VENUE_TYPES,
  venueBookingStatusLabel,
  venueEventLabel,
  venueStatusLabel,
  venueTypeLabel,
  venueVerificationLabel,
} from '../lib/community';
import { fileMimeType, readFileAsDataUrl, validateUploadFile } from '../lib/upload';

const EMPTY_LISTING = {
  name: '',
  venueType: 'event_hall' as VenueType,
  cityId: 'lagos',
  area: '',
  location: '',
  capacity: '50',
  pricePerDay: '',
  description: '',
};

export function VenueDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<VenueDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [submittingDocs, setSubmittingDocs] = useState(false);
  const [docFiles, setDocFiles] = useState<Partial<Record<VenueDocumentKind, File>>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState(EMPTY_LISTING);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const result = await getVenueDashboard();
      setData(result);
      setForm((prev) => ({
        ...prev,
        cityId: prev.cityId || result.profile.cityId,
        area: prev.area || result.profile.area,
      }));
      setError('');
    } catch (caught) {
      if (!silent) setError(caught instanceof Error ? caught.message : 'Could not load your venue account.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'venue') return;
    void load();
  }, [user, load]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your venue account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'venue') return <Navigate to="/" replace />;
  if (loading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your venue account…</h2>
        </div>
      </div>
    );
  }

  const verificationStatus = data?.profile.verificationStatus || 'awaiting_documents';
  const canUploadDocs = verificationStatus === 'awaiting_documents' || verificationStatus === 'rejected';
  const documents = data?.documents || [];
  const allDocsUploaded = VENUE_DOCUMENT_SECTIONS.every((section) =>
    documents.some((doc) => doc.kind === section.kind),
  );

  function updateListing(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function handleDocumentUpload(kind: VenueDocumentKind, file: File | null) {
    if (!file) return;
    setActionError('');
    setMessage('');
    const invalid = validateUploadFile(file, true);
    if (invalid) {
      setActionError(`${file.name}: ${invalid}`);
      return;
    }
    setBusyKey(`doc-${kind}`);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await uploadVenueDocument({
        kind,
        fileName: file.name,
        mimeType: fileMimeType(file),
        dataBase64: dataUrl,
      });
      setDocFiles((prev) => ({ ...prev, [kind]: undefined }));
      setMessage('Document uploaded. Submit all documents for FASTFAST review when ready.');
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not upload this document.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSubmitDocuments() {
    setActionError('');
    setMessage('');
    setSubmittingDocs(true);
    try {
      await submitVenueDocuments();
      setMessage('Verification documents submitted. FASTFAST will check them.');
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not submit documents.');
    } finally {
      setSubmittingDocs(false);
    }
  }

  async function handleCreateListing(event: FormEvent) {
    event.preventDefault();
    setActionError('');
    setMessage('');
    if (imageFile) {
      const invalid = validateUploadFile(imageFile, false);
      if (invalid) {
        setActionError(`Venue picture: ${invalid}`);
        return;
      }
    }
    setCreating(true);
    try {
      let image: { fileName: string; mimeType: string; dataBase64: string } | undefined;
      if (imageFile) {
        image = {
          fileName: imageFile.name,
          mimeType: fileMimeType(imageFile),
          dataBase64: await readFileAsDataUrl(imageFile),
        };
      }
      await createVenueListing({
        name: form.name.trim(),
        venueType: form.venueType,
        cityId: form.cityId,
        area: form.area.trim(),
        location: form.location.trim(),
        capacity: Number(form.capacity),
        pricePerDay: Number(form.pricePerDay),
        description: form.description.trim(),
        image,
      });
      setMessage('Venue sent for FASTFAST review. It goes live after the owner and building are verified.');
      setForm({ ...EMPTY_LISTING, cityId: form.cityId, area: form.area });
      setImageFile(null);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not create this venue listing.');
    } finally {
      setCreating(false);
    }
  }

  async function handleBooking(booking: VenueBooking, action: 'accept' | 'decline' | 'complete') {
    setBusyKey(booking.id);
    setActionError('');
    setMessage('');
    try {
      await venueBookingAction(booking.id, action);
      setMessage(
        action === 'accept'
          ? 'Booking accepted. Call the buyer to agree on the details.'
          : action === 'decline'
            ? 'Booking declined.'
            : 'Booking marked completed.',
      );
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this booking.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <Building2 size={15} aria-hidden="true" /> Building owner dashboard
          </span>
          <h1>{data?.profile.businessName || user.businessName || 'Your venue'}</h1>
          <p>
            Verify your identity and building, then list your hall or party place for users to book.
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

      {error && <div className="form-error">{error}</div>}
      {actionError && <div className="form-error">{actionError}</div>}
      {message && <div className="form-success">{message}</div>}

      <div className="dash-info-strip">
        <span>
          <strong>Building:</strong> {data?.profile.businessName}
        </span>
        <span>
          <strong>Location:</strong> {data?.profile.address}, {data?.profile.area},{' '}
          {data?.profile.cityName}
        </span>
        <span>
          <strong>Verification:</strong> {venueVerificationLabel(verificationStatus)}
        </span>
      </div>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">Verification</span>
            <h2>Owner ID and building proof</h2>
          </div>
          <span
            className={`status-pill ${
              verificationStatus === 'verified' ? 'status-done' : 'status-pending'
            }`}
          >
            {venueVerificationLabel(verificationStatus)}
          </span>
        </div>
        <div className="proof-notice">
          <strong>Every building owner must be verified.</strong>
          <p>
            Upload your own government ID, proof that you own the building or land (or a valid
            lease), and business proof. JPG, PNG, WEBP or PDF. 2 MB or less each. Your files are
            private. Only FASTFAST admin can see them.
          </p>
          {data?.profile.reviewNote && <p>Review note: {data.profile.reviewNote}</p>}
        </div>
        {VENUE_DOCUMENT_SECTIONS.map((section) => {
          const doc = documents.find((item) => item.kind === section.kind);
          return (
            <div className="dash-card upload-section" key={section.kind}>
              <div className="dash-card-head">
                <div className="order-card-id">
                  <span className="order-id">{section.title}</span>
                  <span className="order-date">{doc ? doc.fileName : 'Required'}</span>
                </div>
                <span className={`status-pill ${doc ? 'status-done' : 'status-pending'}`}>
                  {doc ? 'Uploaded' : 'Missing'}
                </span>
              </div>
              <div className="dash-card-body">
                <p className="form-note">{section.hint}</p>
                {canUploadDocs ? (
                  <label className="btn btn-ghost upload-label">
                    <Upload size={16} aria-hidden="true" />
                    {busyKey === `doc-${section.kind}`
                      ? 'Uploading…'
                      : docFiles[section.kind]?.name || (doc ? 'Replace file' : 'Choose file')}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={busyKey !== null}
                      onChange={(event) => {
                        const file = event.target.files?.[0] || null;
                        setDocFiles((prev) => ({ ...prev, [section.kind]: file || undefined }));
                        if (file) void handleDocumentUpload(section.kind, file);
                        event.target.value = '';
                      }}
                    />
                  </label>
                ) : (
                  <p className="form-note">
                    {doc ? `Uploaded: ${doc.fileName}` : 'Documents are locked while FASTFAST reviews them.'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {canUploadDocs && (
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={!allDocsUploaded || submittingDocs || busyKey !== null}
            onClick={() => void handleSubmitDocuments()}
          >
            <ShieldCheck size={17} aria-hidden="true" />
            {submittingDocs ? 'Submitting…' : 'Submit documents for verification'}
          </button>
        )}
        {verificationStatus === 'submitted' && (
          <p className="form-note">
            Submitted {data?.profile.submittedAt ? formatDate(data.profile.submittedAt) : ''}. Wait
            for FASTFAST admin to check your papers.
          </p>
        )}
        {verificationStatus === 'verified' && (
          <p className="dash-hint">
            <CheckCircle2 size={15} aria-hidden="true" /> Owner and building verified. FASTFAST can
            publish your venue listings.
          </p>
        )}
      </section>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">New venue</span>
            <h2>List a hall or party place</h2>
          </div>
        </div>
        <form className="form-card request-form-card" onSubmit={handleCreateListing}>
          <div className="form-grid">
            <label className="field">
              <span>Venue name</span>
              <input
                value={form.name}
                onChange={(event) => updateListing('name', event.target.value)}
                placeholder="e.g. Grace Event Hall"
                required
              />
            </label>
            <label className="field">
              <span>Venue type</span>
              <select
                value={form.venueType}
                onChange={(event) => updateListing('venueType', event.target.value)}
              >
                {VENUE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>City</span>
              <select
                value={form.cityId}
                onChange={(event) => updateListing('cityId', event.target.value)}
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
                value={form.area}
                onChange={(event) => updateListing('area', event.target.value)}
                placeholder="e.g. Ikeja"
                required
              />
            </label>
            <label className="field field-wide">
              <span>Address or landmark</span>
              <input
                value={form.location}
                onChange={(event) => updateListing('location', event.target.value)}
                placeholder="Street, building name and landmark"
                required
              />
            </label>
            <label className="field">
              <span>Guest capacity</span>
              <input
                type="number"
                min="5"
                value={form.capacity}
                onChange={(event) => updateListing('capacity', event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Price per day in naira</span>
              <input
                type="number"
                min="5000"
                value={form.pricePerDay}
                onChange={(event) => updateListing('pricePerDay', event.target.value)}
                placeholder="e.g. 150000"
                required
              />
            </label>
            <label className="field field-wide">
              <span>Description</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => updateListing('description', event.target.value)}
                placeholder="Describe the hall, parking, chairs, tables, power supply and rules."
                required
              />
            </label>
          </div>
          <label className="btn btn-ghost upload-label">
            <Upload size={16} aria-hidden="true" />
            {imageFile ? imageFile.name : 'Venue picture (optional)'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setImageFile(event.target.files?.[0] || null)}
            />
          </label>
          <p className="form-note">
            FASTFAST publishes a venue only after the owner verification is complete and admin
            approves the listing. Users pay you directly after you accept their request.
          </p>
          <button type="submit" className="btn btn-primary" disabled={creating}>
            {creating ? 'Creating venue…' : 'Submit venue for review'}
          </button>
        </form>
      </section>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">Your venues</span>
            <h2>Listed places</h2>
          </div>
          <span className="dash-count">{data?.listings.length ?? 0} venue(s)</span>
        </div>
        {!data || data.listings.length === 0 ? (
          <div className="dash-empty">
            <h3>No venue listed yet.</h3>
            <p>Use the form above to list your hall or party place.</p>
          </div>
        ) : (
          <div className="vendor-orders">
            {data.listings.map((venue) => (
              <article className="dash-card" key={venue.id}>
                <div className="dash-card-head">
                  <div className="order-card-id">
                    <span className="order-id">{venue.name}</span>
                    <span className="order-date">
                      {venue.id} · {venueTypeLabel(venue.venueType)} · {venue.area},{' '}
                      {venue.cityName}
                    </span>
                  </div>
                  <span
                    className={`status-pill ${venue.status === 'active' ? 'status-done' : 'status-pending'}`}
                  >
                    {venueStatusLabel(venue.status)}
                  </span>
                </div>
                <div className="dash-card-body">
                  <div className="dash-meta">
                    <span>{venue.location}</span>
                    <span>Up to {venue.capacity} guests</span>
                    <span>{formatNaira(venue.pricePerDay)} / day</span>
                    <span>Owner verification: {venueVerificationLabel(venue.owner?.verificationStatus)}</span>
                  </div>
                  <p className="form-note">{venue.description}</p>
                  {venue.reviewNote && (
                    <p className="form-note">
                      <strong>Review note:</strong> {venue.reviewNote}
                    </p>
                  )}
                  {venue.status === 'active' && (
                    <Link to={`/venue/${encodeURIComponent(venue.id)}`} className="btn btn-ghost">
                      View public venue
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">Booking requests</span>
            <h2>What users want to use your place for</h2>
          </div>
          <span className="dash-count">{data?.bookings.length ?? 0} request(s)</span>
        </div>
        {!data || data.bookings.length === 0 ? (
          <div className="dash-empty">
            <h3>No booking requests yet.</h3>
            <p>When a user asks to rent your venue, the request will show here with their reason.</p>
          </div>
        ) : (
          <div className="vendor-orders">
            {data.bookings.map((booking) => (
              <article className="dash-card" key={booking.id}>
                <div className="dash-card-head">
                  <div className="order-card-id">
                    <span className="order-id">{booking.venueName}</span>
                    <span className="order-date">
                      {booking.id} · {formatDate(booking.createdAt)} ·{' '}
                      {venueEventLabel(booking.eventType)}
                    </span>
                  </div>
                  <span
                    className={`status-pill ${
                      booking.status === 'accepted' || booking.status === 'completed'
                        ? 'status-done'
                        : 'status-pending'
                    }`}
                  >
                    {venueBookingStatusLabel(booking.status)}
                  </span>
                </div>
                <div className="dash-card-body">
                  <div className="dash-meta">
                    <span>Buyer: {booking.customerName}</span>
                    <span>Phone: {booking.customerPhone}</span>
                    <span>Date: {booking.eventDate}</span>
                    <span>Guests: {booking.guests}</span>
                    <span>Reason: {booking.purpose}</span>
                    {booking.note && <span>Note: {booking.note}</span>}
                  </div>
                  <div className="dash-actions">
                    {booking.status === 'requested' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyKey === booking.id}
                          onClick={() => void handleBooking(booking, 'accept')}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" />{' '}
                          {busyKey === booking.id ? 'Saving…' : 'Accept request'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busyKey === booking.id}
                          onClick={() => void handleBooking(booking, 'decline')}
                        >
                          <XCircle size={16} aria-hidden="true" /> Decline
                        </button>
                      </>
                    )}
                    {booking.status === 'accepted' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyKey === booking.id}
                        onClick={() => void handleBooking(booking, 'complete')}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />{' '}
                        {busyKey === booking.id ? 'Saving…' : 'Mark completed'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
