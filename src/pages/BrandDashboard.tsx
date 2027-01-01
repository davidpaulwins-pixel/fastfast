import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, LogOut, RefreshCw, Shirt, Upload, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  brandOrderAction,
  getBrandDashboard,
  uploadBrandProduct,
  type BrandDashboardResponse,
  type BrandOrder,
  type BrandProductCategory,
} from '../lib/api';
import { formatDate, formatNaira } from '../lib/format';
import {
  BRAND_FEE_RATE,
  brandCategoryLabel,
  brandFeeLabel,
  brandOrderStatusLabel,
  brandStatusLabel,
} from '../lib/community';
import { PLATFORM_PAYOUT } from '../config';
import { PROOF_CONTACTS } from '../lib/realEstate';
import { fileMimeType, readFileAsDataUrl, validateUploadFile } from '../lib/upload';

const EMPTY_FORM = {
  name: '',
  category: 'clothing' as BrandProductCategory,
  description: '',
  price: '',
  sizes: '',
  stock: '1',
};

export function BrandDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<BrandDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const result = await getBrandDashboard();
      setData(result);
      setError('');
    } catch (caught) {
      if (!silent) setError(caught instanceof Error ? caught.message : 'Could not load your brand account.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'brand') return;
    void load();
  }, [user, load]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your brand account…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'brand') return <Navigate to="/" replace />;

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function handleUploadProduct(event: FormEvent) {
    event.preventDefault();
    setActionError('');
    setMessage('');
    if (!imageFile) {
      setActionError('Choose a clear picture of the clothing or accessory.');
      return;
    }
    const invalid = validateUploadFile(imageFile, false);
    if (invalid) {
      setActionError(invalid);
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(imageFile);
      const response = await uploadBrandProduct({
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        price: Number(form.price),
        sizes: form.sizes.trim() || undefined,
        stock: Number(form.stock),
        fileName: imageFile.name,
        mimeType: fileMimeType(imageFile),
        dataBase64: dataUrl,
      });
      setMessage(`${response.product.name} uploaded. FASTFAST will check it before it goes live.`);
      setForm(EMPTY_FORM);
      setImageFile(null);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not upload this item.');
    } finally {
      setUploading(false);
    }
  }

  async function handleOrder(order: BrandOrder, action: 'accept' | 'decline' | 'complete') {
    setBusy(order.id);
    setActionError('');
    setMessage('');
    try {
      await brandOrderAction(order.id, action);
      setMessage(
        action === 'accept'
          ? 'Order accepted. Call the buyer to arrange delivery.'
          : action === 'decline'
            ? 'Order declined.'
            : `Order completed. FASTFAST service fee due: ${formatNaira(order.platformFee)}.`,
      );
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this order.');
    } finally {
      setBusy(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (loading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your brand account…</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <Shirt size={15} aria-hidden="true" /> Young brand dashboard
          </span>
          <h1>{data?.profile.brandName || user.brandName || 'Your brand'}</h1>
          <p>
            Upload your clothing and accessories. FASTFAST checks every piece before buyers see it.
            You keep {Math.round((1 - BRAND_FEE_RATE) * 100)}% of every sale.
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
          <strong>Brand:</strong> {data?.profile.brandName}
        </span>
        <span>
          <strong>City:</strong> {data?.profile.cityName}, {data?.profile.area}
        </span>
        <span>
          <strong>Payment scale:</strong> Brand keeps 90% · FASTFAST {Math.round(BRAND_FEE_RATE * 100)}%
        </span>
        <span>
          <strong>Fee payment:</strong> FASTFAST {PLATFORM_PAYOUT.provider} · {PLATFORM_PAYOUT.accountNumber}
        </span>
      </div>

      <div className="proof-notice">
        <strong>Upload clear pictures of your pieces.</strong>
        <p>
          Use your own original pictures. JPG, PNG or WEBP. 2 MB or less. Bad pictures or false
          items are rejected. Buyers pay you directly after you accept their order. When you mark an
          order completed, FASTFAST takes a {Math.round(BRAND_FEE_RATE * 100)}% service fee.
        </p>
      </div>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">New piece</span>
            <h2>Upload clothing or accessory</h2>
          </div>
        </div>
        <form className="form-card request-form-card" onSubmit={handleUploadProduct}>
          <div className="form-grid">
            <label className="field">
              <span>Item name</span>
              <input
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="e.g. Handmade Ankara Crop Top"
                required
              />
            </label>
            <label className="field">
              <span>Type</span>
              <select
                value={form.category}
                onChange={(event) => update('category', event.target.value)}
              >
                <option value="clothing">Clothing</option>
                <option value="accessories">Accessories</option>
              </select>
            </label>
            <label className="field">
              <span>Price in naira</span>
              <input
                type="number"
                min="500"
                value={form.price}
                onChange={(event) => update('price', event.target.value)}
                placeholder="e.g. 12000"
                required
              />
            </label>
            <label className="field">
              <span>Stock available</span>
              <input
                type="number"
                min="1"
                value={form.stock}
                onChange={(event) => update('stock', event.target.value)}
                required
              />
            </label>
            <label className="field field-wide">
              <span>Sizes or details (optional)</span>
              <input
                value={form.sizes}
                onChange={(event) => update('sizes', event.target.value)}
                placeholder="e.g. S, M, L · or one size"
              />
            </label>
            <label className="field field-wide">
              <span>Description</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                placeholder="Tell buyers about the material, fit and care."
                required
              />
            </label>
          </div>
          <label className="btn btn-ghost upload-label">
            <Upload size={16} aria-hidden="true" />
            {imageFile ? imageFile.name : 'Choose item picture'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setImageFile(event.target.files?.[0] || null)}
            />
          </label>
          <p className="form-note">
            After sale: brand gets {formatNaira(Number(form.price || 0) * 0.9)} and FASTFAST gets{' '}
            {formatNaira(Number(form.price || 0) * BRAND_FEE_RATE)} per piece.
          </p>
          <button type="submit" className="btn btn-primary" disabled={uploading}>
            <Upload size={16} aria-hidden="true" />
            {uploading ? 'Uploading…' : 'Upload for FASTFAST review'}
          </button>
        </form>
      </section>

      <section className="dash-section">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">Your pieces</span>
            <h2>Clothing and accessories</h2>
          </div>
          <span className="dash-count">{data?.products.length ?? 0} piece(s)</span>
        </div>
        {!data || data.products.length === 0 ? (
          <div className="dash-empty">
            <h3>No pieces uploaded yet.</h3>
            <p>Use the form above to upload your first item.</p>
          </div>
        ) : (
          <div className="property-grid">
            {data.products.map((product) => (
              <article className="property-card" key={product.id}>
                <div className="property-media">
                  <img src={product.imageUrl} alt={product.name} />
                  <span className="property-badge">{brandCategoryLabel(product.category)}</span>
                </div>
                <div className="property-body">
                  <strong className="property-title">{product.name}</strong>
                  <span className="property-price">{formatNaira(product.price)}</span>
                  <span className="property-size">
                    Stock: {product.stock} · {product.sizes || 'One size'}
                  </span>
                  <span
                    className={`status-pill ${
                      product.status === 'active' ? 'status-done' : 'status-pending'
                    }`}
                  >
                    {brandStatusLabel(product.status)}
                  </span>
                  {product.reviewNote && (
                    <p className="form-note">
                      <strong>Review note:</strong> {product.reviewNote}
                    </p>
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
            <span className="eyebrow">Orders</span>
            <h2>Buyer order requests</h2>
          </div>
          <span className="dash-count">{data?.orders.length ?? 0} order(s)</span>
        </div>
        {!data || data.orders.length === 0 ? (
          <div className="dash-empty">
            <h3>No orders yet.</h3>
            <p>Buyer order requests will appear here.</p>
          </div>
        ) : (
          <div className="vendor-orders">
            {data.orders.map((order) => (
              <article className="dash-card" key={order.id}>
                <div className="dash-card-head">
                  <div className="order-card-id">
                    <span className="order-id">{order.productName}</span>
                    <span className="order-date">
                      {order.id} · {formatDate(order.createdAt)} · {order.quantity} piece(s)
                    </span>
                  </div>
                  <span
                    className={`status-pill ${
                      order.status === 'accepted' || order.status === 'completed'
                        ? 'status-done'
                        : 'status-pending'
                    }`}
                  >
                    {brandOrderStatusLabel(order.status)}
                  </span>
                </div>
                <div className="dash-card-body">
                  <div className="dash-meta">
                    <span>Buyer: {order.customerName}</span>
                    <span>Phone: {order.customerPhone}</span>
                    <span>
                      Delivery: {order.deliveryAddress}, {order.cityName}
                    </span>
                    <span>
                      Total: {formatNaira(order.subtotal)} · Your share:{' '}
                      {formatNaira(order.brandShare)} · FASTFAST fee:{' '}
                      {formatNaira(order.platformFee)}
                    </span>
                    {order.note && <span>Note: {order.note}</span>}
                    <span>Service fee: {brandFeeLabel(order.feeStatus)}</span>
                  </div>
                  {order.feeStatus === 'due' && (
                    <div className="proof-notice">
                      <strong>Service fee due: {formatNaira(order.platformFee)}</strong>
                      <p>
                        Pay to FASTFAST {PLATFORM_PAYOUT.provider} ·{' '}
                        {PLATFORM_PAYOUT.accountNumber}, then send proof to{' '}
                        {PROOF_CONTACTS.phones[0]}, {PROOF_CONTACTS.phones[1]} or{' '}
                        {PROOF_CONTACTS.email}. Admin will mark the fee paid.
                      </p>
                    </div>
                  )}
                  <div className="dash-actions">
                    {order.status === 'requested' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy === order.id}
                          onClick={() => void handleOrder(order, 'accept')}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" />{' '}
                          {busy === order.id ? 'Saving…' : 'Accept order'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busy === order.id}
                          onClick={() => void handleOrder(order, 'decline')}
                        >
                          <XCircle size={16} aria-hidden="true" /> Decline
                        </button>
                      </>
                    )}
                    {order.status === 'accepted' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy === order.id}
                        onClick={() => void handleOrder(order, 'complete')}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />{' '}
                        {busy === order.id ? 'Saving…' : 'Mark completed'}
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
