import { useEffect } from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { getCity } from '../data';
import { formatNaira } from '../lib/format';
import { BULKY_SURCHARGE, RATES, productDeliveryFee } from '../lib/pricing';
import { SmartImage } from './SmartImage';

export function CartDrawer() {
  const {
    cartOpen,
    setCartOpen,
    cart,
    totals,
    city,
    speed,
    setSpeed,
    updateQty,
    removeLine,
    cartCount,
  } = useStore();

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCartOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartOpen, setCartOpen]);

  if (!cartOpen) return null;

  const standardFee = productDeliveryFee(city, totals.bulkyCount, 'standard', totals.hasProducts);
  const expressFee = productDeliveryFee(city, totals.bulkyCount, 'express', totals.hasProducts);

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

  const barTotal = totals.total || 1;
  const visibleLegend = legend.filter((item) => item.value > 0);

  return (
    <div className="drawer-layer">
      <button
        type="button"
        className="drawer-backdrop"
        aria-label="Close basket"
        onClick={() => setCartOpen(false)}
      />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Your basket">
        <header className="drawer-head">
          <div>
            <span className="eyebrow">Same-day basket</span>
            <h2>
              Your basket{' '}
              <span className="drawer-count">
                {cartCount} item{cartCount === 1 ? '' : 's'}
              </span>
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setCartOpen(false)}
            aria-label="Close basket"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        {cart.length === 0 ? (
          <div className="drawer-empty">
            <div className="empty-icon">
              <ShoppingBag size={30} aria-hidden="true" />
            </div>
            <h3>Your basket is empty</h3>
            <p>Add food, an appliance, furniture, or a courier job across {city.name}.</p>
            <Link className="btn btn-primary" to="/market" onClick={() => setCartOpen(false)}>
              Explore the market
            </Link>
          </div>
        ) : (
          <>
            <div className="drawer-body">
              <div className="cart-lines">
                {cart.map((line) => (
                  <div className="cart-line" key={line.id}>
                    <div className="cart-thumb">
                      {line.kind === 'product' ? (
                        <SmartImage src={line.image} alt={line.name} category={line.category} />
                      ) : (
                        <Package size={25} aria-hidden="true" />
                      )}
                    </div>
                    <div className="cart-line-main">
                      <div className="cart-line-head">
                        <div>
                          <h4>{line.name}</h4>
                          <p className="cart-line-sub">
                            {line.kind === 'product'
                              ? line.subtitle
                              : `Courier job · ${line.shipment?.express ? 'Express' : 'Standard'} · ${getCity(line.shipment?.cityId ?? city.id).name}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => removeLine(line.id)}
                          aria-label={`Remove ${line.name}`}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>

                      {line.kind === 'shipment' && line.shipment && (
                        <div className="cart-route">
                          <span>
                            <MapPin size={13} aria-hidden="true" /> {line.shipment.pickupAddress}
                          </span>
                          <span>
                            <MapPin size={13} aria-hidden="true" /> {line.shipment.dropoffAddress}
                          </span>
                        </div>
                      )}

                      <div className="cart-line-foot">
                        {line.kind === 'product' ? (
                          <div className="qty-stepper">
                            <button
                              type="button"
                              onClick={() => updateQty(line.id, line.qty - 1)}
                              aria-label={`Reduce ${line.name} quantity`}
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <span>{line.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(line.id, line.qty + 1)}
                              aria-label={`Increase ${line.name} quantity`}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <span className="chip chip-soft">
                            {line.shipment?.fragile
                              ? 'Fragile'
                              : line.shipment?.express
                                ? 'Express pickup'
                                : 'Standard pickup'}
                          </span>
                        )}
                        <strong>{formatNaira(line.price * line.qty)}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {totals.hasProducts && (
                <section className="drawer-section">
                  <div className="drawer-section-head">
                    <h4>Delivery speed</h4>
                    <span>{totals.bulkyCount > 0 ? `${totals.bulkyCount} bulky item${totals.bulkyCount === 1 ? '' : 's'}` : 'Same-day delivery'}</span>
                  </div>
                  <div className="speed-options">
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
                        <strong>Standard</strong>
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
                        <strong>Express</strong>
                        <small>Within 2 hours</small>
                      </span>
                      <em>{formatNaira(expressFee)}</em>
                    </button>
                  </div>
                  {totals.bulkyCount > 0 && (
                    <p className="drawer-hint">
                      Bulky items add {formatNaira(BULKY_SURCHARGE)} each for a bigger vehicle.
                    </p>
                  )}
                </section>
              )}

              <section className="drawer-section">
                <div className="drawer-section-head">
                  <h4>
                    <ShieldCheck size={17} aria-hidden="true" /> Fair share, built in
                  </h4>
                  <Link to="/partner" onClick={() => setCartOpen(false)}>
                    How pay works
                  </Link>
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
              </section>
            </div>

            <footer className="drawer-foot">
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
              <Link
                to="/checkout"
                className="btn btn-primary btn-block"
                onClick={() => setCartOpen(false)}
              >
                Go to checkout <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <p className="drawer-demo-note">Pay online with Paystack or pay the rider on delivery.</p>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => setCartOpen(false)}
              >
                Continue shopping
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
