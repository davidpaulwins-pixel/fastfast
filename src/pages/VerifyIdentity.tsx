import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, IdCard, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getCustomerVerification,
  submitCustomerVerification,
  type BuyerIdType,
  type BuyerVerification,
} from '../lib/api';
import { BUYER_ID_TYPES, buyerVerificationStatusLabel } from '../lib/realEstate';
import { fileMimeType, readFileAsDataUrl, validateUploadFile } from '../lib/upload';
import { formatDate } from '../lib/format';

const EMPTY_FORM = {
  fullLegalName: '',
  phone: '',
  idType: 'nin' as BuyerIdType,
  idNumber: '',
  address: '',
  nextOfKinName: '',
  nextOfKinPhone: '',
};

export function VerifyIdentity() {
  const { user } = useAuth();
  const [verification, setVerification] = useState<BuyerVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user?.role !== 'customer') {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const response = await getCustomerVerification();
        setVerification(response.verification);
        if (response.verification) {
          setForm({
            fullLegalName: response.verification.fullLegalName,
            phone: response.verification.phone,
            idType: response.verification.idType,
            idNumber: response.verification.idNumber,
            address: response.verification.address,
            nextOfKinName: response.verification.nextOfKinName,
            nextOfKinPhone: response.verification.nextOfKinPhone,
          });
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not load your identity check.');
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.role]);

  function updateField(field: keyof typeof EMPTY_FORM, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!file) {
      setError('Choose a clear picture or PDF of your government ID.');
      return;
    }
    const invalid = validateUploadFile(file, true);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const response = await submitCustomerVerification({
        ...form,
        fileName: file.name,
        mimeType: fileMimeType(file),
        dataBase64: dataUrl,
      });
      setVerification(response.verification);
      setFile(null);
      setMessage('Your identity details are submitted. FASTFAST will check them.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not submit your identity details.');
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <Navigate to="/login" replace />;

  if (user.role !== 'customer') {
    return (
      <div className="page-narrow container">
        <div className="empty-state">
          <h2>Buyer identity checks are for customer accounts.</h2>
          <p>Log in with a customer account to verify your identity as a buyer.</p>
          <Link to="/" className="btn btn-primary">
            Go to home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-narrow container verify-page">
      <Link to="/real-estate" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to property
      </Link>

      <div className="page-head">
        <span className="eyebrow">Buyer identity check</span>
        <h1>Verify your identity before you contact an agent.</h1>
        <p>
          FASTFAST checks every buyer. This stops scammers. You cannot see an agent's phone number
          or email until your identity is verified.
        </p>
      </div>

      {error && <div className="form-error">{error}</div>}
      {message && <div className="form-success">{message}</div>}

      {loading ? (
        <div className="empty-state">
          <h2>Loading your identity check…</h2>
        </div>
      ) : verification?.status === 'verified' ? (
        <section className="dash-card">
          <div className="dash-card-head">
            <div className="order-card-id">
              <span className="order-id">Identity verified</span>
              <span className="order-date">
                Verified {verification.reviewedAt ? formatDate(verification.reviewedAt) : ''}
              </span>
            </div>
            <span className="status-pill status-done">
              <ShieldCheck size={14} aria-hidden="true" /> Verified
            </span>
          </div>
          <div className="dash-card-body">
            <p className="form-note">
              You can now open any property and call, WhatsApp or email the agent.
            </p>
            <Link to="/real-estate" className="btn btn-primary">
              Browse houses and land
            </Link>
          </div>
        </section>
      ) : verification?.status === 'pending' ? (
        <section className="dash-card">
          <div className="dash-card-head">
            <div className="order-card-id">
              <span className="order-id">Identity check submitted</span>
              <span className="order-date">
                Submitted {verification.submittedAt ? formatDate(verification.submittedAt) : ''}
              </span>
            </div>
            <span className="status-pill status-pending">
              {buyerVerificationStatusLabel(verification.status)}
            </span>
          </div>
          <div className="dash-card-body">
            <div className="dash-meta">
              <span>Name: {verification.fullLegalName}</span>
              <span>Phone: {verification.phone}</span>
              <span>ID: {verification.idType.replace('_', ' ')}</span>
              <span>Document: {verification.documentFileName}</span>
            </div>
            <p className="form-note">
              FASTFAST admin will check your details and ID document. Come back later to see the
              result.
            </p>
            <Link to="/real-estate" className="btn btn-ghost">
              Browse property while you wait
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="proof-notice">
            <strong>Your ID is private.</strong>
            <p>
              Only FASTFAST admin can see your ID document and details. Use your own correct
              details. Fake details are rejected.
            </p>
          </div>

          {verification?.status === 'rejected' && (
            <div className="form-error">
              Your last check was rejected. {verification.reviewNote || 'Send clear details.'} You
              can fix the details and submit again.
            </div>
          )}

          <form className="dash-card verify-form" onSubmit={handleSubmit}>
            <div className="dash-card-body">
              <div className="form-grid">
                <label className="field">
                  <span>Full legal name</span>
                  <input
                    value={form.fullLegalName}
                    onChange={(event) => updateField('fullLegalName', event.target.value)}
                    placeholder="As it appears on your ID"
                    required
                  />
                </label>
                <label className="field">
                  <span>Phone number</span>
                  <input
                    value={form.phone}
                    onChange={(event) => updateField('phone', event.target.value)}
                    placeholder="0803 000 0000"
                    required
                  />
                </label>
                <label className="field">
                  <span>ID type</span>
                  <select
                    value={form.idType}
                    onChange={(event) => updateField('idType', event.target.value)}
                  >
                    {BUYER_ID_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>ID number</span>
                  <input
                    value={form.idNumber}
                    onChange={(event) => updateField('idNumber', event.target.value)}
                    placeholder="Enter your ID number"
                    required
                  />
                </label>
                <label className="field field-wide">
                  <span>House address</span>
                  <input
                    value={form.address}
                    onChange={(event) => updateField('address', event.target.value)}
                    placeholder="Street, area, city, state"
                    required
                  />
                </label>
                <label className="field">
                  <span>Next of kin name</span>
                  <input
                    value={form.nextOfKinName}
                    onChange={(event) => updateField('nextOfKinName', event.target.value)}
                    placeholder="Family contact name"
                    required
                  />
                </label>
                <label className="field">
                  <span>Next of kin phone</span>
                  <input
                    value={form.nextOfKinPhone}
                    onChange={(event) => updateField('nextOfKinPhone', event.target.value)}
                    placeholder="0803 000 0000"
                    required
                  />
                </label>
              </div>

              <div className="upload-section">
                <div className="upload-section-head">
                  <span className="order-id">Government ID document</span>
                  <span className="form-note">
                    Clear picture or PDF. JPG, PNG, WEBP or PDF. 2 MB or less.
                  </span>
                </div>
                <label className="btn btn-ghost upload-label">
                  <Upload size={16} aria-hidden="true" />
                  {file ? file.name : 'Choose ID document'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(event) => setFile(event.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                <IdCard size={17} aria-hidden="true" />
                {busy ? 'Submitting…' : 'Submit identity check'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
