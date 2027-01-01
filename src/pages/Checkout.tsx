import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  Clock,
  CreditCard,
  Landmark,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { STORE_MAP, getCity } from '../data';
import { getConfig } from '../lib/api';
import { formatNaira } from '../lib/format';
import { RATES, productDeliveryFee } from '../lib/pricing';
import type { PaymentMethod } from '../types';

export function Checkout() {
  const {
    cart,
    totals,
    city,
    speed,
    setSpeed,
    placeOrder,
    storedCustomer,
  } = useStore();
  const navigate = useNavigate();
  const { user } = useAuth();
  const accountCustomer = user?.role === 'customer' ? user : null;

  const initialArea =
    storedCustomer?.area && city.areas.includes(storedCustomer.area) ? storedCustomer.area : '';

  const [form, setForm] = useState({
    fullName: storedCustomer?.fullName ?? accountCustomer?.fullName ?? '',
    phone: storedCustomer?.phone ?? accountCustomer?.phone ?? '',
    email: storedCustomer?.email ?? accountCustomer?.email ?? '',
    address: storedCustomer?.address ?? '',
    area: initialArea,
    landmark: storedCustomer?.landmark ?? '',
    notes: '',
  });
  const [payment, setPayment] = useState<PaymentMethod>('cod');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [paystackReady, setPaystackReady] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const paymentTouched = useRef(false);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => {
        if (!active) return;
        setPaystackReady(config.paystackConfigured);
        if (config.paystackConfigured && !paymentTouched.current) setPayment('transfer');
      })
      .catch(() => {
        if (active) setPaystackReady(false);
      })
      .finally(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const onlineDisabled = !paystackReady;
  const paymentOptions = [
    {
      id: 'transfer' as PaymentMethod,
      title: 'Bank transfer',
      desc: onlineDisabled
        ? 'Available when Paystack is connected on this server.'
        : 'Pay by bank transfer or USSD on the secure Paystack page.',
      Icon: Landmark,
      disabled: onlineDisabled,
    },
    {
      id: 'card' as PaymentMethod,
      title: 'Debit card',
      desc: onlineDisabled
        ? 'Available when Paystack is connected on this server.'
        : 'Visa, Mastercard or Verve on the secure Paystack page.',
      Icon: CreditCard,
      disabled: onlineDisabled,
    },
    {
      id: 'cod' as PaymentMethod,
      title: 'Pay on delivery',
      desc: 'Pay the rider in cash when your order arrives.',
      Icon: Banknote,
      disabled: false,
    },
  ];

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  function choosePayment(method: PaymentMethod) {
    paymentTouched.current = true;
    setPayment(method);
    setSubmitError('');
  }

  if (cart.length === 0) {
    return (
      <div className="container page">
        <div className="empty-state">
          <div className="empty-icon">
            <ShoppingBag size={30} aria-hidden="true" />
          </div>
          <h2>Your basket is empty.</h2>
          <p>Add something for today, or send a package across town.</p>
          <div className="empty-actions">
            <Link to="/market" className="btn btn-primary">
              Explore the market
            </Link>
            <Link to="/send" className="btn btn-ghost">
              Send a package
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const standardFee = productDeliveryFee(city, totals.bulkyCount, 'standard', true);
  const expressFee = productDeliveryFee(city, totals.bulkyCount, 'express', true);
  const barTotal = totals.total || 1;
  const shipmentLines = cart.filter((line) => line.kind === 'shipment');
  const paymentStep = 2 + (totals.hasProducts ? 2 : 0) + (totals.hasShipments ? 1 : 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};

    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    const cleanPhone = form.phone.replace(/[\s-]/g, '');
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(cleanPhone)) {
      next.phone = 'Enter a valid Nigerian number, e.g. 0803 000 0000.';
    }
    if (payment !== 'cod' && !form.email.trim()) {
      next.email = 'Enter your email so Paystack can send your receipt.';
    } else if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email or leave it blank.';
    }
    if (totals.hasProducts) {
      if (form.address.trim().length < 5) next.address = 'Enter your street address.';
      if (!city.areas.includes(form.area)) next.area = 'Choose your area.';
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    if (payment !== 'cod' && !paystackReady) {
      setSubmitError('Online payment is not connected yet. Choose pay on delivery, or add Paystack keys to the server.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await placeOrder({
        customer: {
          fullName: form.fullName.trim(),
          phone: cleanPhone,
          email: form.email.trim() || undefined,
          address: totals.hasProducts ? form.address.trim() : '',
          area: totals.hasProducts ? form.area : '',
          landmark: form.landmark.trim() || undefined,
          notes: form.notes.trim() || undefined,
        },
        paymentMethod: payment,
      });

      if (result.authorizationUrl) {
        window.location.assign(result.authorizationUrl);
        return;
      }
      navigate(`/order/${result.order.id}?t=${encodeURIComponent(result.accessToken)}`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not place the order. Please try again.');
      setSubmitting(false);
    }
  };

  const legend = [
    {
      label: 'Producer',
      note: `${Math.round(RATES.producerItems * 100)}% of items`,
      value: totals.shares.producer,
      dot: 'dot-producer',
    },
    {
      label: 'Creator',
      note: `${Math.round(RATES.creatorItems * 100)}% of items`,
      value: totals.shares.creator,
      dot: 'dot-creator',
    },
    {
      label: 'Transporter',
      note: `${Math.round(RATES.transporterDelivery * 100)}% of delivery`,
      value: totals.shares.transporter,
      dot: 'dot-transporter',
    },
    {
      label: 'FASTFAST',
      note: 'Platform share',
      value: totals.shares.platform,
      dot: 'dot-platform',
    },
  ];

  const visibleLegend = legend.filter((item) => item.value > 0);

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">Checkout</span>
        <h1>Almost there.</h1>
        <p>
          Placing an order in <strong>{city.name}</strong>. Pay online with Paystack or pay the
          rider on delivery.
        </p>
      </div>

      <form className="checkout-grid" onSubmit={submit} noValidate>
        <div className="checkout-main">
          <section className="form-card">
            <div className="card-head">
              <span className="step-num">1</span>
              <div>
                <h2>Contact details</h2>
                <p>We use these for order updates and rider calls.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>Full name</span>
                <input
                  type="text"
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
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                  placeholder="0803 000 0000"
                  autoComplete="tel"
                />
                {errors.phone && <small className="field-error">{errors.phone}</small>}
              </label>
              <label className="field field-full">
                <span>
                  Email {payment === 'cod' ? '(optional)' : '(needed for Paystack)'}
                </span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => update('email', event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
                {errors.email && <small className="field-error">{errors.email}</small>}
              </label>
            </div>
          </section>

          {totals.hasProducts && (
            <section className="form-card">
              <div className="card-head">
                <span className="step-num">2</span>
                <div>
                  <h2>Delivery address</h2>
                  <p className="city-lock">
                    <MapPin size={14} aria-hidden="true" /> Delivering in <strong>{city.name}</strong>.
                    Change city from the header if needed.
                  </p>
                </div>
              </div>
              <div className="form-grid">
                <label className="field field-full">
                  <span>Street address</span>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(event) => update('address', event.target.value)}
                    placeholder="House number, street and estate"
                    autoComplete="street-address"
                  />
                  {errors.address && <small className="field-error">{errors.address}</small>}
                </label>
                <label className="field">
                  <span>Area</span>
                  <select
                    value={city.areas.includes(form.area) ? form.area : ''}
                    onChange={(event) => update('area', event.target.value)}
                  >
                    <option value="">Choose your area</option>
                    {city.areas.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                  {errors.area && <small className="field-error">{errors.area}</small>}
                </label>
                <label className="field">
                  <span>Nearest landmark (optional)</span>
                  <input
                    type="text"
                    value={form.landmark}
                    onChange={(event) => update('landmark', event.target.value)}
                    placeholder="e.g. Beside the filling station"
                  />
                </label>
                <label className="field field-full">
                  <span>Delivery note (optional)</span>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(event) => update('notes', event.target.value)}
                    placeholder="e.g. Call at the gate. Flat is on the second floor."
                  />
                </label>
              </div>
            </section>
          )}

          {totals.hasProducts && (
            <section className="form-card">
              <div className="card-head">
                <span className="step-num">3</span>
                <div>
                  <h2>Delivery speed</h2>
                  <p>Standard arrives today. Express arrives within two hours.</p>
                </div>
              </div>
              <div className="speed-options speed-options-wide">
                <button
                  type="button"
                  className={`speed-option ${speed === 'standard' ? 'active' : ''}`}
                  onClick={() => setSpeed('standard')}
                  aria-pressed={speed === 'standard'}
                >
                  <span className="speed-icon">
                    <Clock size={17} aria-hidden="true" />
                  </span>
                  <span className="speed-text">
                    <strong>Standard same-day</strong>
                    <small>Today by 8 PM</small>
                  </span>
                  <em>{formatNaira(standardFee)}</em>
                </button>
                <button
                  type="button"
                  className={`speed-option ${speed === 'express' ? 'active' : ''}`}
                  onClick={() => setSpeed('express')}
                  aria-pressed={speed === 'express'}
                >
                  <span className="speed-icon speed-icon-orange">
                    <Zap size={17} aria-hidden="true" />
                  </span>
                  <span className="speed-text">
                    <strong>Express 2-hour</strong>
                    <small>Priority rider</small>
                  </span>
                  <em>{formatNaira(expressFee)}</em>
                </button>
              </div>
              {totals.bulkyCount > 0 && (
                <p className="drawer-hint">
                  {totals.bulkyCount} bulky item{totals.bulkyCount === 1 ? '' : 's'} included. A
                  bigger vehicle surcharge is already in the delivery fee.
                </p>
              )}
            </section>
          )}

          {totals.hasShipments && (
            <section className="form-card">
              <div className="card-head">
                <span className="step-num">{totals.hasProducts ? '4' : '2'}</span>
                <div>
                  <h2>Courier jobs</h2>
                  <p>Each job below is priced as its own pickup and drop-off.</p>
                </div>
              </div>
              <div className="shipment-jobs">
                {shipmentLines.map((line) =>
                  line.shipment ? (
                    <div className="shipment-job" key={line.id}>
                      <span className="shipment-job-icon">
                        <Package size={20} aria-hidden="true" />
                      </span>
                      <div className="shipment-job-info">
                        <strong>{line.name}</strong>
                        <span>
                          <MapPin size={13} aria-hidden="true" /> Pickup: {line.shipment.pickupAddress}
                        </span>
                        <span>
                          <MapPin size={13} aria-hidden="true" /> Drop-off: {line.shipment.dropoffAddress}
                        </span>
                        <small>
                          Receiver: {line.shipment.receiverName} · {line.shipment.receiverPhone} ·{' '}
                          {getCity(line.shipment.cityId).name}
                        </small>
                      </div>
                      <strong>{formatNaira(line.price)}</strong>
                    </div>
                  ) : null,
                )}
              </div>
            </section>
          )}

          <section className="form-card">
            <div className="card-head">
              <span className="step-num">{paymentStep}</span>
              <div>
                <h2>Payment method</h2>
                <p>Pay with Paystack or pay the rider in cash on delivery.</p>
              </div>
            </div>
            <div className="payment-options" role="group" aria-label="Payment method">
              {paymentOptions.map(({ id, title, desc, Icon, disabled }) => {
                const active = payment === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`payment-option ${active ? 'active' : ''}`}
                    onClick={() => choosePayment(id)}
                    aria-pressed={active}
                    disabled={disabled}
                  >
                    <span className="payment-icon">
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <span className="payment-text">
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </span>
                    <span className="payment-radio" aria-hidden="true">
                      {active && <Check size={13} />}
                    </span>
                  </button>
                );
              })}
            </div>
            {configLoaded && !paystackReady && (
              <p className="payment-note">
                Paystack is not connected on this server yet, so online payment is off. Pay on
                delivery still works. Add the Paystack secret key to the server to accept card and
                transfer payments.
              </p>
            )}
            {paystackReady && (
              <p className="payment-note payment-note-ok">
                Paystack handles online payments. After you place the order, you will go to
                Paystack&apos;s secure page to pay, then return to your order page.
              </p>
            )}
          </section>
        </div>

        <aside className="checkout-summary">
          <div className="summary-card">
            <span className="eyebrow">Your order</span>
            <h2>Order summary</h2>

            <div className="summary-lines">
              {cart.map((line) => (
                <div className="summary-line" key={line.id}>
                  <span className="summary-line-name">
                    {line.kind === 'product' ? (
                      <span className="summary-thumb">
                        <SmartImage src={line.image} alt="" category={line.category} />
                      </span>
                    ) : (
                      <span className="summary-thumb summary-thumb-icon">
                        <Package size={18} aria-hidden="true" />
                      </span>
                    )}
                    <span>
                      {line.name}
                      <em> × {line.qty}</em>
                      <small>{line.kind === 'product' ? STORE_MAP[line.storeId ?? '']?.name : 'Courier job'}</small>
                    </span>
                  </span>
                  <strong>{formatNaira(line.price * line.qty)}</strong>
                </div>
              ))}
            </div>

            <div className="summary-rows">
              {totals.hasProducts && (
                <div>
                  <span>Items</span>
                  <span>{formatNaira(totals.itemsSubtotal)}</span>
                </div>
              )}
              {totals.hasShipments && (
                <div>
                  <span>Courier jobs</span>
                  <span>{formatNaira(totals.shipmentSubtotal)}</span>
                </div>
              )}
              {totals.hasProducts && (
                <div>
                  <span>Delivery ({speed === 'express' ? 'Express' : 'Standard'})</span>
                  <span>{formatNaira(totals.productDeliveryFee)}</span>
                </div>
              )}
              <div className="summary-total">
                <span>Total</span>
                <span>{formatNaira(totals.total)}</span>
              </div>
            </div>

            <div className="checkout-share">
              <div className="drawer-section-head">
                <h4>
                  <ShieldCheck size={17} aria-hidden="true" /> Fair share
                </h4>
                <Link to="/partner">How pay works</Link>
              </div>
              <div className="share-bar" aria-hidden="true">
                {visibleLegend.map((item) => (
                  <span
                    key={item.label}
                    className={item.dot}
                    style={{ width: `${(item.value / barTotal) * 100}%` }}
                  />
                ))}
              </div>
              <div className="share-legend">
                {visibleLegend.map((item) => (
                  <div className="share-legend-row" key={item.label}>
                    <span className={`share-dot ${item.dot}`} aria-hidden="true" />
                    <span className="share-legend-name">
                      <strong>{item.label}</strong>
                      <small>{item.note}</small>
                    </span>
                    <span className="share-legend-value">{formatNaira(item.value)}</span>
                  </div>
                ))}
              </div>
            </div>

            {submitError && (
              <div className="form-error" role="alert">
                {submitError}
              </div>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-block checkout-submit"
              disabled={submitting}
            >
              {submitting
                ? 'Placing order…'
                : payment === 'cod'
                  ? `Place order · ${formatNaira(totals.total)}`
                  : `Continue to Paystack · ${formatNaira(totals.total)}`}{' '}
              {!submitting && <ArrowRight size={18} aria-hidden="true" />}
            </button>
            <p className="form-note">
              {payment === 'cod'
                ? 'Pay the rider in cash when your order arrives. The order goes to the store right away.'
                : 'You will pay on Paystack’s secure page. Your order goes to the store after payment is confirmed.'}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
