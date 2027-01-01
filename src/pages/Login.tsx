import { useState, type FormEvent } from 'react';
import { ArrowRight, Bike, BriefcaseBusiness, Building2, LockKeyhole, LogIn, ShieldCheck, Store, UserRound } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { dashboardPath, useAuth } from '../context/AuthContext';

export function Login() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading your account…</h2>
        </div>
      </div>
    );
  }

  if (user) return <Navigate to={dashboardPath(user.role)} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const loggedIn = await login(email.trim(), password);
      navigate(dashboardPath(loggedIn.role), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not log in. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid">
        <section className="auth-card">
          <span className="eyebrow">
            <LockKeyhole size={15} aria-hidden="true" /> Account login
          </span>
          <h1>Welcome back.</h1>
          <p className="auth-lede">
            Log in to see your orders as a customer, manage your store orders as a vendor, accept
            delivery jobs as a rider, or run the FASTFAST admin console.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                name="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                }}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                name="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                }}
                placeholder="Your password"
                autoComplete="current-password"
              />
            </label>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Logging in…' : 'Log in'} <LogIn size={17} aria-hidden="true" />
            </button>
          </form>

          <div className="auth-links">
            <Link to="/forgot-password">Forgot your password?</Link>
            <span>New to FASTFAST?</span>
            <Link to="/register/customer">Create a customer account</Link>
            <Link to="/register/vendor">Create a vendor account</Link>
            <Link to="/register/rider">Create a rider account</Link>
            <Link to="/register/provider">Create a service provider account</Link>
            <Link to="/register/agent">Create a real estate agent account</Link>
            <Link to="/register/brand">Create a young brand account</Link>
            <Link to="/register/venue">Create a building owner account</Link>
          </div>
        </section>

        <aside className="auth-side">
          <span className="eyebrow">One account for everyone</span>
          <h2>Shop, sell, ride, serve or list property with FASTFAST.</h2>
          <div className="auth-role-list">
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-orange">
                <UserRound size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Customers</strong>
                <p>Create an account, place orders, and find all your orders in one place.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon">
                <Store size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Vendors</strong>
                <p>See paid orders, mark items as preparing or ready, and track your 82% share.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-orange">
                <Bike size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Riders</strong>
                <p>Accept jobs in your city, follow each delivery step, and track your 85% share.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-orange">
                <BriefcaseBusiness size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Service providers</strong>
                <p>Barbers, hair salons, nail salons, car wash and mechanics accept requests.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-dark">
                <Building2 size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Real estate agents</strong>
                <p>
                  Advertise houses and land. Pay ₦150,000 per listing, upload proof, and pay 1% when
                  it sells.
                </p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-orange">
                <Store size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Young clothing brands</strong>
                <p>Apply for a spot, upload clothing and accessories, and keep 90% of every sale.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-orange">
                <Building2 size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Building owners</strong>
                <p>Verify your ID and building papers, list your hall, and receive booking requests.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-dark">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Property buyers</strong>
                <p>Verify your identity before you contact an agent or book an inspection.</p>
              </div>
            </div>
            <div className="auth-role">
              <span className="auth-role-icon auth-role-icon-dark">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>Admin</strong>
                <p>Approve vendor accounts and send Paystack payouts for completed orders.</p>
              </div>
            </div>
          </div>
          <p className="auth-note">
            New vendor accounts wait for admin approval. Rider accounts are active right away.
          </p>
          <Link to="/" className="text-link text-link-light">
            Back to FASTFAST <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
