import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import { registerVenue } from '../lib/api';

export function RegisterVenue() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    businessName: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    cityId: 'lagos',
    area: '',
    address: '',
    about: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user && user.role !== 'venue') return <Navigate to="/" replace />;

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await registerVenue({
        businessName: form.businessName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        area: form.area.trim(),
        address: form.address.trim(),
        about: form.about.trim() || undefined,
      });
      await refresh();
      navigate('/venue', { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create your venue account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow container">
      <Link to="/party-venues" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to party venues
      </Link>
      <div className="page-head">
        <span className="eyebrow">
          <Building2 size={15} aria-hidden="true" /> Building owners
        </span>
        <h1>List your hall or party place.</h1>
        <p>
          Create an account, verify your ID and building papers, then list your space for parties
          and events. FASTFAST checks every owner before a venue goes live.
        </p>
      </div>
      {error && <div className="form-error">{error}</div>}
      <form className="form-card request-form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="field">
            <span>Building or business name</span>
            <input
              value={form.businessName}
              onChange={(event) => update('businessName', event.target.value)}
              placeholder="e.g. Grace Event Hall"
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
              placeholder="e.g. Ikeja"
              required
            />
          </label>
          <label className="field">
            <span>Building address</span>
            <input
              value={form.address}
              onChange={(event) => update('address', event.target.value)}
              placeholder="Street and building number"
              required
            />
          </label>
          <label className="field field-wide">
            <span>About the building (optional)</span>
            <textarea
              rows={3}
              value={form.about}
              onChange={(event) => update('about', event.target.value)}
              placeholder="Tell users about parking, rooms, power supply and rules."
            />
          </label>
        </div>
        <p className="form-note">
          You will upload your government ID, proof of ownership or lease, and business proof after
          sign-up. Users will write what they want to use your venue for before you accept.
        </p>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating venue account…' : 'Create venue account'}
        </button>
      </form>
    </div>
  );
}
