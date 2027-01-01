import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2 } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import { registerAgent } from '../lib/api';
import { PROOF_CONTACTS } from '../lib/realEstate';

interface AgentForm {
  agencyName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  address: string;
  about: string;
}

const INITIAL_FORM: AgentForm = {
  agencyName: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  cityId: 'lagos',
  area: '',
  address: '',
  about: '',
};

export function RegisterAgent() {
  const { user, loading: authLoading, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<AgentForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading…</h2>
        </div>
      </div>
    );
  }
  if (user) return <Navigate to={dashboardPath(user.role)} replace />;

  function update<K extends keyof AgentForm>(field: K, value: AgentForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (form.agencyName.trim().length < 2) next.agencyName = 'Enter your agency or business name.';
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(form.phone.replace(/[\s-]/g, ''))) {
      next.phone = 'Enter a valid Nigerian phone number, e.g. 0803 000 0000.';
    }
    if (form.password.length < 8) next.password = 'Use at least 8 characters.';
    if (form.area.trim().length < 2) next.area = 'Enter the area where you work.';

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      await registerAgent({
        agencyName: form.agencyName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        area: form.area.trim(),
        address: form.address.trim() || undefined,
        about: form.about.trim() || undefined,
      });
      await refresh();
      navigate('/agent', { replace: true });
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not create your agent account.');
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid auth-grid-wide">
        <section className="auth-card">
          <span className="eyebrow">
            <Building2 size={15} aria-hidden="true" /> Real estate agent sign up
          </span>
          <h1>Advertise houses and land.</h1>
          <p className="auth-lede">
            Create your agent account. You can create listings right away, then pay the service fee
            to send each listing for review.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <div className="form-grid auth-form-grid">
              <label className="field">
                <span>Agency or business name</span>
                <input
                  type="text"
                  name="agencyName"
                  value={form.agencyName}
                  onChange={(event) => update('agencyName', event.target.value)}
                  placeholder="e.g. DP Homes and Land"
                  autoComplete="organization"
                />
                {errors.agencyName && <small className="field-error">{errors.agencyName}</small>}
              </label>
              <label className="field">
                <span>Your full name</span>
                <input
                  type="text"
                  name="fullName"
                  value={form.fullName}
                  onChange={(event) => update('fullName', event.target.value)}
                  placeholder="e.g. Chinedu Okafor"
                  autoComplete="name"
                />
                {errors.fullName && <small className="field-error">{errors.fullName}</small>}
              </label>
              <label className="field">
                <span>Phone number</span>
                <input
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                  placeholder="0803 000 0000"
                  autoComplete="tel"
                />
                {errors.phone && <small className="field-error">{errors.phone}</small>}
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={(event) => update('email', event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
                {errors.email && <small className="field-error">{errors.email}</small>}
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={(event) => update('password', event.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
                {errors.password && <small className="field-error">{errors.password}</small>}
              </label>
              <label className="field">
                <span>Your city</span>
                <select
                  name="cityId"
                  value={form.cityId}
                  onChange={(event) => update('cityId', event.target.value)}
                >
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
                  type="text"
                  name="area"
                  value={form.area}
                  onChange={(event) => update('area', event.target.value)}
                  placeholder="e.g. Lekki"
                />
                {errors.area && <small className="field-error">{errors.area}</small>}
              </label>
              <label className="field">
                <span>Office address (optional)</span>
                <input
                  type="text"
                  name="address"
                  value={form.address}
                  onChange={(event) => update('address', event.target.value)}
                  placeholder="Office street and landmark"
                />
              </label>
              <label className="field field-full">
                <span>About your agency (optional)</span>
                <textarea
                  name="about"
                  value={form.about}
                  onChange={(event) => update('about', event.target.value)}
                  placeholder="Tell buyers about your agency and the areas you cover."
                  rows={3}
                />
              </label>
            </div>

            {submitError && (
              <div className="form-error" role="alert">
                {submitError}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create agent account'}{' '}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>

          <div className="auth-links">
            <span>Already have an account?</span>
            <Link to="/login">Log in</Link>
            <Link to="/real-estate">See houses and land</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">Simple pricing</span>
          <h2>₦150,000 per listing. 1% when it sells.</h2>
          <ul className="auth-points">
            <li>Pay a ₦150,000 service fee to advertise each house or land.</li>
            <li>Send proof of ownership and proof of business before your listing goes live.</li>
            <li>FASTFAST checks your proof, then publishes the listing for buyers.</li>
            <li>When the property sells, FASTFAST takes a 1% success fee from the sale price.</li>
            <li>Buyers call you directly. They pay you, not FASTFAST.</li>
          </ul>
          <div className="proof-notice">
            <strong>Where to send proof</strong>
            <p>
              Send your documents, payment proof and business details to{' '}
              <a href={`tel:${PROOF_CONTACTS.phones[0]}`}>{PROOF_CONTACTS.phones[0]}</a>,{' '}
              <a href={`tel:${PROOF_CONTACTS.phones[1]}`}>{PROOF_CONTACTS.phones[1]}</a> or{' '}
              <a href={`mailto:${PROOF_CONTACTS.email}`}>{PROOF_CONTACTS.email}</a>.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
