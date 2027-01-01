import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Search, ShieldCheck, Users } from 'lucide-react';
import { CITIES, getCity } from '../data';
import { getVenues, type VenueListing } from '../lib/api';
import { formatNaira } from '../lib/format';
import { venueTypeLabel } from '../lib/community';

export function PartyVenues() {
  const [venues, setVenues] = useState<VenueListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cityId, setCityId] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getVenues({
      cityId: cityId === 'all' ? undefined : cityId,
      q: query.trim() || undefined,
    })
      .then((result) => {
        if (!active) return;
        setVenues(result.venues);
        setError('');
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Could not load party venues.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cityId, query]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setQuery(search);
  }

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <Building2 size={15} aria-hidden="true" /> Party places and rentals
        </span>
        <h1>Rent a place for your party or event.</h1>
        <p>
          Find event halls, gardens and rooftops. Tell the owner what you want to use the place for.
          Every building owner is checked by FASTFAST before a venue goes live.
        </p>
      </div>

      <div className="property-filters">
        <form className="property-search" onSubmit={submitSearch} role="search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search hall, area or city"
            aria-label="Search party venues"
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

      <div className="proof-notice">
        <strong>Verified building owners only.</strong>
        <p>
          Each owner uploads a government ID, proof of ownership or valid lease, and proof of
          business. FASTFAST checks these papers before a venue is published. Pay the owner directly
          after you inspect the place and agree.
        </p>
      </div>

      {loading ? (
        <div className="empty-state">
          <h2>Loading party venues…</h2>
        </div>
      ) : error ? (
        <div className="empty-state">
          <h2>Could not load venues.</h2>
          <p>{error}</p>
        </div>
      ) : venues.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Building2 size={30} aria-hidden="true" />
          </div>
          <h2>No venue listed yet.</h2>
          <p>Verified halls, gardens and party places will show here.</p>
          <Link to="/register/venue" className="btn btn-primary">
            List your building
          </Link>
        </div>
      ) : (
        <div className="property-grid">
          {venues.map((venue) => (
            <Link to={`/venue/${encodeURIComponent(venue.id)}`} className="property-card" key={venue.id}>
              <div className="property-media">
                {venue.hasImage ? (
                  <img src={venue.imageUrl} alt={venue.name} loading="lazy" />
                ) : (
                  <span aria-hidden="true">🎉</span>
                )}
                <span className="property-badge">{venueTypeLabel(venue.venueType)}</span>
              </div>
              <div className="property-body">
                <strong className="property-title">{venue.name}</strong>
                <span className="property-price">{formatNaira(venue.pricePerDay)} / day</span>
                <span className="property-location">
                  <MapPin size={14} aria-hidden="true" /> {venue.area}, {getCity(venue.cityId).name}
                </span>
                <span className="property-size">
                  <Users size={14} aria-hidden="true" /> Up to {venue.capacity} guests
                </span>
                <span className="property-agent">
                  {venue.owner?.businessName}
                  {venue.owner?.verified ? ' · Verified owner' : ''}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <section className="real-estate-cta" style={{ marginTop: 28 }}>
        <div>
          <span className="eyebrow">Own a hall or party place?</span>
          <h2>List your building on FASTFAST.</h2>
          <p>
            Building owners must verify their identity and ownership before a venue goes live. Users
            will send you what they want to use your place for before you accept.
          </p>
        </div>
        <div className="real-estate-cta-actions">
          <Link to="/register/venue" className="btn btn-primary">
            <ShieldCheck size={16} aria-hidden="true" /> List your building
          </Link>
          <Link to="/login" className="btn btn-ghost">
            Owner log in
          </Link>
        </div>
      </section>
    </div>
  );
}
