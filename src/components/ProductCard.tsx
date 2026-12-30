import { Clock, Plus, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CATEGORY_MAP, STORE_MAP } from '../data';
import { formatNaira } from '../lib/format';
import type { Product } from '../types';
import { SmartImage } from './SmartImage';

export function ProductCard({ product }: { product: Product }) {
  const { addProduct } = useStore();
  const store = STORE_MAP[product.storeId];
  const category = CATEGORY_MAP[product.category];

  return (
    <article className="product-card">
      <div className="product-media">
        <SmartImage src={product.image} alt={product.name} category={product.category} />
        <div className="product-badges">
          {product.popular && <span className="badge badge-orange">Popular</span>}
          {product.bulky && <span className="badge badge-glass">Bulky item</span>}
        </div>
      </div>
      <div className="product-body">
        <div className="product-topline">
          <span className="product-store">{store?.name ?? 'FASTFAST partner'}</span>
          {product.reviews > 0 ? (
            <span className="product-rating">
              <Star size={13} fill="currentColor" aria-hidden="true" />
              {product.rating.toFixed(1)}
            </span>
          ) : (
            <span className="product-rating">New</span>
          )}
        </div>
        <h3 className="product-name">{product.name}</h3>
        <p className="product-desc">{product.description}</p>
        <div className="product-meta">
          <span>
            <Clock size={14} aria-hidden="true" /> {product.prepMins} min
          </span>
          <span className="meta-dot">·</span>
          <span>{store?.local ? `${store.area.split(',')[0]} local` : category?.short}</span>
        </div>
        <div className="product-footer">
          <div className="product-price">{formatNaira(product.price)}</div>
          <button
            className="add-btn"
            type="button"
            onClick={() => addProduct(product)}
            aria-label={`Add ${product.name} to basket`}
          >
            <Plus size={17} aria-hidden="true" /> Add
          </button>
        </div>
      </div>
    </article>
  );
}
