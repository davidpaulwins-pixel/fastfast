import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, LockKeyhole } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../lib/api';

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reset your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page auth-page">
      <div className="auth-grid">
        <section className="auth-card">
          <span className="eyebrow">
            <LockKeyhole size={15} aria-hidden="true" /> New password
          </span>
          <h1>Choose a new password.</h1>
          <p className="auth-lede">
            Use at least 8 characters. After this, you can log in with your new password.
          </p>

          {!token ? (
            <>
              <div className="form-error" role="alert">
                This reset link is not valid. Request a new one from the log in page.
              </div>
              <div className="auth-links">
                <Link to="/forgot-password">Request a new link</Link>
              </div>
            </>
          ) : done ? (
            <>
              <div className="form-success" role="status">
                <CheckCircle2 size={18} aria-hidden="true" /> Password updated. Log in with your new
                password.
              </div>
              <Link to="/login" className="btn btn-primary btn-block">
                Go to log in
              </Link>
            </>
          ) : (
            <form className="auth-form" onSubmit={submit} noValidate>
              <label className="field">
                <span>New password</span>
                <input
                  type="password"
                  name="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError('');
                  }}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
              </label>
              <label className="field">
                <span>Repeat new password</span>
                <input
                  type="password"
                  name="confirm"
                  value={confirm}
                  onChange={(event) => {
                    setConfirm(event.target.value);
                    setError('');
                  }}
                  placeholder="Type the password again"
                  autoComplete="new-password"
                />
              </label>
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Saving…' : 'Save new password'}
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
