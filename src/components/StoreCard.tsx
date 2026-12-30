import { ArrowUpRight, Clock, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { STORE_KIND_LABEL } from '../data';
import type { Store } from '../types';

export function StoreCard({ store }: { store: Store }) {
  return (
    <Link to={`/market?store=${store.id}`} className="store-card">
      <div
        className="store-banner"
        style={{ background: `linear-gradient(135deg, ${store.accent} 0%, #0b3d2e 130%)` }}
      >
        <span className="store-emoji" aria-hidden="true">
          {store.emoji}
        </span>
        {store.badge && <span className="badge badge-glass">{store.badge}</span>}
        {store.local && <span className="badge badge-cream">Local</span>}
      </div>
      <div className="store-body">
        <div className="store-kind">{STORE_KIND_LABEL[store.kind]}</div>
        <div className="store-name-row">
          <h3>{store.name}</h3>
          <ArrowUpRight size={18} aria-hidden="true" />
        </div>
        <p className="store-tagline">{store.tagline}</p>
        <div className="store-meta">
          {store.reviews > 0 ? (
            <span>
              <Star size={14} fill="currentColor" aria-hidden="true" /> {store.rating.toFixed(1)} (
              {store.reviews.toLocaleString('en-NG')})
            </span>
          ) : (
            <span>New vendor</span>
          )}
          <span>
            <Clock size={14} aria-hidden="true" /> {store.prepMins} min
          </span>
          <span>
            <MapPin size={14} aria-hidden="true" /> {store.area}
          </span>
        </div>
      </div>
    </Link>
  );
}
