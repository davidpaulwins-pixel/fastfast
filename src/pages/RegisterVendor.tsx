import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Store } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { CITIES, STORE_KIND_LABEL } from '../data';
import { useBankOptions } from '../hooks/useBankOptions';
import { getAvailableStores, registerVendor, type StoreOption } from '../lib/api';

interface VendorForm {
  storeId: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

const INITIAL_FORM: VendorForm = {
  storeId: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  cityId: 'lagos',
  bankCode: '',
  accountNumber: '',
  accountName: '',
};

export function RegisterVendor() {
  const { user, loading: authLoading } = useAuth();
  const banks = useBankOptions();
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [storesLoading, setStoresLoading] = useState(true);
  const [storesError, setStoresError] = useState('');
  const [form, setForm] = useState<VendorForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedStoreName, setSubmittedStoreName] = useState('');

  useEffect(() => {
    let active = true;
    getAvailableStores()
      .then((result) => {
        if (active) setStores(result.stores);
      })
      .catch((caught) => {
        if (active) {
          setStoresError(caught instanceof Error ? caught.message : 'Could not load the store list.');
        }
      })
      .finally(() => {
        if (active) setStoresLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const selectedStore = stores.find((store) => store.id === form.storeId);
  const selectedBank = banks.find((bank) => bank.code === form.bankCode);

  function update<K extends keyof VendorForm>(field: K, value: VendorForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  function chooseStore(storeId: string) {
    const store = stores.find((item) => item.id === storeId);
    setForm((prev) => ({
      ...prev,
      storeId,
      cityId: store && !store.cities.includes(prev.cityId) ? store.cities[0] ?? prev.cityId : prev.cityId,
    }));
    setErrors((prev) => ({ ...prev, storeId: '' }));
    setSubmitError('');
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (!form.storeId) next.storeId = 'Choose the store you run.';
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(form.phone.replace(/[\s-]/g, ''))) {
      next.phone = 'Enter a valid Nigerian phone number, e.g. 0803 000 0000.';
    }
    if (form.password.length < 8) next.password = 'Use at least 8 characters.';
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
      await registerVendor({
        storeId: form.storeId,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        bankCode: form.bankCode,
        bankName: selectedBank?.name ?? '',
        accountNumber: form.accountNumber.trim(),
        accountName: form.accountName.trim(),
      });
      setSubmittedStoreName(selectedStore?.name ?? 'your store');
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not create your vendor account.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedStoreName) {
    return (
      <div className="container page auth-page">
        <section className="auth-card auth-card-narrow auth-success">
          <span className="success-icon">
            <CheckCircle2 size={30} aria-hidden="true" />
          </span>
          <span className="eyebrow">Vendor application received</span>
          <h1>Your account is waiting for approval.</h1>
          <p>
            FASTFAST admin must approve your vendor account for <strong>{submittedStoreName}</strong>{' '}
            before you can log in. After approval, log in to see paid orders and update their
            status.
          </p>
          <div className="empty-actions">
            <Link to="/login" className="btn btn-primary">
              Go to login <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link to="/" className="btn btn-ghost">
              Back to home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="container page auth-page">
      <div className="auth-grid auth-grid-wide">
        <section className="auth-card">
          <span className="eyebrow">
            <Store size={15} aria-hidden="true" /> Vendor sign up
          </span>
          <h1>Open your vendor account.</h1>
          <p className="auth-lede">
            Claim the store you run on FASTFAST. Your account is reviewed by admin before it goes
            live.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="field">
              <span>Your store</span>
              <select
                name="storeId"
                value={form.storeId}
                onChange={(event) => chooseStore(event.target.value)}
                disabled={storesLoading || stores.length === 0}
              >
                <option value="">
                  {storesLoading
                    ? 'Loading stores…'
                    : stores.length === 0
                      ? 'No unclaimed stores are available'
                      : 'Choose a store'}
                </option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} · {STORE_KIND_LABEL[store.kind as keyof typeof STORE_KIND_LABEL] ?? store.kind}
                    {store.cities.length === 1 ? ` · ${CITIES.find((city) => city.id === store.cities[0])?.name ?? store.cities[0]}` : ' · Nationwide'}
                  </option>
                ))}
              </select>
              {errors.storeId && <small className="field-error">{errors.storeId}</small>}
              {storesError && <small className="field-error">{storesError}</small>}
            </label>

            <div className="form-grid auth-form-grid">
              <label className="field">
                <span>Full name</span>
                <input
                  type="text"
                  name="fullName"
                  value={form.fullName}
                  onChange={(event) => update('fullName', event.target.value)}
                  placeholder="e.g. Amaka Obi"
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
                  placeholder="store@example.com"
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
                <span>Primary city</span>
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
            </div>

            <div className="auth-subhead">
              <strong>Payout bank account</strong>
              <small>
                Your 82% share is paid here through Paystack. Use an account in the business name.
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
              {submitting ? 'Creating account…' : 'Create vendor account'}{' '}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            <p className="form-note">
              Vendor accounts need FASTFAST admin approval. You can log in after approval.
            </p>
          </form>

          <div className="auth-links">
            <span>Already have an account?</span>
            <Link to="/login">Log in</Link>
            <Link to="/register/rider">Sign up as a rider</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">What you get</span>
          <h2>Run your store from your phone.</h2>
          <ul className="auth-points">
            <li>See every paid order that includes your items.</li>
            <li>Mark orders as preparing, then ready for rider pickup.</li>
            <li>Keep 82% of your item sales. The receipt shows every share.</li>
            <li>Track your balance. FASTFAST sends Paystack payouts after delivery.</li>
          </ul>
          <p className="auth-note">
            Use the store details that match your business. Admin checks new vendor accounts before
            they go live.
          </p>
        </aside>
      </div>
    </div>
  );
}
