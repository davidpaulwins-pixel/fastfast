import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import { getVenue, createVenueBooking, type VenueBooking, type VenueListing } from '../lib/api';
import { formatNaira } from '../lib/format';
import { VENUE_EVENT_TYPES, venueTypeLabel } from '../lib/community';

export function VenueDetail() {
  const { venueId = '' } = useParams();
  const [venue, setVenue] = useState<VenueListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    eventType: 'party',
    eventDate: '',
    guests: '50',
    purpose: '',
    note: '',
  });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [booking, setBooking] = useState<VenueBooking | null>(null);

  useEffect(() => {
    let active = true;
    getVenue(venueId)
      .then((result) => {
        if (!active) return;
        setVenue(result.venue);
        setForm((prev) => ({
          ...prev,
          guests: String(Math.min(50, result.venue.capacity)),
        }));
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Could not load this venue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [venueId]);

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!venue || busy) return;
    setBusy(true);
    setFormError('');
    try {
      const result = await createVenueBooking({
        venueId: venue.id,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        eventType: form.eventType as VenueBooking['eventType'],
        eventDate: form.eventDate,
        guests: Number(form.guests),
        purpose: form.purpose.trim(),
        note: form.note.trim() || undefined,
      });
      setBooking(result.booking);
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Could not send this booking request.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading venue…</h2>
        </div>
      </div>
    );
  }

  if (!venue) {
    return (
      <div className="container page">
        <div className="empty-state">
          <div className="empty-icon">
            <Building2 size={30} aria-hidden="true" />
          </div>
          <h2>Venue not found.</h2>
          <p>{error || 'This venue is no longer listed.'}</p>
          <Link to="/party-venues" className="btn btn-primary">
            See party venues
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <Link to="/party-venues" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> All party venues
      </Link>

      <div className="property-detail-grid">
        <div className="property-detail-main">
          <div className="property-detail-media">
            {venue.hasImage ? (
              <img src={venue.imageUrl} alt={venue.name} />
            ) : (
              <span aria-hidden="true">🎉</span>
            )}
          </div>

          <section className="track-card">
            <div className="dash-chip-row">
              <span className="chip chip-soft">{venueTypeLabel(venue.venueType)}</span>
              <span className="status-pill status-done">Verified building owner</span>
            </div>
            <h1 className="property-detail-title">{venue.name}</h1>
            <p className="property-detail-price">{formatNaira(venue.pricePerDay)} / day</p>
            <p className="property-detail-location">
              <MapPin size={16} aria-hidden="true" /> {venue.location}, {venue.area},{' '}
              {venue.cityName}
            </p>
            <div className="dash-meta">
              <span>
                <Users size={14} aria-hidden="true" /> Up to {venue.capacity} guests
              </span>
              <span>Venue: {venue.id}</span>
              <span>Owner: {venue.owner?.businessName}</span>
            </div>
            <h2 className="property-section-title">About this venue</h2>
            <p className="property-description">{venue.description}</p>
            {venue.owner?.about && (
              <>
                <h2 className="property-section-title">Owner note</h2>
                <p className="property-description">{venue.owner.about}</p>
              </>
            )}
          </section>

          <section className="proof-notice">
            <strong>Before you pay the owner</strong>
            <p>
              FASTFAST checked the owner&apos;s government ID, proof of ownership or lease, and
              business proof. Still visit the venue and agree on the total price before you pay. Pay
              the owner directly. FASTFAST does not take venue payment.
            </p>
          </section>
        </div>

        <aside className="property-detail-side">
          <section className="track-card">
            <span className="eyebrow">Building owner</span>
            <div className="rider-card property-agent-card">
              <div className="rider-avatar" aria-hidden="true">
                {venue.owner?.businessName.slice(0, 2).toUpperCase()}
              </div>
              <div className="rider-info">
                <h2>{venue.owner?.businessName}</h2>
                <div className="rider-meta">
                  <span>
                    <MapPin size={15} aria-hidden="true" /> {venue.owner?.area}
                  </span>
                  {venue.owner?.verified && (
                    <span>
                      <ShieldCheck size={15} aria-hidden="true" /> Verified
                    </span>
                  )}
                </div>
              </div>
            </div>
            {booking ? (
              <div className="form-success">
                <strong>Request sent for {venue.name}.</strong>
                <p>
                  Booking {booking.id}. The owner will call you on {form.customerPhone} about your{' '}
                  {booking.eventType} on {booking.eventDate}. You pay the owner directly after you
                  agree.
                </p>
                {booking.owner?.phone && (
                  <p>
                    Owner contact: <a href={`tel:${booking.owner.phone}`}>{booking.owner.phone}</a>
                    {booking.owner.email ? ` · ${booking.owner.email}` : ''}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="proof-notice">
                  <strong>Tell the owner what you want to use the place for.</strong>
                  <p>
                    Write your event, date, guests and what you need the space for. The owner will
                    accept or decline your request.
                  </p>
                </div>
                {formError && <div className="form-error">{formError}</div>}
                <form onSubmit={handleSubmit}>
                  <label className="field">
                    <span>Your full name</span>
                    <input
                      value={form.customerName}
                      onChange={(event) => update('customerName', event.target.value)}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Phone number</span>
                    <input
                      value={form.customerPhone}
                      onChange={(event) => update('customerPhone', event.target.value)}
                      placeholder="0803 000 0000"
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Event type</span>
                    <select
                      value={form.eventType}
                      onChange={(event) => update('eventType', event.target.value)}
                    >
                      {VENUE_EVENT_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Event date</span>
                    <input
                      type="date"
                      value={form.eventDate}
                      onChange={(event) => update('eventDate', event.target.value)}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Number of guests</span>
                    <input
                      type="number"
                      min="1"
                      max={venue.capacity}
                      value={form.guests}
                      onChange={(event) => update('guests', event.target.value)}
                      required
                    />
                  </label>
                  <label className="field">
                    <span>What do you want to use this venue for?</span>
                    <textarea
                      rows={3}
                      value={form.purpose}
                      onChange={(event) => update('purpose', event.target.value)}
                      placeholder="e.g. I want to throw a birthday party for my daughter. I need chairs, tables and a small stage."
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Extra note (optional)</span>
                    <input
                      value={form.note}
                      onChange={(event) => update('note', event.target.value)}
                      placeholder="Time, music, decor or parking needs"
                    />
                  </label>
                  <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                    <Phone size={16} aria-hidden="true" />
                    {busy ? 'Sending request…' : 'Send booking request'}
                  </button>
                </form>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
