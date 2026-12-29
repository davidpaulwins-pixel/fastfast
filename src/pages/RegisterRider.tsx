import { useState, type FormEvent } from 'react';
import { ArrowRight, Bike } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import { useBankOptions } from '../hooks/useBankOptions';
import { registerRider } from '../lib/api';

interface RiderForm {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  bikeNumber: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

const INITIAL_FORM: RiderForm = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  cityId: 'lagos',
  bikeNumber: '',
  bankCode: '',
  accountNumber: '',
  accountName: '',
};

export function RegisterRider() {
  const { user, loading: authLoading, refresh } = useAuth();
  const banks = useBankOptions();
  const navigate = useNavigate();
  const [form, setForm] = useState<RiderForm>(INITIAL_FORM);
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

  const selectedBank = banks.find((bank) => bank.code === form.bankCode);

  function update<K extends keyof RiderForm>(field: K, value: RiderForm[K]) {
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
    if (form.bikeNumber.trim().length < 3) next.bikeNumber = 'Enter your bike or plate number.';
    if (!selectedBank) next.bankCode = 'Choose your bank.';
    if (!/^\d{10}$/.test(form.accountNumber.trim())) next.accountNumber = 'Enter a 10-digit account number.';
    if (form.accountName.trim().length < 2) next.accountName = 'Enter the account name.';

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      await registerRider({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        bikeNumber: form.bikeNumber.trim(),
        bankCode: form.bankCode,
        bankName: selectedBank?.name ?? '',
        accountNumber: form.accountNumber.trim(),
        accountName: form.accountName.trim(),
      });
      await refresh();
      navigate('/rider', { replace: true });
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not create your rider account.');
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid auth-grid-wide">
        <section className="auth-card">
          <span className="eyebrow">
            <Bike size={15} aria-hidden="true" /> Rider sign up
          </span>
          <h1>Start taking delivery jobs.</h1>
          <p className="auth-lede">
            Pick your city and add your payout bank account. Your rider account is active right
            away.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <div className="form-grid auth-form-grid">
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
                <span>Bike or plate number</span>
                <input
                  type="text"
                  name="bikeNumber"
                  value={form.bikeNumber}
                  onChange={(event) => update('bikeNumber', event.target.value)}
                  placeholder="e.g. LAG-482-QR"
                  autoComplete="off"
                />
                {errors.bikeNumber && <small className="field-error">{errors.bikeNumber}</small>}
              </label>
            </div>

            <div className="auth-subhead">
              <strong>Payout bank account</strong>
              <small>
                Your 85% delivery share is paid here through Paystack after you complete a delivery.
              </small>
            </div>
            <div className="form-grid auth-form-grid">
              <label className="field">
                <span>Bank</span>
                <select
                  name="bankCode"
                  value={form.bankCode}
                  onChange={(event) => update('bankCode', event.target.value)}
                >
                  <option value="">Choose your bank</option>
                  {banks.map((bank) => (
                    <option key={`${bank.code}-${bank.name}`} value={bank.code}>
                      {bank.name}
                    </option>
                  ))}
                </select>
                {errors.bankCode && <small className="field-error">{errors.bankCode}</small>}
              </label>
              <label className="field">
                <span>Account number</span>
                <input
                  type="text"
                  inputMode="numeric"
                  name="accountNumber"
                  value={form.accountNumber}
                  onChange={(event) => update('accountNumber', event.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10 digits"
                  autoComplete="off"
                />
                {errors.accountNumber && <small className="field-error">{errors.accountNumber}</small>}
              </label>
              <label className="field field-full">
                <span>Account name</span>
                <input
                  type="text"
                  name="accountName"
                  value={form.accountName}
                  onChange={(event) => update('accountName', event.target.value)}
                  placeholder="Name on the bank account"
                  autoComplete="off"
                />
                {errors.accountName && <small className="field-error">{errors.accountName}</small>}
              </label>
            </div>

            {submitError && (
              <div className="form-error" role="alert">
                {submitError}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create rider account'}{' '}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            <p className="form-note">
              Paystack verifies your bank account before your first payout. Make sure the account
              name matches your bank records.
            </p>
          </form>

          <div className="auth-links">
            <span>Already have an account?</span>
            <Link to="/login">Log in</Link>
            <Link to="/register/vendor">Sign up as a vendor</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">How riders earn</span>
          <h2>Accept a job. Deliver. Get paid.</h2>
          <ul className="auth-points">
            <li>See orders that are ready for pickup in your city.</li>
            <li>Accept a job, then mark each step as you go.</li>
            <li>Keep 85% of every delivery fee. The job card shows your share.</li>
            <li>Enter the customer&apos;s 4-digit code at handover to complete the delivery.</li>
            <li>Cash on delivery jobs show the cash to collect. Online paid jobs pay out by Paystack.</li>
          </ul>
          <p className="auth-note">
            Work only in the city on your account. Contact FASTFAST support to change your city.
          </p>
        </aside>
      </div>
    </div>
  );
}
