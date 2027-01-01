import { useState, type FormEvent } from 'react';
import { ArrowRight, BriefcaseBusiness } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { CITIES } from '../data';
import { registerProvider, type ProviderType } from '../lib/api';
import { PROVIDER_TYPES } from '../lib/services';

interface ProviderForm {
  serviceType: ProviderType;
  businessName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  address: string;
  description: string;
}

const INITIAL_FORM: ProviderForm = {
  serviceType: 'barber',
  businessName: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  cityId: 'lagos',
  area: '',
  address: '',
  description: '',
};

export function RegisterProvider() {
  const { user, loading: authLoading, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<ProviderForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'loading' | 'saved' | 'error'>('idle');
  const [locationMessage, setLocationMessage] = useState(
    'Allow location access so customers can see you on the map.',
  );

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

  function update<K extends keyof ProviderForm>(field: K, value: ProviderForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (form.businessName.trim().length < 2) next.businessName = 'Enter your business or shop name.';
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
      await registerProvider({
        serviceType: form.serviceType,
        businessName: form.businessName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        cityId: form.cityId,
        area: form.area.trim(),
        address: form.address.trim() || undefined,
        latitude: location?.latitude,
        longitude: location?.longitude,
        description: form.description.trim() || undefined,
      });
      await refresh();
      navigate('/provider', { replace: true });
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Could not create your provider account.');
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid auth-grid-wide">
        <section className="auth-card">
          <span className="eyebrow">
            <BriefcaseBusiness size={15} aria-hidden="true" /> Service provider sign up
          </span>
          <h1>List your shop or service.</h1>
          <p className="auth-lede">
            Barbers, ladies hair salons, nail salons, car wash vendors and mechanics can create an
            account. Your account is active right away.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="field">
              <span>What service do you offer?</span>
              <select
                name="serviceType"
                value={form.serviceType}
                onChange={(event) => update('serviceType', event.target.value as ProviderType)}
              >
                {PROVIDER_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.providerTitle}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-grid auth-form-grid">
              <label className="field">
                <span>Business or shop name</span>
                <input
                  type="text"
                  name="businessName"
                  value={form.businessName}
                  onChange={(event) => update('businessName', event.target.value)}
                  placeholder="e.g. Tunde Cuts"
                  autoComplete="organization"
                />
                {errors.businessName && <small className="field-error">{errors.businessName}</small>}
              </label>
              <label className="field">
                <span>Your full name</span>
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
                <span>Area</span>
                <input
                  type="text"
                  name="area"
                  value={form.area}
                  onChange={(event) => update('area', event.target.value)}
                  placeholder="e.g. Yaba"
                />
                {errors.area && <small className="field-error">{errors.area}</small>}
              </label>
              <label className="field">
                <span>Street address (optional)</span>
                <input
                  type="text"
                  name="address"
                  value={form.address}
                  onChange={(event) => update('address', event.target.value)}
                  placeholder="Shop address or where you work"
                />
               </label>
               <div className="field field-full">
                 <span>Shop location on map (optional)</span>
                 <button
                   type="button"
                   className="btn btn-ghost"
                   disabled={locationStatus === 'loading'}
                   onClick={() => {
                     if (!('geolocation' in navigator)) {
                       setLocationStatus('error');
                       setLocationMessage('This browser cannot get your location.');
                       return;
                     }
                     setLocationStatus('loading');
                     navigator.geolocation.getCurrentPosition(
                       (position) => {
                         setLocation({
                           latitude: position.coords.latitude,
                           longitude: position.coords.longitude,
                         });
                         setLocationStatus('saved');
                         setLocationMessage('Location saved. Customers can find you on the map.');
                       },
                       () => {
                         setLocationStatus('error');
                         setLocationMessage('Location was not allowed. You can still register without it.');
                       },
                       { enableHighAccuracy: true, timeout: 15000 },
                     );
                   }}
                 >
                   {locationStatus === 'loading'
                     ? 'Getting location…'
                     : locationStatus === 'saved'
                       ? 'Location saved'
                       : 'Use my location'}
                 </button>
                 <small className="field-note">{locationMessage}</small>
               </div>
               <label className="field field-full">
                 <span>Short description (optional)</span>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={(event) => update('description', event.target.value)}
                  placeholder="Tell customers what you do, your hours, or your price range."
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
              {submitting ? 'Creating account…' : 'Create provider account'}{' '}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>

          <div className="auth-links">
            <span>Already have an account?</span>
            <Link to="/login">Log in</Link>
            <Link to="/register/vendor">Sign up as a store vendor</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">How it works</span>
          <h2>Customers near you send requests.</h2>
          <ul className="auth-points">
            <li>See requests from customers in your city for your service.</li>
            <li>Accept a request. The customer then sees your shop name and phone number.</li>
            <li>Call the customer and agree on the time and price.</li>
            <li>Mark the request completed when the job is done.</li>
            <li>Your shop also shows on the FASTFAST services page.</li>
          </ul>
          <p className="auth-note">
            FASTFAST does not take payment for service requests. You and the customer agree on
            payment when you speak.
          </p>
        </aside>
      </div>
    </div>
  );
}
