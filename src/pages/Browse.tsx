import { useMemo } from 'react';
import { ArrowUpRight, PackageSearch, Star, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import {
  CATEGORIES,
  CATEGORY_MAP,
  DSV_SOAP_PHONE,
  STORE_KIND_LABEL,
  STORE_MAP,
  productsForCity,
  storeDeliversTo,
} from '../data';
import type { CategoryId, Product } from '../types';

type SortKey = 'popular' | 'price-low' | 'price-high' | 'rating';

const SORT_LABELS: Record<SortKey, string> = {
  popular: 'Most popular',
  'price-low': 'Price: low to high',
  'price-high': 'Price: high to low',
  rating: 'Top rated',
};

export function Browse() {
  const { cityId, city, setRequestOpen } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawQuery = searchParams.get('q') ?? '';
  const rawCategory = searchParams.get('category') ?? 'all';
  const rawStore = searchParams.get('store') ?? '';
  const rawSort = searchParams.get('sort') ?? 'popular';

  const activeCategory: CategoryId | 'all' = CATEGORIES.some((item) => item.id === rawCategory)
    ? (rawCategory as CategoryId)
    : 'all';
  const sort: SortKey = rawSort in SORT_LABELS ? (rawSort as SortKey) : 'popular';
  const activeStore =
    rawStore && STORE_MAP[rawStore] && storeDeliversTo(rawStore, cityId)
      ? STORE_MAP[rawStore]
      : undefined;

  const allProducts = useMemo(() => productsForCity(cityId), [cityId]);

  const filtered = useMemo(() => {
    const tokens = rawQuery
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const list = allProducts.filter((product) => {
      if (activeCategory !== 'all' && product.category !== activeCategory) return false;
      if (activeStore && product.storeId !== activeStore.id) return false;
      if (tokens.length === 0) return true;
      const store = STORE_MAP[product.storeId];
      const haystack = [
        product.name,
        product.description,
        product.tags.join(' '),
        store?.name ?? '',
        CATEGORY_MAP[product.category].label,
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });

    const sorted = [...list];
    sorted.sort((a, b) => sortProducts(a, b, sort));
    return sorted;
  }, [activeCategory, activeStore, allProducts, rawQuery, sort]);

  const setParam = (key: string, value: string, defaultValue?: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === defaultValue) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const selectCategory = (categoryId: string) => {
    const next = new URLSearchParams(searchParams);
    if (categoryId === 'all') next.delete('category');
    else next.set('category', categoryId);
    next.delete('store');
    setSearchParams(next, { replace: true });
  };

  const clearStore = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('store');
    setSearchParams(next, { replace: true });
  };

  const clearAll = () => setSearchParams({}, { replace: true });

  const hasFilters = Boolean(rawQuery || rawStore || activeCategory !== 'all' || sort !== 'popular');
  const showSoapNotice = activeCategory === 'soap' || activeStore?.id === 'dsv-soap';

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">The market</span>
        <h1>Everything for today.</h1>
        <p>
          Showing stores that deliver to <strong>{city.name}</strong>. Add food, appliances,
          furniture and more to one basket.
        </p>
      </div>

      {showSoapNotice && (
        <div className="soap-notice" role="note">
          <strong>Soap section:</strong>
          <span>
            DSV Soap is open now. Buy soap by the litre or the Krispy Creamy Seasoned Sharwama for
            ₦3,500. Call or WhatsApp <a href={`tel:${DSV_SOAP_PHONE}`}>{DSV_SOAP_PHONE}</a>. Choose
            1, 5 or 10 litres of soap, then set how many you need.
          </span>
          {!activeStore && (
            <Link to="/market?store=dsv-soap" className="text-link">
              Open DSV Soap
            </Link>
          )}
        </div>
      )}

      {activeStore && (
        <div
          className="store-banner-card"
          style={{
            background: `linear-gradient(120deg, ${activeStore.accent} 0%, #0b3d2e 140%)`,
          }}
        >
          <span className="store-banner-emoji" aria-hidden="true">
            {activeStore.emoji}
          </span>
          <div className="store-banner-info">
            <span className="store-banner-kind">{STORE_KIND_LABEL[activeStore.kind]}</span>
            <h2>{activeStore.name}</h2>
            <p>{activeStore.tagline}</p>
            <div className="store-banner-meta">
              {activeStore.reviews > 0 ? (
                <span>
                  <Star size={14} fill="currentColor" aria-hidden="true" />{' '}
                  {activeStore.rating.toFixed(1)} ({activeStore.reviews.toLocaleString('en-NG')}{' '}
                  reviews)
                </span>
              ) : (
                <span>New vendor</span>
              )}
              <span>Prep from {activeStore.prepMins} min</span>
              <span>{activeStore.area}</span>
              {activeStore.phone && (
                <span>
                  Call or WhatsApp:{' '}
                  <a href={`tel:${activeStore.phone}`}>{activeStore.phone}</a>
                </span>
              )}
            </div>
          </div>
          <button type="button" className="btn btn-light" onClick={clearStore}>
            <X size={16} aria-hidden="true" /> Show all stores
          </button>
        </div>
      )}

      <div className="browse-toolbar">
        <div className="browse-search">
          <SearchIcon />
          <input
            type="search"
            value={rawQuery}
            onChange={(event) => setParam('q', event.target.value)}
            placeholder="Search products, stores or dishes..."
            aria-label="Search the market"
          />
          {rawQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setParam('q', '')}
              aria-label="Clear search"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="browse-sort">
          <label htmlFor="sort-products">Sort</label>
          <select
            id="sort-products"
            value={sort}
            onChange={(event) => setParam('sort', event.target.value, 'popular')}
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="chip-row" role="group" aria-label="Filter by category">
        <button
          type="button"
          className={`filter-chip ${activeCategory === 'all' && !activeStore ? 'active' : ''}`}
          onClick={() => selectCategory('all')}
        >
          <CategoryIcon id="all" size={16} /> All
        </button>
        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            className={`filter-chip ${activeCategory === category.id ? 'active' : ''}`}
            onClick={() => selectCategory(category.id)}
          >
            <CategoryIcon id={category.id} size={16} /> {category.short}
          </button>
        ))}
      </div>

      <div className="results-bar">
        <p>
          <strong>{filtered.length}</strong> item{filtered.length === 1 ? '' : 's'}
          {activeCategory !== 'all' && ` in ${CATEGORY_MAP[activeCategory].label}`}
          {rawQuery && ` for “${rawQuery}”`} · delivering to {city.name}
        </p>
        {hasFilters && (
          <button type="button" className="text-link text-link-button" onClick={clearAll}>
            Clear all filters
          </button>
        )}
      </div>

      {filtered.length > 0 ? (
        <div className="product-grid browse-grid">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <PackageSearch size={30} aria-hidden="true" />
          </div>
          <h2>Nothing here yet.</h2>
          <p>
            Try a different search or category. If you need something specific in {city.name}, a
            personal shopper can source it for you.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => setRequestOpen(true)}>
              Request anything
            </button>
            <button type="button" className="btn btn-ghost" onClick={clearAll}>
              Clear filters
            </button>
          </div>
        </div>
      )}

      <div className="browse-footnote">
        <p>
          Prices are set by each producer. Delivery is added at checkout.{' '}
          <Link to="/partner" className="text-link">
            See how the money is shared <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </p>
      </div>
    </div>
  );
}

function sortProducts(a: Product, b: Product, sort: SortKey): number {
  if (sort === 'price-low') return a.price - b.price;
  if (sort === 'price-high') return b.price - a.price;
  if (sort === 'rating') return b.rating - a.rating || b.reviews - a.reviews;
  return (
    Number(Boolean(b.popular)) - Number(Boolean(a.popular)) ||
    b.rating - a.rating ||
    b.reviews - a.reviews
  );
}

function SearchIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
