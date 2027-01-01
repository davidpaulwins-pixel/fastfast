import { useEffect, useState, type FormEvent } from 'react';
import { Building2, MapPin, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CITIES, getCity } from '../data';
import { getProperties, type PropertyListing } from '../lib/api';
import { formatNaira } from '../lib/format';
import { PROOF_CONTACTS, PROPERTY_FEE, propertyTypeLabel } from '../lib/realEstate';

export function RealEstate() {
  const [type, setType] = useState<'all' | 'house' | 'land'>('all');
  const [cityId, setCityId] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProperties({
      type: type === 'all' ? undefined : type,
      cityId: cityId === 'all' ? undefined : cityId,
      q: query.trim() || undefined,
    })
      .then((result) => {
        if (!active) return;
        setProperties(result.properties);
        setError('');
      })
      .catch((caught) => {
        if (!active) return;
        setProperties([]);
        setError(caught instanceof Error ? caught.message : 'Could not load property listings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, cityId, query]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery(search);
  };

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <Building2 size={15} aria-hidden="true" /> Real estate
        </span>
        <h1>Houses and land for sale.</h1>
        <p>
          Browse homes and land from agents on FASTFAST. Create a buyer account and verify your
          identity to contact the agent. The price is set by the agent.
        </p>
      </div>

      <div className="property-filters">
        <div className="service-tabs property-type-tabs" role="tablist" aria-label="Property type">
          {(['all', 'house', 'land'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={type === item}
              className={`service-tab ${type === item ? 'active' : ''}`}
              onClick={() => setType(item)}
            >
              {item === 'all' ? 'All property' : propertyTypeLabel(item)}
            </button>
          ))}
        </div>
        <form className="property-search" onSubmit={submitSearch} role="search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search area, city or property"
            aria-label="Search property"
          />
          <select
            value={cityId}
            onChange={(event) => setCityId(event.target.value)}
            aria-label="Filter by city"
          >
            <option value="all">All cities</option>
            {CITIES.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>
      </div>

      <div className="proof-notice property-notice">
        <strong>FASTFAST checks every listing.</strong>
        <p>
          Each agent uploads pictures, proof of ownership, government ID and proof of real estate
          business. FASTFAST checks every file before a listing goes live. Buyers must verify their
          identity before they can contact an agent.
        </p>
      </div>

      {loading ? (
        <div className="empty-state">
          <h2>Loading property…</h2>
          <p>Checking the FASTFAST server for houses and land.</p>
        </div>
      ) : error ? (
        <div className="empty-state">
          <h2>Could not load property.</h2>
          <p>{error}</p>
        </div>
      ) : properties.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Building2 size={30} aria-hidden="true" />
          </div>
          <h2>No property listed yet.</h2>
          <p>New houses and land from agents will show here.</p>
          <div className="empty-actions">
            <Link to="/register/agent" className="btn btn-primary">
              List your property
            </Link>
            <Link to="/market" className="btn btn-ghost">
              Explore the market
            </Link>
          </div>
        </div>
      ) : (
        <div className="property-grid">
          {properties.map((property) => (
            <Link to={`/property/${encodeURIComponent(property.id)}`} className="property-card" key={property.id}>
              <div className="property-media">
                {property.photos?.[0]?.url || property.imageUrl ? (
                  <img
                    src={property.photos?.[0]?.url || property.imageUrl || ''}
                    alt={property.title}
                    loading="lazy"
                  />
                ) : (
                  <span aria-hidden="true">{property.propertyType === 'land' ? '🌍' : '🏠'}</span>
                )}
                <span className="property-badge">{propertyTypeLabel(property.propertyType)}</span>
              </div>
              <div className="property-body">
                <strong className="property-title">{property.title}</strong>
                <span className="property-location">
                  <MapPin size={14} aria-hidden="true" /> {property.area}, {getCity(property.cityId).name}
                </span>
                <span className="property-size">{property.size}</span>
                <span className="property-price">{formatNaira(property.price)}</span>
                <span className="property-agent">
                  {property.agent?.agencyName || property.agent?.name || 'FASTFAST agent'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <section className="real-estate-cta">
        <div>
          <span className="eyebrow">For real estate agents</span>
          <h2>Advertise your house or land for ₦{PROPERTY_FEE.toLocaleString('en-NG')}.</h2>
          <p>
            Pay a ₦150,000 service fee per listing. Then upload pictures, proof of ownership, your
            government ID and proof of your real estate business for FASTFAST review. FASTFAST also
            takes a 1% success fee when the property sells. Questions? Call{' '}
            {PROOF_CONTACTS.phones[0]}, {PROOF_CONTACTS.phones[1]} or email {PROOF_CONTACTS.email}.
          </p>
        </div>
        <div className="real-estate-cta-actions">
          <Link to="/register/agent" className="btn btn-primary">
            Create agent account
          </Link>
          <Link to="/login" className="btn btn-ghost">
            Agent log in
          </Link>
        </div>
      </section>
    </div>
  );
}
