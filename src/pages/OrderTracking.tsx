import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  Clock,
  MapPin,
  Package,
  PackageSearch,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { PAYMENT_LABELS, getCity } from '../data';
import { ApiError, getConfig, getOrder, payOrder, type ApiOrder } from '../lib/api';
import { formatDate, formatNaira, initials } from '../lib/format';
import { buildTracking } from '../lib/orderStatus';
import { RATES } from '../lib/pricing';

export function OrderTracking() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const { orderAccess, rememberOrder } = useStore();
  const tokenFromQuery = searchParams.get('t') ?? '';
  const storedAccess = orderAccess.find((item) => item.id === orderId);
  const token = tokenFromQuery || storedAccess?.token || '';
  const paidQuery = searchParams.get('paid');

  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paystackReady, setPaystackReady] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');

  useEffect(() => {
    if (orderId && tokenFromQuery) rememberOrder(orderId, tokenFromQuery);
  }, [orderId, tokenFromQuery, rememberOrder]);

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!orderId) {
        setLoading(false);
        setError('This order link is not valid. Open your orders list.');
        return;
      }
      try {
        const result = await getOrder(orderId, token);
        setOrder(result.order);
        setError('');
      } catch (caught) {
        if (!silent) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load this order from the FASTFAST server.',
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId, token],
  );

  useEffect(() => {
    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(true), 8000);
    return () => window.clearInterval(timer);
  }, [loadOrder]);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => {
        if (active) setPaystackReady(config.paystackConfigured);
      })
      .catch(() => {
        if (active) setPaystackReady(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handlePay() {
    if (!order || paying) return;
    setPaying(true);
    setPayError('');
    try {
      const result = await payOrder(order.id, token || undefined);
      window.location.assign(result.authorizationUrl);
    } catch (caught) {
      setPayError(caught instanceof Error ? caught.message : 'Could not start Paystack payment.');
      setPaying(false);
    }
  }

  if (loading && !order) {
    return (
      <div className="container page">
        <div className="empty-state">
          <div className="empty-icon">
            <PackageSearch size={30} aria-hidden="true" />
          </div>
          <h2>Loading your order…</h2>
          <p>Getting the latest status from the FASTFAST server.</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container page">
        <div className="empty-state">
          <div className="empty-icon">
            <PackageSearch size={30} aria-hidden="true" />
          </div>
          <h2>Order not found.</h2>
          <p>{error || 'Open your orders list on the device that placed the order.'}</p>
          <div className="empty-actions">
            <Link to="/orders" className="btn btn-primary">
              My orders
            </Link>
            <Link to="/market" className="btn btn-ghost">
              Explore the market
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const city = getCity(order.cityId);
  const tracking = buildTracking(order);
  const { steps, currentIndex, isDelivered, isAwaitingPayment, label } = tracking;
  const barTotal = order.totals.total || 1;
  const shipmentLines = order.lines.filter((line) => line.kind === 'shipment');
  const canPay = paystackReady && !isDelivered && ['pending', 'failed'].includes(order.paymentStatus);

  const legend = [
    {
      label: 'Producer',
      note: `${Math.round(RATES.producerItems * 100)}% of items`,
      value: order.totals.shares.producer,
      dot: 'dot-producer',
    },
    {
      label: 'Creator',
      note: `${Math.round(RATES.creatorItems * 100)}% of items`,
      value: order.totals.shares.creator,
      dot: 'dot-creator',
    },
    {
      label: 'Transporter',
      note: `${Math.round(RATES.transporterDelivery * 100)}% of delivery`,
      value: order.totals.shares.transporter,
      dot: 'dot-transporter',
    },
    {
      label: 'FASTFAST',
      note: 'Platform share',
      value: order.totals.shares.platform,
      dot: 'dot-platform',
    },
  ];

  const visibleLegend = legend.filter((item) => item.value > 0);

  let heading = 'You’re all set for today.';
  if (isDelivered) heading = 'Delivered. Enjoy!';
  else if (isAwaitingPayment) heading = 'Complete payment to confirm.';
  else if (order.status === 'ready_for_pickup') heading = 'Finding a rider for you.';
  else if (['rider_assigned', 'picked_up', 'on_the_way'].includes(order.status)) {
    heading = 'Your order is on the move.';
  }

  const paymentNote = isAwaitingPayment
    ? 'Waiting for Paystack payment. This order is not sent to the store yet.'
    : order.paymentStatus === 'paid'
      ? 'Paid online with Paystack. Vendor and rider shares are released after delivery.'
      : order.paymentStatus === 'cod'
        ? isDelivered
          ? 'Delivered. Cash was collected on delivery.'
          : `Cash on delivery. Have ${formatNaira(order.totals.total)} ready for the rider.`
        : 'Payment is not complete.';

  return (
    <div className="container page">
      <Link to="/orders" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> All orders
      </Link>

      <div className="track-hero">
        <div>
          <span
            className={`status-pill ${isDelivered ? 'status-done' : isAwaitingPayment ? 'status-pending' : ''}`}
          >
            {label}
          </span>
          <h1>{heading}</h1>
          <p>
            Order <strong>{order.id}</strong> · {formatDate(order.createdAt)} ·{' '}
            {PAYMENT_LABELS[order.paymentMethod]}
          </p>
        </div>
        <div className="eta-card">
          <span className="eta-icon">
            <Clock size={21} aria-hidden="true" />
          </span>
          <div>
            <small>
              {isDelivered ? 'Completed' : isAwaitingPayment ? 'Payment' : 'Expected arrival'}
            </small>
            <strong>
              {isDelivered ? 'Delivered' : isAwaitingPayment ? 'Awaiting payment' : order.etaLabel}
            </strong>
            <span>{city.name}</span>
          </div>
        </div>
      </div>

      {isAwaitingPayment && (
        <section className="track-card pay-now-card">
          <div className="section-head small-head">
            <div>
              <span className="eyebrow">Payment</span>
              <h2>Finish payment to send your order.</h2>
              <p className="pay-now-copy">
                Paystack has not confirmed this payment yet. The store and riders cannot see the
                order until payment is complete.
              </p>
            </div>
          </div>
          {paidQuery === '0' && (
            <div className="form-error" role="alert">
              Paystack payment was not completed. You can try again below.
            </div>
          )}
          {payError && (
            <div className="form-error" role="alert">
              {payError}
            </div>
          )}
          {paystackReady ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handlePay()}
              disabled={paying || !canPay}
            >
              {paying ? 'Opening Paystack…' : 'Pay now with Paystack'}
              {!paying && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          ) : (
            <p className="form-note">
              Online payment is not connected on this server. Add the Paystack secret key and reload
              this page to pay online.
            </p>
          )}
        </section>
      )}

      <section className="track-card timeline-card">
        <div className="section-head small-head">
          <div>
            <span className="eyebrow">Live progress</span>
            <h2>{isDelivered ? 'Delivered' : 'Where is my order?'}</h2>
          </div>
          <span className="live-chip">Live status</span>
        </div>

        <ol className="timeline">
          {steps.map((step, index) => {
            const done = index < currentIndex || (isDelivered && index === currentIndex);
            const current = !done && index === currentIndex;
            const stateClass = done ? 'done' : current ? 'current' : 'upcoming';
            return (
              <li
                key={step.title}
                className={`timeline-step ${stateClass}`}
                aria-current={current ? 'step' : undefined}
              >
                <span className="timeline-dot" aria-hidden="true">
                  {done ? <Check size={15} /> : index + 1}
                </span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.desc}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="track-grid">
        <div className="track-main">
          {order.rider ? (
            <section className="track-card rider-card">
              <div className="rider-avatar" aria-hidden="true">
                {initials(order.rider.name)}
              </div>
              <div className="rider-info">
                <span className="eyebrow">Your rider</span>
                <h2>{order.rider.name}</h2>
                <div className="rider-meta">
                  <span>
                    <Bike size={15} aria-hidden="true" /> {order.rider.bike}
                  </span>
                  <span>
                    <Phone size={15} aria-hidden="true" /> {order.rider.phone}
                  </span>
                  <span>
                    <ShieldCheck size={15} aria-hidden="true" /> Keeps{' '}
                    {Math.round(RATES.transporterDelivery * 100)}% of delivery fees
                  </span>
                </div>
              </div>
            </section>
          ) : (
            <section className="track-card rider-card rider-card-waiting">
              <div className="rider-avatar" aria-hidden="true">
                <Bike size={22} />
              </div>
              <div className="rider-info">
                <span className="eyebrow">Your rider</span>
                <h2>{isAwaitingPayment ? 'Not assigned yet' : 'Finding a rider'}</h2>
                <div className="rider-meta">
                  <span>
                    <ShieldCheck size={15} aria-hidden="true" /> Riders keep{' '}
                    {Math.round(RATES.transporterDelivery * 100)}% of delivery fees
                  </span>
                </div>
              </div>
            </section>
          )}

          {order.rider && !isDelivered && !isAwaitingPayment && (
            <section className="track-card rider-map-card">
              <div className="section-head small-head">
                <div>
                  <span className="eyebrow">Rider map</span>
                  <h2>
                    {order.riderLocation
                      ? 'Your rider on the map'
                      : 'Waiting for your rider to share location'}
                  </h2>
                </div>
                {order.riderLocation && <span className="live-chip">Live map</span>}
              </div>
              {order.riderLocation ? (
                <>
                  <div className="track-map">
                    <iframe
                      title={`Map showing rider ${order.rider.name}`}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${order.riderLocation.lng - 0.01}%2C${order.riderLocation.lat - 0.008}%2C${order.riderLocation.lng + 0.01}%2C${order.riderLocation.lat + 0.008}&layer=mapnik&marker=${order.riderLocation.lat}%2C${order.riderLocation.lng}`}
                      loading="lazy"
                    />
                  </div>
                  <p className="form-note">
                    Last updated{' '}
                    {new Date(order.riderLocation.updatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    . The map updates as your rider moves.{' '}
                    <a
                      className="text-link"
                      href={`https://www.google.com/maps/search/?api=1&query=${order.riderLocation.lat},${order.riderLocation.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open in Maps
                    </a>
                  </p>
                </>
              ) : (
                <p className="form-note">
                  Your rider can share live location from the rider dashboard. This section updates
                  automatically every few seconds.
                </p>
              )}
            </section>
          )}

          {!isDelivered && !isAwaitingPayment && order.deliveryCode && (
            <section className="track-card delivery-code-card">
              <div>
                <span className="eyebrow">Delivery code</span>
                <h2>Give this code to the rider at handover.</h2>
                <p>
                  Share it only when your order arrives. The rider needs this 4-digit code to
                  complete the delivery.
                </p>
              </div>
              <div className="delivery-code" aria-label={`Delivery code ${order.deliveryCode.split('').join(' ')}`}>
                {order.deliveryCode}
              </div>
            </section>
          )}

          <section className="track-card">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">In this order</span>
                <h2>Items and jobs</h2>
              </div>
            </div>
            <div className="order-lines">
              {order.lines.map((line) => (
                <div className="order-line" key={line.id}>
                  <div className="order-line-thumb">
                    {line.kind === 'product' ? (
                      <SmartImage src={line.image} alt={line.name} category={line.category} />
                    ) : (
                      <Package size={21} aria-hidden="true" />
                    )}
                  </div>
                  <div className="order-line-info">
                    <strong>{line.name}</strong>
                    {line.kind === 'product' ? (
                      <span>
                        {line.subtitle} · Qty {line.qty}
                      </span>
                    ) : (
                      line.shipment && (
                        <span>
                          {line.shipment.pickupAddress} → {line.shipment.dropoffAddress}
                        </span>
                      )
                    )}
                  </div>
                  <strong className="order-line-price">{formatNaira(line.price * line.qty)}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="track-card">
            <div className="section-head small-head">
              <div>
                <span className="eyebrow">Drop-off details</span>
                <h2>{order.hasProducts ? 'Delivering to' : 'Pickup and drop-off'}</h2>
              </div>
            </div>

            {order.hasProducts && (
              <div className="address-block">
                <span className="address-icon">
                  <MapPin size={19} aria-hidden="true" />
                </span>
                <div>
                  <strong>{order.customer.address}</strong>
                  <span>
                    {order.customer.area}, {city.name}
                  </span>
                  {order.customer.landmark && <span>Landmark: {order.customer.landmark}</span>}
                  <small>
                    <User size={13} aria-hidden="true" /> {order.customer.fullName} ·{' '}
                    {order.customer.phone}
                  </small>
                  {order.customer.notes && <small>Note: {order.customer.notes}</small>}
                </div>
              </div>
            )}

            {shipmentLines.length > 0 && (
              <div className="shipment-jobs track-shipments">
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
                          Receiver: {line.shipment.receiverName} · {line.shipment.receiverPhone}
                        </small>
                        {line.shipment.note && <small>Note: {line.shipment.note}</small>}
                      </div>
                      <strong>{formatNaira(line.price)}</strong>
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </section>

          <div className="track-actions">
            <Link to="/orders" className="btn btn-ghost">
              <ArrowLeft size={17} aria-hidden="true" /> All orders
            </Link>
            <Link to="/market" className="btn btn-primary">
              Shop again <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <aside className="track-side">
          <section className="track-card receipt-card">
            <span className="eyebrow">
              <ShieldCheck size={15} aria-hidden="true" /> Fair-share receipt
            </span>
            <h2>Who gets what</h2>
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

            <div className="summary-rows">
              {order.hasProducts && (
                <div>
                  <span>Items</span>
                  <span>{formatNaira(order.totals.itemsSubtotal)}</span>
                </div>
              )}
              {order.hasShipments && (
                <div>
                  <span>Courier jobs</span>
                  <span>{formatNaira(order.totals.shipmentSubtotal)}</span>
                </div>
              )}
              {order.hasProducts && (
                <div>
                  <span>Delivery ({order.speed === 'express' ? 'Express' : 'Standard'})</span>
                  <span>{formatNaira(order.totals.productDeliveryFee)}</span>
                </div>
              )}
              <div className="summary-total">
                <span>Total</span>
                <span>{formatNaira(order.totals.total)}</span>
              </div>
            </div>
            <p className="form-note">{paymentNote}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
