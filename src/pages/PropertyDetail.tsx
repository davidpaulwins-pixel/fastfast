import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getProperty, type PropertyListing } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatNaira, initials } from '../lib/format';
import { propertyTypeLabel, whatsappLink } from '../lib/realEstate';

export function PropertyDetail() {
  const { user } = useAuth();
  const { propertyId } = useParams();
  const [property, setProperty] = useState<PropertyListing | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!propertyId) {
      setLoading(false);
      setError('This property link is not valid.');
      return;
    }
    getProperty(propertyId)
      .then((result) => {
        if (!active) return;
        setProperty(result.property);
        setError('');
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Could not load this property.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [propertyId]);

  if (loading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading property…</h2>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="container page">
        <div className="empty-state">
          <div className="empty-icon">
            <Building2 size={30} aria-hidden="true" />
          </div>
          <h2>Property not found.</h2>
          <p>{error || 'This listing is no longer live.'}</p>
          <div className="empty-actions">
            <Link to="/real-estate" className="btn btn-primary">
              See houses and land
            </Link>
            <Link to="/" className="btn btn-ghost">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const photos = property.photos || [];
  const mainPhoto = photos[photoIndex]?.url || property.imageUrl;

  return (
    <div className="container page">
      <Link to="/real-estate" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> All property
      </Link>

      <div className="property-detail-grid">
        <div className="property-detail-main">
          <div className="property-detail-media">
            {mainPhoto ? (
              <img src={mainPhoto} alt={property.title} />
            ) : (
              <span aria-hidden="true">{property.propertyType === 'land' ? '🌍' : '🏠'}</span>
            )}
          </div>
          {photos.length > 1 && (
            <div className="property-photo-row">
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  className={`property-photo-thumb ${index === photoIndex ? 'active' : ''}`}
                  onClick={() => setPhotoIndex(index)}
                  aria-label={`Show picture ${index + 1}`}
                >
                  <img src={photo.url} alt={photo.fileName} />
                </button>
              ))}
            </div>
          )}

          <section className="track-card">
            <div className="dash-chip-row">
              <span className="chip chip-soft">{propertyTypeLabel(property.propertyType)}</span>
              <span className="status-pill status-done">Checked by FASTFAST</span>
            </div>
            <h1 className="property-detail-title">{property.title}</h1>
            <p className="property-detail-price">{formatNaira(property.price)}</p>
            <p className="property-detail-location">
              <MapPin size={16} aria-hidden="true" /> {property.location}, {property.area},{' '}
              {property.cityName}
            </p>
            <div className="dash-meta">
              <span>Size: {property.size}</span>
              <span>Listing: {property.id}</span>
              <span>Posted: {formatDate(property.publishedAt || property.createdAt)}</span>
            </div>
            <h2 className="property-section-title">About this property</h2>
            <p className="property-description">{property.description}</p>
          </section>

          <section className="proof-notice">
            <strong>Before you pay</strong>
            <p>
              FASTFAST checked the agent&apos;s pictures, proof of ownership, government ID and
              proof of real estate business before publishing this listing. Still inspect the
              property and confirm all documents with the agent before you pay any money.
            </p>
          </section>
        </div>

        <aside className="property-detail-side">
          {property.agent && (
            <section className="track-card">
              <span className="eyebrow">Listed by</span>
              <div className="rider-card property-agent-card">
                <div className="rider-avatar" aria-hidden="true">
                  {initials(property.agent.agencyName || property.agent.name)}
                </div>
                <div className="rider-info">
                  <h2>{property.agent.agencyName || property.agent.name}</h2>
                  <div className="rider-meta">
                    {property.agent.agencyName && <span>{property.agent.name}</span>}
                    {property.agent.area && (
                      <span>
                        <MapPin size={15} aria-hidden="true" /> {property.agent.area}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {property.canContact && property.agent.phone && property.agent.email ? (
                <>
                  <div className="property-contact-actions">
                    <a href={`tel:${property.agent.phone}`} className="btn btn-primary btn-block">
                      <Phone size={16} aria-hidden="true" /> Call {property.agent.phone}
                    </a>
                    <a
                      href={whatsappLink(property.agent.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-ghost btn-block"
                    >
                      WhatsApp the agent
                    </a>
                    <a href={`mailto:${property.agent.email}`} className="btn btn-ghost btn-block">
                      <Mail size={16} aria-hidden="true" /> Email the agent
                    </a>
                  </div>
                  <p className="form-note">
                    <ShieldCheck size={14} aria-hidden="true" /> Call the agent to book an
                    inspection. Pay the agent directly after you confirm the property and papers.
                  </p>
                </>
              ) : (
                <div className="property-contact-actions">
                  <div className="proof-notice">
                    <strong>Buyer identity check required.</strong>
                    <p>
                      FASTFAST hides the agent&apos;s phone number and email until a buyer&apos;s
                      identity is verified. This stops scammers.
                    </p>
                  </div>
                  {user?.role === 'customer' ? (
                    <Link to="/verify-identity" className="btn btn-primary btn-block">
                      <ShieldCheck size={16} aria-hidden="true" /> Verify my identity
                    </Link>
                  ) : user ? (
                    <p className="form-note">
                      Only verified buyer accounts can contact agents. Log in with a buyer account
                      and verify your identity.
                    </p>
                  ) : (
                    <Link to="/login" className="btn btn-primary btn-block">
                      Log in as a buyer
                    </Link>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="track-card">
            <span className="eyebrow">FASTFAST notice</span>
            <p className="form-note">
              FASTFAST does not take payment for property sales. The agent pays FASTFAST a service
              fee to advertise and a 1% success fee after a sale. The buyer pays the agent directly.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
