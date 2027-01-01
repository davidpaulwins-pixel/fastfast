import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Shirt } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import { registerBrand } from '../lib/api';

export function RegisterBrand() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    brandName: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    cityId: 'lagos',
    area: '',
    instagram: '',
    about: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user && user.role !== 'brand') return <Navigate to="/" replace />;

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await registerBrand({
        brandName: form.brandName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        area: form.area.trim(),
        instagram: form.instagram.trim() || undefined,
        about: form.about.trim() || undefined,
      });
      await refresh();
      navigate('/brand', { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create your brand account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow container">
      <Link to="/young-brands" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to young brands
      </Link>
      <div className="page-head">
        <span className="eyebrow">
          <Shirt size={15} aria-hidden="true" /> Young brand owners
        </span>
        <h1>Apply for a spot on FASTFAST.</h1>
        <p>
          Create your brand account, upload your clothing and accessories, and show them to
          Nigerians. FASTFAST checks every item before it goes live.
        </p>
      </div>
      {error && <div className="form-error">{error}</div>}
      <form className="form-card request-form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="field">
            <span>Brand name</span>
            <input
              value={form.brandName}
              onChange={(event) => update('brandName', event.target.value)}
              placeholder="e.g. Zee Young Wears"
              required
            />
          </label>
          <label className="field">
            <span>Your full name</span>
            <input
              value={form.fullName}
              onChange={(event) => update('fullName', event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Phone number</span>
            <input
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              placeholder="0803 000 0000"
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              placeholder="At least 8 characters"
              required
            />
          </label>
          <label className="field">
            <span>City</span>
            <select value={form.cityId} onChange={(event) => update('cityId', event.target.value)}>
              {CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Area</span>
            <input
              value={form.area}
              onChange={(event) => update('area', event.target.value)}
              placeholder="e.g. Yaba"
              required
            />
          </label>
          <label className="field">
            <span>Instagram handle (optional)</span>
            <input
              value={form.instagram}
              onChange={(event) => update('instagram', event.target.value)}
              placeholder="@yourbrand"
            />
          </label>
          <label className="field field-wide">
            <span>About your brand (optional)</span>
            <textarea
              rows={3}
              value={form.about}
              onChange={(event) => update('about', event.target.value)}
              placeholder="Tell buyers what you make and what makes your pieces special."
            />
          </label>
        </div>
        <p className="form-note">
          Payment scale: the brand keeps 90% of every sale. FASTFAST takes a 10% service fee when
          an order is completed.
        </p>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating brand account…' : 'Create brand account'}
        </button>
      </form>
    </div>
  );
}
