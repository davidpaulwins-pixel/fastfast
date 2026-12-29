import { useState } from 'react';
import { Bike, ChefHat, Landmark, Megaphone, ShieldCheck, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLATFORM_PAYOUT } from '../config';
import { formatNaira } from '../lib/format';
import { RATES, calcShares } from '../lib/pricing';

export function PartnerPay() {
  const [itemPrice, setItemPrice] = useState(10000);
  const [deliveryFee, setDeliveryFee] = useState(1500);

  const shares = calcShares(itemPrice, deliveryFee);
  const total = itemPrice + deliveryFee;
  const barTotal = total || 1;

  const legend = [
    {
      label: 'Producer',
      note: `${Math.round(RATES.producerItems * 100)}% of item sales`,
      value: shares.producer,
      dot: 'dot-producer',
    },
    {
      label: 'Creator',
      note: `${Math.round(RATES.creatorItems * 100)}% of item sales`,
      value: shares.creator,
      dot: 'dot-creator',
    },
    {
      label: 'Transporter',
      note: `${Math.round(RATES.transporterDelivery * 100)}% of delivery fees`,
      value: shares.transporter,
      dot: 'dot-transporter',
    },
    {
      label: 'FASTFAST',
      note: '14% of items + 15% of delivery',
      value: shares.platform,
      dot: 'dot-platform',
    },
  ];

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <ShieldCheck size={15} aria-hidden="true" /> Fair pay
        </span>
        <h1>Everyone who makes the day happen gets paid.</h1>
        <p>
          Transparent margins for producers, creators and transporters. The same rule applies in the
          basket, at checkout and on every order receipt.
        </p>
      </div>

      <div className="partner-grid">
        <section className="partner-calculator">
          <div className="calculator-head">
            <span className="eyebrow">Try the numbers</span>
            <h2>See your share.</h2>
            <p>Change the item price and delivery fee to see how the money splits.</p>
          </div>

          <div className="form-grid">
            <label className="field">
              <span>Item sale price (₦)</span>
              <input
                type="number"
                min={0}
                step={500}
                inputMode="numeric"
                value={itemPrice || ''}
                onChange={(event) => setItemPrice(Math.max(0, Number(event.target.value) || 0))}
                placeholder="0"
              />
            </label>
            <label className="field">
              <span>Delivery fee (₦)</span>
              <input
                type="number"
                min={0}
                step={100}
                inputMode="numeric"
                value={deliveryFee || ''}
                onChange={(event) => setDeliveryFee(Math.max(0, Number(event.target.value) || 0))}
                placeholder="0"
              />
            </label>
          </div>

          <div className="preset-row">
            <span>Try a price:</span>
            {[6500, 8500, 85000, 428000].map((value) => (
              <button
                key={value}
                type="button"
                className={`preset-chip ${itemPrice === value ? 'active' : ''}`}
                onClick={() => setItemPrice(value)}
              >
                {formatNaira(value)}
              </button>
            ))}
          </div>

          <div className="calculator-receipt">
            <div className="receipt-head">
              <span>Fair-share preview</span>
              <span>Total {formatNaira(total)}</span>
            </div>
            <div className="share-bar receipt-bar" aria-hidden="true">
              {legend.map((item) => (
                <span
                  key={item.label}
                  className={item.dot}
                  style={{ width: `${(item.value / barTotal) * 100}%` }}
                />
              ))}
            </div>
            <div className="share-legend receipt-legend">
              {legend.map((item) => (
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
            <div className="receipt-divider" />
            <div className="receipt-row">
              <span>Item sale price</span>
              <strong>{formatNaira(itemPrice)}</strong>
            </div>
            <div className="receipt-row">
              <span>Delivery fee</span>
              <strong>{formatNaira(deliveryFee)}</strong>
            </div>
            <div className="receipt-total">
              <span>Customer pays</span>
              <strong>{formatNaira(total)}</strong>
            </div>
          </div>
          <p className="form-note">
            This page explains the rule. Real order shares are recorded on the server after each
            delivery.
          </p>
        </section>

        <div className="role-stack">
          <article className="role-card role-producer">
            <div className="role-top">
              <span className="role-icon">
                <ChefHat size={22} aria-hidden="true" />
              </span>
              <span className="role-pct">82%</span>
            </div>
            <h3>Producer</h3>
            <p>
              Restaurants, showrooms, artisans and market sellers who make or source what you order.
            </p>
            <div className="role-example">
              <small>On this example</small>
              <strong>{formatNaira(shares.producer)}</strong>
              <span>from the item sale</span>
            </div>
          </article>

          <article className="role-card role-creator">
            <div className="role-top">
              <span className="role-icon">
                <Megaphone size={22} aria-hidden="true" />
              </span>
              <span className="role-pct">4%</span>
            </div>
            <h3>Creator</h3>
            <p>
              The partner who lists the product or refers the sale. Creators earn whenever their
              listing sells.
            </p>
            <div className="role-example">
              <small>On this example</small>
              <strong>{formatNaira(shares.creator)}</strong>
              <span>from the item sale</span>
            </div>
          </article>

          <article className="role-card role-transporter">
            <div className="role-top">
              <span className="role-icon">
                <Bike size={22} aria-hidden="true" />
              </span>
              <span className="role-pct">85%</span>
            </div>
            <h3>Transporter</h3>
            <p>
              Riders and van owners who pick up and deliver. Bulky and express jobs earn more because
              the delivery fee is higher.
            </p>
            <div className="role-example">
              <small>On this example</small>
              <strong>{formatNaira(shares.transporter)}</strong>
              <span>from delivery fees</span>
            </div>
          </article>

          <article className="role-card role-platform">
            <div className="role-top">
              <span className="role-icon">
                <Store size={22} aria-hidden="true" />
              </span>
              <span className="role-pct">14% + 15%</span>
            </div>
            <h3>FASTFAST platform</h3>
            <p>
              Covers storefronts, dispatch, support and payment operations. It keeps 14% of item
              sales and 15% of delivery fees.
            </p>
            <div className="role-example">
              <small>On this example</small>
              <strong>{formatNaira(shares.platform)}</strong>
              <span>total platform share</span>
            </div>
            <div className="role-payout">
              <span>Payout account</span>
              <strong>
                {PLATFORM_PAYOUT.provider} · {PLATFORM_PAYOUT.accountNumber}
              </strong>
            </div>
          </article>
        </div>
      </div>

      <section className="rules-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">Four rules, no fine print</span>
            <h2>How an order is split</h2>
          </div>
        </div>
        <div className="rules-grid">
          <div className="rule-card">
            <span className="rule-num">1</span>
            <h3>Customer pays once</h3>
            <p>One payment covers the items plus delivery. No separate charge for the fair split.</p>
          </div>
          <div className="rule-card">
            <span className="rule-num">2</span>
            <h3>Item sale splits three ways</h3>
            <p>82% to the producer, 4% to the creator and 14% to FASTFAST.</p>
          </div>
          <div className="rule-card">
            <span className="rule-num">3</span>
            <h3>Delivery splits two ways</h3>
            <p>85% to the transporter and 15% to FASTFAST for dispatch and support.</p>
          </div>
          <div className="rule-card">
            <span className="rule-num">4</span>
            <h3>Everyone sees the receipt</h3>
            <p>The basket, checkout and order page show each partner&apos;s share before and after payment.</p>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <div className="payout-grid">
          <div className="payout-card">
            <span className="payout-icon payout-icon-producer">
              <ChefHat size={20} aria-hidden="true" />
            </span>
            <h3>Producer payout</h3>
            <p>Paid after delivery is confirmed, once the buyer accepts the items.</p>
          </div>
          <div className="payout-card">
            <span className="payout-icon payout-icon-creator">
              <Megaphone size={20} aria-hidden="true" />
            </span>
            <h3>Creator payout</h3>
            <p>Paid when the order is delivered. Listings and referrals are tracked per order.</p>
          </div>
          <div className="payout-card">
            <span className="payout-icon payout-icon-transporter">
              <Bike size={20} aria-hidden="true" />
            </span>
            <h3>Transporter payout</h3>
            <p>Paid daily or weekly. The rider sees the delivery fee before accepting the job.</p>
          </div>
        </div>
        <p className="form-note payout-note">
          Payouts run through Paystack after delivery is confirmed. Cash orders are settled outside
          Paystack.
        </p>
      </section>

      <section className="rules-section">
        <div className="payout-destination">
          <span className="payout-dest-icon">
            <Landmark size={22} aria-hidden="true" />
          </span>
          <div className="payout-dest-copy">
            <span className="eyebrow">Official payout account</span>
            <h3>
              FASTFAST platform share goes to {PLATFORM_PAYOUT.provider} ·{' '}
              {PLATFORM_PAYOUT.accountNumber}
            </h3>
            <p>
              Only the bank name and account number are shown. FASTFAST keeps 14% of item sales and
              15% of delivery fees.
            </p>
          </div>
        </div>
      </section>

      <div className="request-banner partner-banner">
        <div className="request-copy">
          <span className="eyebrow">Run a kitchen, showroom or bike?</span>
          <h2>Partner with FASTFAST.</h2>
          <p>
            Create a vendor account for your store or a rider account to start taking deliveries.
            Vendor accounts go live after admin approval.
          </p>
        </div>
        <div className="request-actions">
          <Link to="/register/vendor" className="btn btn-dark">
            <Store size={17} aria-hidden="true" /> Create vendor account
          </Link>
          <Link to="/register/rider" className="btn btn-ghost">
            <Bike size={17} aria-hidden="true" /> Create rider account
          </Link>
        </div>
      </div>
    </div>
  );
}
