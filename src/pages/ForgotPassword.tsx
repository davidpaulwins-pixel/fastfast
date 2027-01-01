import { useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../lib/api';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setMessage('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await forgotPassword(email.trim());
      setMessage(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send the reset link. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid">
        <section className="auth-card">
          <span className="eyebrow">
            <KeyRound size={15} aria-hidden="true" /> Password reset
          </span>
          <h1>Forgot your password?</h1>
          <p className="auth-lede">
            Enter the email on your FASTFAST account. We will send you a link to choose a new
            password.
          </p>

          {message ? (
            <>
              <div className="form-success" role="status">
                <MailCheck size={18} aria-hidden="true" /> {message}
              </div>
              <div className="auth-links">
                <Link to="/login">Back to log in</Link>
              </div>
            </>
          ) : (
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
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send reset link'}
              </button>
            </form>
          )}

          <div className="auth-links">
            <Link to="/login">
              <ArrowLeft size={15} aria-hidden="true" /> Back to log in
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
