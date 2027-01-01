import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  IdCard,
  Landmark,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { PLATFORM_PAYOUT } from '../config';
import { dashboardPath, useAuth } from '../context/AuthContext';
import { PAYMENT_LABELS, getCity } from '../data';
import {
  approveProperty,
  approveVendor,
  confirmPropertyFee,
  finalizePayout,
  getAdminOverview,
  markPropertySuccessFeePaid,
  refreshPayouts,
  rejectBuyer,
  rejectProperty,
  rejectVendor,
  resendPayoutOtp,
  runPayouts,
  verifyBuyer,
  type AdminOverview,
  type LedgerStatus,
  type PayoutResult,
} from '../lib/api';
import {
  buyerVerificationStatusLabel,
  propertyDocumentKindLabel,
  propertyStatusLabel,
  successFeeLabel,
  verificationStatusLabel,
} from '../lib/realEstate';
import { formatDate, formatNaira } from '../lib/format';
import { orderStatusLabel } from '../lib/orderStatus';

const LEDGER_LABELS: Record<LedgerStatus, string> = {
  available: 'Ready for payout',
  processing: 'Processing',
  paid: 'Paid',
  manual: 'Manual / cash',
  creator: 'Creator pool',
  platform: 'Platform',
};

export function AdminDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [busyVendorId, setBusyVendorId] = useState<number | null>(null);
  const [busyPropertyId, setBusyPropertyId] = useState<string | null>(null);
  const [busyBuyerId, setBusyBuyerId] = useState<number | null>(null);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutResult, setPayoutResult] = useState<PayoutResult | null>(null);
  const [otpValues, setOtpValues] = useState<Record<number, string>>({});
  const [otpBusy, setOtpBusy] = useState<{ entryId: number; action: 'finalize' | 'resend' } | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const result = await getAdminOverview();
      setOverview(result);
      setError('');
    } catch (caught) {
      if (!silent) {
        setError(caught instanceof Error ? caught.message : 'Could not load the admin overview.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    void load();
    const timer = window.setInterval(() => void load(true), 30000);
    return () => window.clearInterval(timer);
  }, [user, load]);

  if (authLoading) {
    return (
      <div className="container page">
        <div className="empty-state">
          <h2>Loading the admin console…</h2>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to={dashboardPath(user.role)} replace />;

  const otpEntries = (overview?.ledger ?? []).filter(
    (entry) => entry.status === 'processing' && entry.otpRequired,
  );

  async function refresh() {
    setActionError('');
    await load(true);
  }

  async function handleVendor(vendorId: number, action: 'approve' | 'reject') {
    setBusyVendorId(vendorId);
    setActionError('');
    setMessage('');
    try {
      if (action === 'approve') {
        await approveVendor(vendorId);
        setMessage('Vendor approved. They can log in now.');
      } else {
        await rejectVendor(vendorId);
        setMessage('Vendor application rejected. The store is free to claim again.');
      }
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this vendor.');
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleProperty(
    propertyId: string,
    action: 'confirm-fee' | 'approve' | 'reject' | 'success-fee-paid',
  ) {
    setBusyPropertyId(propertyId);
    setActionError('');
    setMessage('');
    try {
      if (action === 'confirm-fee') {
        await confirmPropertyFee(propertyId);
        setMessage('Service fee confirmed. The listing is now waiting for proof review.');
      } else if (action === 'approve') {
        await approveProperty(propertyId);
        setMessage('Property listing approved and published.');
      } else if (action === 'reject') {
        await rejectProperty(propertyId);
        setMessage('Property listing rejected. The agent can see the note.');
      } else {
        await markPropertySuccessFeePaid(propertyId);
        setMessage('Success fee marked as paid.');
      }
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this property.');
    } finally {
      setBusyPropertyId(null);
    }
  }

  async function handleBuyer(userId: number, action: 'verify' | 'reject') {
    setBusyBuyerId(userId);
    setActionError('');
    setMessage('');
    try {
      if (action === 'verify') {
        await verifyBuyer(userId);
        setMessage('Buyer identity verified. They can now contact agents.');
      } else {
        await rejectBuyer(userId);
        setMessage('Buyer identity check rejected. The buyer can see the note.');
      }
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update this buyer.');
    } finally {
      setBusyBuyerId(null);
    }
  }

  async function handlePayouts(kind: 'run' | 'refresh') {
    setPayoutBusy(true);
    setActionError('');
    setMessage('');
    setPayoutResult(null);
    try {
      const result = kind === 'run' ? await runPayouts() : await refreshPayouts();
      setPayoutResult(result);
      setOverview((prev) =>
        prev ? { ...prev, ledgerSummary: result.ledgerSummary, ledger: result.ledger } : prev,
      );
      await load(true);
      if (kind === 'run') {
        const otpOutcome = result.results.find((row) => row.requiresOtp);
        if (otpOutcome) {
          setMessage(
            `Paystack needs a one-time code for payout #${otpOutcome.entryId}. Enter it below to finish that payout.${
              result.remaining ? ` ${result.remaining} more payout(s) are still ready.` : ''
            }`,
          );
        } else {
          setMessage(
            `Paystack payout run finished: ${result.sent ?? 0} sent, ${result.failed ?? 0} failed.${
              result.remaining ? ` ${result.remaining} left for the next run.` : ''
            }`,
          );
        }
      } else if (result.results.some((row) => row.requiresOtp)) {
        setMessage('Paystack still needs a one-time code for one payout. Enter it below.');
      } else {
        setMessage(`Checked ${result.checked ?? 0} transfer${result.checked === 1 ? '' : 's'} with Paystack.`);
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Paystack payout request failed.');
    } finally {
      setPayoutBusy(false);
    }
  }

  async function handleFinalizeOtp(entryId: number) {
    const otp = (otpValues[entryId] || '').replace(/\s+/g, '');
    if (!/^\d{4,8}$/.test(otp)) {
      setActionError('Enter the numeric one-time code from Paystack.');
      return;
    }
    setOtpBusy({ entryId, action: 'finalize' });
    setActionError('');
    setMessage('');
    setPayoutResult(null);
    try {
      const result = await finalizePayout(entryId, otp);
      setPayoutResult(result);
      setOverview((prev) =>
        prev ? { ...prev, ledgerSummary: result.ledgerSummary, ledger: result.ledger } : prev,
      );
      setOtpValues((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
      await load(true);
      const outcome = result.results[0];
      if (outcome?.ok) {
        setMessage(
          outcome.status === 'paid'
            ? `Payout #${entryId} is paid.`
            : `One-time code accepted. Paystack is processing payout #${entryId}. Use “Check processing” to confirm it.`,
        );
      } else {
        setActionError(outcome?.error || 'Paystack could not finish this payout.');
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not confirm the one-time code.');
      await load(true);
    } finally {
      setOtpBusy(null);
    }
  }

  async function handleResendOtp(entryId: number) {
    setOtpBusy({ entryId, action: 'resend' });
    setActionError('');
    setMessage('');
    try {
      const result = await resendPayoutOtp(entryId);
      setOverview((prev) =>
        prev ? { ...prev, ledgerSummary: result.ledgerSummary, ledger: result.ledger } : prev,
      );
      setMessage(result.message);
      await load(true);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not resend the one-time code.');
    } finally {
      setOtpBusy(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="container page dashboard-page">
      <div className="dashboard-head">
        <div>
          <span className="eyebrow">
            <ShieldCheck size={15} aria-hidden="true" /> Admin console
          </span>
          <h1>FASTFAST operations</h1>
          <p>Approve vendors, watch orders, and send Paystack payouts for completed orders.</p>
        </div>
        <div className="dashboard-head-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void handleLogout()}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      </div>

      {loading && !overview ? (
        <div className="empty-state">
          <h2>Loading the admin overview…</h2>
        </div>
      ) : !overview ? (
        <div className="empty-state">
          <h2>Could not load the admin overview.</h2>
          <p>{error || 'Try again in a moment.'}</p>
        </div>
      ) : (
        <>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {actionError && (
            <div className="form-error" role="alert">
              {actionError}
            </div>
          )}
          {message && <div className="form-success">{message}</div>}

          <div className="dash-stats">
            <div className="dash-stat">
              <span className="dash-stat-icon">
                <CreditCard size={18} aria-hidden="true" />
              </span>
              <small>Online revenue paid</small>
              <strong>{formatNaira(overview.stats.onlineRevenue)}</strong>
              <span>{overview.stats.onlinePaidOrders} paid online order(s)</span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-gold">
                <Landmark size={18} aria-hidden="true" />
              </span>
              <small>Platform share held</small>
              <strong>{formatNaira(overview.ledgerSummary.platform)}</strong>
              <span>
                Settles to {PLATFORM_PAYOUT.provider} · {PLATFORM_PAYOUT.accountNumber}
              </span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-green">
                <Clock size={18} aria-hidden="true" />
              </span>
              <small>Ready for payout</small>
              <strong>{formatNaira(overview.ledgerSummary.available)}</strong>
              <span>
                {formatNaira(overview.ledgerSummary.processing)} processing ·{' '}
                {formatNaira(overview.ledgerSummary.paid)} paid
              </span>
            </div>
            <div className="dash-stat">
              <span className="dash-stat-icon dash-stat-icon-grey">
                <Users size={18} aria-hidden="true" />
              </span>
              <small>Vendors waiting</small>
              <strong>{overview.stats.vendorsPending}</strong>
              <span>
                {overview.stats.vendorsActive} active vendor(s) · {overview.stats.ridersActive} rider(s)
              </span>
            </div>
          </div>

          <div className="dash-info-strip">
            <span>
              <strong>Platform payout account:</strong> {PLATFORM_PAYOUT.provider} ·{' '}
              {PLATFORM_PAYOUT.accountNumber}
            </span>
            <span>
              <strong>Cash orders:</strong> {overview.stats.codOrders} ·{' '}
              {formatNaira(overview.ledgerSummary.manual)} manual
            </span>
            <span className="dash-info-note">
              Set the OPAY account as your settlement account in the Paystack dashboard. Platform
              share stays in Paystack and settles there.
            </span>
          </div>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Vendor approvals</span>
                <h2>Accounts waiting for review</h2>
              </div>
              <span className="dash-count">{overview.pendingVendors.length} waiting</span>
            </div>
            {overview.pendingVendors.length === 0 ? (
              <div className="dash-empty">
                <h3>No vendor accounts are waiting.</h3>
                <p>New vendor sign-ups appear here for approval.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {overview.pendingVendors.map((vendor) => (
                  <article className="dash-card" key={vendor.id}>
                    <div className="dash-card-head">
                      <div>
                        <span className="order-id">{vendor.storeName}</span>
                        <span className="order-date">
                          Applied {formatDate(vendor.createdAt)}
                        </span>
                      </div>
                      <span className="status-pill status-pending">Pending</span>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-meta">
                        <span>Applicant: {vendor.fullName}</span>
                        <span>Email: {vendor.email}</span>
                        <span>Phone: {vendor.phone}</span>
                        <span>
                          City: {getCity(vendor.cityId).name} · Payout: {vendor.bankName} ····
                          {vendor.accountLast4} · {vendor.accountName}
                        </span>
                      </div>
                      <div className="dash-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyVendorId === vendor.id}
                          onClick={() => void handleVendor(vendor.id, 'approve')}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" />
                          {busyVendorId === vendor.id ? 'Saving…' : 'Approve vendor'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busyVendorId === vendor.id}
                          onClick={() => void handleVendor(vendor.id, 'reject')}
                        >
                          <XCircle size={16} aria-hidden="true" /> Reject
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Buyers</span>
                <h2>Buyer identity checks</h2>
              </div>
              <span className="dash-count">{overview.buyerVerifications.length} buyer(s)</span>
            </div>
            {overview.buyerVerifications.length === 0 ? (
              <div className="dash-empty">
                <h3>No buyer identity checks yet.</h3>
                <p>Buyers who submit their ID for property contact appear here.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {overview.buyerVerifications.map((buyer) => (
                  <article className="dash-card" key={buyer.userId}>
                    <div className="dash-card-head">
                      <div className="order-card-id">
                        <span className="order-id">{buyer.fullLegalName}</span>
                        <span className="order-date">
                          Buyer #{buyer.userId} · {buyer.accountEmail}
                        </span>
                      </div>
                      <span
                        className={`status-pill ${
                          buyer.status === 'verified' ? 'status-done' : 'status-pending'
                        }`}
                      >
                        {buyerVerificationStatusLabel(buyer.status)}
                      </span>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-meta">
                        <span>Account name: {buyer.accountName}</span>
                        <span>Account phone: {buyer.accountPhone}</span>
                        <span>Legal name: {buyer.fullLegalName}</span>
                        <span>Phone: {buyer.phone}</span>
                        <span>
                          ID: {buyer.idType.replace('_', ' ')} · {buyer.idNumber}
                        </span>
                        <span>Address: {buyer.address}</span>
                        <span>
                          Next of kin: {buyer.nextOfKinName} · {buyer.nextOfKinPhone}
                        </span>
                        <span>Submitted: {formatDate(buyer.submittedAt)}</span>
                        <span>ID file: {buyer.documentFileName}</span>
                        {buyer.reviewNote && <span>Review note: {buyer.reviewNote}</span>}
                      </div>
                      <div className="admin-doc-list">
                        {buyer.userId !== undefined && (
                          <a
                            href={`/api/admin/buyer-verifications/${buyer.userId}/document`}
                            target="_blank"
                            rel="noreferrer"
                            className="admin-doc-link"
                          >
                            <IdCard size={14} aria-hidden="true" /> View ID document
                          </a>
                        )}
                      </div>
                      {buyer.status === 'pending' && buyer.userId !== undefined && (
                        <div className="dash-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyBuyerId === buyer.userId}
                            onClick={() => void handleBuyer(buyer.userId as number, 'verify')}
                          >
                            <CheckCircle2 size={16} aria-hidden="true" />
                            {busyBuyerId === buyer.userId ? 'Saving…' : 'Verify buyer'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busyBuyerId === buyer.userId}
                            onClick={() => void handleBuyer(buyer.userId as number, 'reject')}
                          >
                            <XCircle size={16} aria-hidden="true" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Real estate</span>
                <h2>Agent listings and fees</h2>
              </div>
              <span className="dash-count">{overview.properties.length} listing(s)</span>
            </div>
            {overview.properties.length === 0 ? (
              <div className="dash-empty">
                <h3>No property listings yet.</h3>
                <p>New listings from real estate agents appear here for fee check and approval.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {overview.properties.map((property) => (
                  <article className="dash-card" key={property.id}>
                    <div className="dash-card-head">
                      <div className="order-card-id">
                        <span className="order-id">{property.title}</span>
                        <span className="order-date">
                          {property.id} · {property.propertyType === 'land' ? 'Land' : 'House'} ·{' '}
                          {getCity(property.cityId).name}
                        </span>
                      </div>
                      <span
                        className={`status-pill ${
                          property.status === 'active' || property.status === 'sold'
                            ? 'status-done'
                            : 'status-pending'
                        }`}
                      >
                        {propertyStatusLabel(property.status)}
                      </span>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-meta">
                        <span>
                          Agent: {property.agent?.name} · {property.agent?.agencyName}
                        </span>
                        <span>Email: {property.agent?.email}</span>
                        <span>Phone: {property.agent?.phone}</span>
                        <span>
                          {property.area}, {property.location}, {property.cityName}
                        </span>
                        <span>
                          Size: {property.size} · Price: {formatNaira(property.price)}
                        </span>
                        <span>
                          Service fee: {formatNaira(property.feeAmount ?? 0)} ·{' '}
                          {property.feeStatus === 'paid'
                            ? `Paid${property.paidAt ? ` ${formatDate(property.paidAt)}` : ''}`
                            : 'Unpaid'}
                        </span>
                        {property.verificationStatus && (
                          <span>
                            Verification: {verificationStatusLabel(property.verificationStatus)}
                          </span>
                        )}
                        {property.successFee ? (
                          <span>
                            Success fee: {formatNaira(property.successFee)} ·{' '}
                            {successFeeLabel(property.successFeeStatus)}
                          </span>
                        ) : null}
                      </div>
                      <p className="form-note">
                        <strong>Proof stated by agent:</strong> {property.proofNote}
                      </p>
                      {property.documents && property.documents.length > 0 && (
                        <div className="admin-doc-list">
                          {property.documents.map((doc) => (
                            <a
                              key={doc.id}
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="admin-doc-link"
                            >
                              <FileText size={14} aria-hidden="true" />{' '}
                              {propertyDocumentKindLabel(doc.kind)}: {doc.fileName}
                            </a>
                          ))}
                        </div>
                      )}
                      {property.reviewNote && (
                        <p className="form-note">
                          <strong>Review note:</strong> {property.reviewNote}
                        </p>
                      )}
                      <div className="dash-actions">
                        {property.feeStatus !== 'paid' && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyPropertyId === property.id}
                            onClick={() => void handleProperty(property.id, 'confirm-fee')}
                          >
                            {busyPropertyId === property.id ? 'Saving…' : 'Confirm ₦150,000 fee'}
                          </button>
                        )}
                        {property.feeStatus === 'paid' &&
                          property.status !== 'active' &&
                          property.status !== 'sold' &&
                          (property.verificationStatus === 'submitted' ||
                          property.verificationStatus === 'verified' ? (
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busyPropertyId === property.id}
                              onClick={() => void handleProperty(property.id, 'approve')}
                            >
                              <CheckCircle2 size={16} aria-hidden="true" />
                              {busyPropertyId === property.id ? 'Saving…' : 'Approve and publish'}
                            </button>
                          ) : (
                            <span className="form-note">
                              Waiting for the agent to upload and submit pictures and proof.
                            </span>
                          ))}
                        {property.status !== 'sold' && property.status !== 'rejected' && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busyPropertyId === property.id}
                            onClick={() => void handleProperty(property.id, 'reject')}
                          >
                            <XCircle size={16} aria-hidden="true" /> Reject
                          </button>
                        )}
                        {property.status === 'sold' && property.successFeeStatus === 'due' && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyPropertyId === property.id}
                            onClick={() => void handleProperty(property.id, 'success-fee-paid')}
                          >
                            {busyPropertyId === property.id ? 'Saving…' : 'Mark success fee paid'}
                          </button>
                        )}
                        {property.status === 'active' && (
                          <Link
                            to={`/property/${encodeURIComponent(property.id)}`}
                            className="btn btn-ghost"
                          >
                            View listing
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Riders</span>
                <h2>All rider accounts</h2>
              </div>
              <span className="dash-count">{overview.riders.length} rider(s)</span>
            </div>
            {overview.riders.length === 0 ? (
              <div className="dash-empty">
                <h3>No rider accounts yet.</h3>
                <p>New rider sign-ups appear here.</p>
              </div>
            ) : (
              <div className="vendor-orders">
                {overview.riders.map((rider) => (
                  <article className="dash-card" key={rider.id}>
                    <div className="dash-card-head">
                      <div>
                        <span className="order-id">{rider.fullName}</span>
                        <span className="order-date">
                          Joined {formatDate(rider.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`status-pill ${
                          rider.status === 'active' ? 'status-done' : 'status-pending'
                        }`}
                      >
                        {rider.status === 'active' ? 'Active' : rider.status}
                      </span>
                    </div>
                    <div className="dash-card-body">
                      <div className="dash-meta">
                        <span>Email: {rider.email}</span>
                        <span>Phone: {rider.phone}</span>
                        {rider.cityId && <span>City: {getCity(rider.cityId).name}</span>}
                        {rider.bikeNumber && <span>Bike: {rider.bikeNumber}</span>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Money out</span>
                <h2>Paystack payouts</h2>
              </div>
              <span className={`live-chip ${overview.paystackConfigured ? '' : 'live-chip-off'}`}>
                {overview.paystackConfigured ? 'Paystack connected' : 'Paystack not connected'}
              </span>
            </div>
            <div className="payout-panel">
              <div className="payout-panel-copy">
                <p>
                  Send available vendor and rider shares to their verified bank accounts through
                  Paystack Transfers. Only online paid orders become available here. Cash orders
                  stay in the manual bucket.
                </p>
                {!overview.paystackConfigured && (
                  <p className="form-note">
                    Add <strong>PAYSTACK_SECRET_KEY</strong> to the server environment and restart
                    the server to turn on payouts.
                  </p>
                )}
                <p className="form-note">
                  If Paystack requires a one-time code (OTP) for transfers, the first payout pauses
                  under “Paystack is waiting for a one-time code” below. Paystack sends the code to the
                  phone number or email on your Paystack account. Enter it there to finish the payout.
                  Use “Resend code” if it does not arrive. To make payouts automatic, turn off transfer
                  OTP in your Paystack settings.
                </p>
              </div>
              <div className="payout-panel-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    payoutBusy || otpBusy !== null || !overview.paystackConfigured || otpEntries.length > 0
                  }
                  title={
                    otpEntries.length > 0
                      ? 'Finish the payout waiting for a one-time code first.'
                      : undefined
                  }
                  onClick={() => void handlePayouts('run')}
                >
                  <Banknote size={16} aria-hidden="true" />
                  {payoutBusy ? 'Talking to Paystack…' : 'Send payouts'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={payoutBusy || otpBusy !== null || !overview.paystackConfigured}
                  onClick={() => void handlePayouts('refresh')}
                >
                  <RefreshCw size={16} aria-hidden="true" /> Check processing
                </button>
              </div>
            </div>
            {otpEntries.length > 0 && (
              <div
                className="payout-otp-panel"
                role="region"
                aria-label="Payouts needing a one-time code"
              >
                <strong>Paystack is waiting for a one-time code</strong>
                <p>
                  Enter the one-time code (OTP) Paystack sent to the phone number or email on your
                  Paystack account. If you started this payout before this screen was added, click
                  “Check processing” first to load the code box. “Send payouts” stays locked until
                  this payout is finished, so Paystack does not start more codes.
                </p>
                {otpEntries.map((entry) => (
                  <form
                    className="payout-otp-row"
                    key={entry.id}
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleFinalizeOtp(entry.id);
                    }}
                  >
                    <div className="payout-otp-info">
                      <span className="order-id">
                        Entry #{entry.id} · {entry.orderId}
                      </span>
                      <strong>
                        {formatNaira(entry.amount)} to {entry.partyName}
                      </strong>
                      {entry.note && <small className="table-note">{entry.note}</small>}
                    </div>
                    <div className="payout-otp-controls">
                      <label className="field payout-otp-field">
                        <span>One-time code</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={10}
                          placeholder="6-digit code"
                          aria-label={`One-time code for payout ${entry.id}`}
                          value={otpValues[entry.id] ?? ''}
                          onChange={(event) => {
                            setOtpValues((prev) => ({
                              ...prev,
                              [entry.id]: event.target.value.replace(/[^\d\s]/g, ''),
                            }));
                            setActionError('');
                          }}
                          disabled={otpBusy !== null || payoutBusy}
                        />
                      </label>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={otpBusy !== null || payoutBusy}
                      >
                        {otpBusy?.entryId === entry.id && otpBusy.action === 'finalize'
                          ? 'Confirming…'
                          : 'Confirm payout'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={otpBusy !== null || payoutBusy}
                        onClick={() => void handleResendOtp(entry.id)}
                      >
                        {otpBusy?.entryId === entry.id && otpBusy.action === 'resend'
                          ? 'Sending…'
                          : 'Resend code'}
                      </button>
                    </div>
                  </form>
                ))}
              </div>
            )}
            {payoutResult && payoutResult.results.length > 0 && (
              <ul className="payout-results">
                {payoutResult.results.map((result) => (
                  <li key={`${result.entryId}-${result.ok ? 'ok' : 'fail'}`} className={result.ok ? 'ok' : 'fail'}>
                    {result.ok
                      ? result.requiresOtp
                        ? `Entry #${result.entryId}: ${formatNaira(result.amount ?? 0)} to ${
                            result.payee ?? 'payee'
                          } waits for a one-time code from Paystack.`
                        : `Entry #${result.entryId}: ${formatNaira(result.amount ?? 0)} to ${
                            result.payee ?? 'payee'
                          } · ${result.status ?? 'sent'}`
                      : `Entry #${result.entryId}: ${result.error ?? 'failed'}`}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Recent orders</span>
                <h2>Latest customer orders</h2>
              </div>
              <span className="dash-count">{overview.recentOrders.length} shown</span>
            </div>
            {overview.recentOrders.length === 0 ? (
              <div className="dash-empty">
                <h3>No orders yet.</h3>
                <p>New customer orders appear here as soon as they are placed.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.recentOrders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <span className="order-id">{order.id}</span>
                          <small className="table-note">
                            {formatDate(order.createdAt)} · {getCity(order.cityId).name}
                          </small>
                        </td>
                        <td>{order.customerName}</td>
                        <td>
                          <strong>{formatNaira(order.total)}</strong>
                        </td>
                        <td>
                          {PAYMENT_LABELS[order.paymentMethod]}
                          <small className="table-note">
                            {order.paymentStatus === 'cod'
                              ? 'Cash on delivery'
                              : order.paymentStatus === 'paid'
                                ? 'Paid online'
                                : order.paymentStatus}
                          </small>
                        </td>
                        <td>{orderStatusLabel(order.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="dash-section">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Share ledger</span>
                <h2>Every share, every order</h2>
              </div>
              <span className="dash-count">{overview.ledger.length} latest entries</span>
            </div>
            {overview.ledger.length === 0 ? (
              <div className="dash-empty">
                <h3>No ledger entries yet.</h3>
                <p>Shares are recorded when a rider completes a delivery.</p>
              </div>
            ) : (
              <div className="table-wrap ledger-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Party</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th className="num-col">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.ledger.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <span className="order-id">{entry.orderId}</span>
                          {entry.note && <small className="table-note">{entry.note}</small>}
                        </td>
                        <td>
                          {entry.partyName}
                          {entry.partyEmail && <small className="table-note">{entry.partyEmail}</small>}
                        </td>
                        <td>{entry.partyType}</td>
                        <td>
                          <span className={`ledger-chip ledger-${entry.status}`}>
                            {LEDGER_LABELS[entry.status]}
                          </span>
                          {entry.otpRequired && (
                            <small className="table-note">Needs one-time code</small>
                          )}
                        </td>
                        <td className="num-col">
                          <strong>{formatNaira(entry.amount)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
