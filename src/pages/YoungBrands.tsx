import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Search, Shirt, ShoppingBag, X } from 'lucide-react';
import { CITIES } from '../data';
import { useStore } from '../context/StoreContext';
import { createBrandOrder, getBrandProducts, type BrandProduct } from '../lib/api';
import { formatNaira } from '../lib/format';
import { BRAND_FEE_RATE, brandCategoryLabel } from '../lib/community';

export function YoungBrands() {
  const { cityId: savedCityId } = useStore();
  const [products, setProducts] = useState<BrandProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<'all' | 'clothing' | 'accessories'>('all');
  const [cityId, setCityId] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [orderProduct, setOrderProduct] = useState<BrandProduct | null>(null);
  const [orderForm, setOrderForm] = useState({
    quantity: '1',
    customerName: '',
    customerPhone: '',
    cityId: savedCityId || 'lagos',
    deliveryAddress: '',
    note: '',
  });
  const [ordering, setOrdering] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [orderResult, setOrderResult] = useState<{
    id: string;
    productName: string;
    brandName: string;
    subtotal: number;
    quantity: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getBrandProducts({
      category: category === 'all' ? undefined : category,
      cityId: cityId === 'all' ? undefined : cityId,
      q: query.trim() || undefined,
    })
      .then((result) => {
        if (!active) return;
        setProducts(result.products);
        setError('');
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Could not load young brand items.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, cityId, query]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setQuery(search);
  }

  function startOrder(product: BrandProduct) {
    setOrderProduct(product);
    setOrderResult(null);
    setOrderError('');
    setOrderForm((prev) => ({
      ...prev,
      quantity: '1',
      cityId: product.brand?.cityId || savedCityId || 'lagos',
    }));
  }

  async function submitOrder(event: FormEvent) {
    event.preventDefault();
    if (!orderProduct || ordering) return;
    setOrdering(true);
    setOrderError('');
    try {
      const result = await createBrandOrder({
        productId: orderProduct.id,
        quantity: Number(orderForm.quantity),
        customerName: orderForm.customerName.trim(),
        customerPhone: orderForm.customerPhone.trim(),
        cityId: orderForm.cityId,
        deliveryAddress: orderForm.deliveryAddress.trim(),
        note: orderForm.note.trim() || undefined,
      });
      setOrderResult({
        id: result.order.id,
        productName: result.order.productName,
        brandName: result.order.brand?.brandName || 'the brand',
        subtotal: result.order.subtotal,
        quantity: result.order.quantity,
      });
      setOrderProduct(null);
    } catch (caught) {
      setOrderError(caught instanceof Error ? caught.message : 'Could not place this order.');
    } finally {
      setOrdering(false);
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <Shirt size={15} aria-hidden="true" /> Clothing brand owners
        </span>
        <h1>Are you a young brand owner?</h1>
        <p>
          Put up your clothing and accessories for Nigerians to see and wear. FASTFAST checks every
          item before it goes live.
        </p>
      </div>

      <section className="real-estate-cta brand-cta">
        <div>
          <span className="eyebrow">For clothing brand owners</span>
          <h2>Apply for a spot to showcase your pieces.</h2>
          <p>
            Create a brand account and upload pictures of your clothing and accessories. FASTFAST
            reviews each piece before buyers can see it. Payment scale: the brand keeps{' '}
            {Math.round((1 - BRAND_FEE_RATE) * 100)}% of every sale. FASTFAST takes{' '}
            {Math.round(BRAND_FEE_RATE * 100)}% when an order is completed.
          </p>
        </div>
        <div className="real-estate-cta-actions">
          <Link to="/register/brand" className="btn btn-primary">
            Apply for a spot
          </Link>
          <Link to="/login" className="btn btn-ghost">
            Brand log in
          </Link>
        </div>
      </section>

      <div className="property-filters" style={{ marginTop: 24 }}>
        <div className="service-tabs property-type-tabs" role="tablist" aria-label="Item type">
          {(['all', 'clothing', 'accessories'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={category === item}
              className={`service-tab ${category === item ? 'active' : ''}`}
              onClick={() => setCategory(item)}
            >
              {item === 'all' ? 'All items' : brandCategoryLabel(item)}
            </button>
          ))}
        </div>
        <form className="property-search" onSubmit={submitSearch} role="search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clothing, accessories or brand"
            aria-label="Search young brands"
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
        <strong>How payment works</strong>
        <p>
          When you order, the brand accepts your order and calls you. You pay the brand directly on
          delivery. FASTFAST takes a {Math.round(BRAND_FEE_RATE * 100)}% service fee from the brand
          after the sale is complete. FASTFAST does not ask you to pay any money for these items.
        </p>
      </div>

      {orderResult && (
        <div className="form-success">
          <strong>Order request sent to {orderResult.brandName}.</strong>
          <p>
            Order {orderResult.id} · {orderResult.quantity} × {orderResult.productName} ·{' '}
            {formatNaira(orderResult.subtotal)}. The brand will call you on your phone to confirm
            delivery. Pay the brand directly.
          </p>
        </div>
      )}

      {orderProduct && (
        <section className="track-card order-panel">
          <div className="section-head small-head">
            <div>
              <span className="eyebrow">Order request</span>
              <h2>{orderProduct.name}</h2>
              <p className="form-note">
                {formatNaira(orderProduct.price)} each · {orderProduct.brand?.brandName}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setOrderProduct(null)}
            >
              <X size={15} aria-hidden="true" /> Close
            </button>
          </div>
          {orderError && <div className="form-error">{orderError}</div>}
          <form onSubmit={submitOrder}>
            <div className="form-grid">
              <label className="field">
                <span>Quantity</span>
                <input
                  type="number"
                  min="1"
                  max={orderProduct.stock}
                  value={orderForm.quantity}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, quantity: event.target.value }))
                  }
                  required
                />
              </label>
              <label className="field">
                <span>Your full name</span>
                <input
                  value={orderForm.customerName}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, customerName: event.target.value }))
                  }
                  required
                />
              </label>
              <label className="field">
                <span>Phone number</span>
                <input
                  value={orderForm.customerPhone}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, customerPhone: event.target.value }))
                  }
                  placeholder="0803 000 0000"
                  required
                />
              </label>
              <label className="field">
                <span>City</span>
                <select
                  value={orderForm.cityId}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, cityId: event.target.value }))
                  }
                >
                  {CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field field-wide">
                <span>Delivery address</span>
                <input
                  value={orderForm.deliveryAddress}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, deliveryAddress: event.target.value }))
                  }
                  placeholder="Street, area and landmark"
                  required
                />
              </label>
              <label className="field field-wide">
                <span>Note for the brand (optional)</span>
                <input
                  value={orderForm.note}
                  onChange={(event) =>
                    setOrderForm((prev) => ({ ...prev, note: event.target.value }))
                  }
                  placeholder="Size, colour or delivery time"
                />
              </label>
            </div>
            <p className="form-note">
              Total: {formatNaira(Number(orderProduct.price) * Number(orderForm.quantity || 0))}.
              You pay the brand directly after they accept and call you.
            </p>
            <button type="submit" className="btn btn-primary" disabled={ordering}>
              <ShoppingBag size={16} aria-hidden="true" />
              {ordering ? 'Sending request…' : 'Send order request'}
            </button>
          </form>
        </section>
      )}

      {loading ? (
        <div className="empty-state">
          <h2>Loading young brand items…</h2>
        </div>
      ) : error ? (
        <div className="empty-state">
          <h2>Could not load items.</h2>
          <p>{error}</p>
        </div>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Shirt size={30} aria-hidden="true" />
          </div>
          <h2>No young brand items yet.</h2>
          <p>Approved clothing and accessories from young Nigerian brands will show here.</p>
          <Link to="/register/brand" className="btn btn-primary">
            Apply for a spot
          </Link>
        </div>
      ) : (
        <div className="property-grid">
          {products.map((product) => (
            <article className="property-card" key={product.id}>
              <div className="property-media">
                <img src={product.imageUrl} alt={product.name} loading="lazy" />
                <span className="property-badge">{brandCategoryLabel(product.category)}</span>
              </div>
              <div className="property-body">
                <strong className="property-title">{product.name}</strong>
                <span className="property-price">{formatNaira(product.price)}</span>
                <span className="property-agent">
                  {product.brand?.brandName}
                  {product.brand?.area ? ` · ${product.brand.area}` : ''}
                </span>
                {product.sizes && <span className="property-size">Sizes: {product.sizes}</span>}
                <span className="property-size">In stock: {product.stock}</span>
                <p className="form-note">{product.description}</p>
                {product.brand?.instagram && (
                  <span className="property-agent">Instagram: {product.brand.instagram}</span>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={product.stock < 1}
                  onClick={() => startOrder(product)}
                >
                  <ShoppingBag size={15} aria-hidden="true" />
                  {product.stock > 0 ? 'Order this piece' : 'Out of stock'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
