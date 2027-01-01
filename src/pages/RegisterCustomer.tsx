import { useState, type FormEvent } from 'react';
import { ArrowRight, ShoppingBag, UserRound } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { registerCustomer } from '../lib/api';

interface CustomerForm {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

const INITIAL_FORM: CustomerForm = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
};

export function RegisterCustomer() {
  const { user, loading: authLoading, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<CustomerForm>(INITIAL_FORM);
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

  function update(field: keyof CustomerForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(form.phone.replace(/[\s-]/g, ''))) {
      next.phone = 'Enter a valid Nigerian phone number, e.g. 0803 000 0000.';
    }
    if (form.password.length < 8) next.password = 'Use at least 8 characters.';

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      await registerCustomer({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
      });
      await refresh();
      navigate('/orders', { replace: true });
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not create your account.');
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid">
        <section className="auth-card">
          <span className="eyebrow">
            <UserRound size={15} aria-hidden="true" /> Customer sign up
          </span>
          <h1>Create your account.</h1>
          <p className="auth-lede">
            Save your details, place orders, and see all your orders in one place.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="field">
              <span>Full name</span>
              <input
                type="text"
                name="fullName"
                value={form.fullName}
                onChange={(event) => update('fullName', event.target.value)}
                placeholder="e.g. Tunde Adebayo"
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

            {submitError && (
              <div className="form-error" role="alert">
                {submitError}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create customer account'}{' '}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>

          <div className="auth-links">
            <span>Already have an account?</span>
            <Link to="/login">Log in</Link>
            <Link to="/register/vendor">Sign up as a vendor</Link>
            <Link to="/register/rider">Sign up as a rider</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">Your account</span>
          <h2>From the comfort of your home.</h2>
          <div className="auth-role-list">
            <div className="auth-role">
              <span className="auth-role-icon">
                <ShoppingBag size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>One place for your orders</strong>
                <p>Every order you place while logged in shows on your account page.</p>
              </div>
            </div>
          </div>
          <p className="auth-note">
            On the free demo, accounts can be removed when the server restarts.
          </p>
          <Link to="/" className="text-link text-link-light">
            Back to FASTFAST <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
