import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Baby as BabyIcon } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { PRODUCTS, STORE_MAP, storeDeliversTo } from '../data';
import { useStore } from '../context/StoreContext';

const FILTERS: { id: string; label: string; words: string[] }[] = [
  { id: 'all', label: 'All baby items', words: [] },
  { id: 'toys', label: 'Toys', words: ['baby toys', 'rattle', 'blocks', 'teether', 'play mat'] },
  { id: 'clothes', label: 'Clothes', words: ['baby clothes', 'onesie', 'sleepsuit'] },
  { id: 'feeding', label: 'Feeding', words: ['feeding bottle', 'feeding'] },
  {
    id: 'care',
    label: 'Bath & care',
    words: ['baby lotion', 'baby care', 'baby bath', 'care kit', 'diapers', 'baby essentials'],
  },
  { id: 'bedding', label: 'Bedding', words: ['baby bedding', 'cot sheet'] },
];

export function Baby() {
  const { cityId } = useStore();
  const [filter, setFilter] = useState('all');

  const babyProducts = useMemo(
    () =>
      PRODUCTS.filter(
        (product) => product.category === 'baby' && storeDeliversTo(product.storeId, cityId),
      ),
    [cityId],
  );

  const visible = useMemo(() => {
    const active = FILTERS.find((item) => item.id === filter) || FILTERS[0];
    if (active.words.length === 0) return babyProducts;
    return babyProducts.filter((product) =>
      product.tags.some((tag) => active.words.includes(tag.toLowerCase())),
    );
  }, [babyProducts, filter]);

  const store = STORE_MAP['dp-baby'];

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <BabyIcon size={15} aria-hidden="true" /> Baby shop
        </span>
        <h1>Baby toys and baby essentials.</h1>
        <p>
          Buy specific baby toys, clothes, feeding items, diapers and bath care from {store?.name}.
          Add to your basket and get same-day delivery.
        </p>
      </div>

      <div className="proof-notice">
        <strong>Shop by what you need</strong>
        <p>
          Pick toys, clothing, feeding, bath and care, or bedding. All items are delivered through
          FASTFAST with your other market items. Payment is by transfer, card or pay on delivery.
        </p>
      </div>

      <div className="service-tabs property-type-tabs" role="tablist" aria-label="Baby item type">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`service-tab ${filter === item.id ? 'active' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h2>No baby items in this group right now.</h2>
          <p>Choose another group or check the full market.</p>
          <Link to="/market?store=dp-baby" className="btn btn-primary">
            See all baby items
          </Link>
        </div>
      ) : (
        <div className="product-grid">
          {visible.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      <section className="real-estate-cta" style={{ marginTop: 28 }}>
        <div>
          <span className="eyebrow">Need something specific?</span>
          <h2>Ask us to buy a specific baby item.</h2>
          <p>
            Use the FASTFAST request button to tell us the exact toy, formula, diaper size or baby
            item you need. A rider or our team will help you buy it in your city.
          </p>
        </div>
        <div className="real-estate-cta-actions">
          <Link to="/market?store=dp-baby" className="btn btn-primary">
            Open baby shop
          </Link>
        </div>
      </section>
    </div>
  );
}
