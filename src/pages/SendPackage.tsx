import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bike,
  Check,
  Clock,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
  Zap,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatNaira } from '../lib/format';
import { FRAGILE_FEE, RATES, SHIPMENT_SIZES, calcShares, quoteShipment } from '../lib/pricing';
import type { ShipmentSizeId } from '../types';

interface FormState {
  pickupAddress: string;
  dropoffAddress: string;
  receiverName: string;
  receiverPhone: string;
  sizeId: ShipmentSizeId;
  express: boolean;
  fragile: boolean;
  note: string;
}

const INITIAL_FORM: FormState = {
  pickupAddress: '',
  dropoffAddress: '',
  receiverName: '',
  receiverPhone: '',
  sizeId: 'small',
  express: false,
  fragile: false,
  note: '',
};

export function SendPackage() {
  const { city, cityId, addShipment } = useStore();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const selectedSize = SHIPMENT_SIZES.find((size) => size.id === form.sizeId) ?? SHIPMENT_SIZES[0];
  const price = quoteShipment(form.sizeId, form.express, form.fragile);
  const standardPrice = quoteShipment(form.sizeId, false, form.fragile);
  const expressPrice = quoteShipment(form.sizeId, true, form.fragile);
  const shares = calcShares(0, price);
  const barTotal = price || 1;
  const expressExtra = expressPrice - standardPrice;

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (form.pickupAddress.trim().length < 4) {
      next.pickupAddress = 'Enter the full pickup address.';
    }
    if (form.dropoffAddress.trim().length < 4) {
      next.dropoffAddress = 'Enter the full drop-off address.';
    }
    if (form.receiverName.trim().length < 2) {
      next.receiverName = 'Enter the receiver’s name.';
    }
    if (form.receiverPhone.trim().length < 7) {
      next.receiverPhone = 'Enter a phone number for the receiver.';
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    addShipment({
      cityId,
      pickupAddress: form.pickupAddress.trim(),
      dropoffAddress: form.dropoffAddress.trim(),
      receiverName: form.receiverName.trim(),
      receiverPhone: form.receiverPhone.trim(),
      sizeId: form.sizeId,
      express: form.express,
      fragile: form.fragile,
      note: form.note.trim() || undefined,
    });
  };

  const basePrice = selectedSize.price;
  const fragileExtra = form.fragile ? FRAGILE_FEE : 0;

  return (
    <div className="container page">
      <div className="page-head">
        <span className="eyebrow">
          <Bike size={15} aria-hidden="true" /> Courier across town
        </span>
        <h1>Send it across town today.</h1>
        <p>
          Documents, food, electronics, furniture. Tell us where to pick up and where to drop off
          in {city.name}.
        </p>
      </div>

      <div className="send-trust">
        <span>
          <Truck size={17} aria-hidden="true" /> Same-day pickup
        </span>
        <span>
          <ShieldCheck size={17} aria-hidden="true" /> Riders keep 85% of the fee
        </span>
        <span>
          <Package size={17} aria-hidden="true" /> Small parcel to bulky load
        </span>
      </div>

      <form className="send-grid" onSubmit={submit} noValidate>
        <div className="send-form">
          <section className="form-card">
            <div className="card-head">
              <span className="step-num">1</span>
              <div>
                <h2>Pickup and drop-off</h2>
                <p className="city-lock">
                  <MapPin size={14} aria-hidden="true" /> Both addresses are in <strong>{city.name}</strong>. Change
                  city from the header if you need another town.
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field field-full">
                <span>Pickup address</span>
                <input
                  type="text"
                  value={form.pickupAddress}
                  onChange={(event) => update('pickupAddress', event.target.value)}
                  placeholder={`e.g. 14 Herbert Macaulay Way, ${city.areas[0]}`}
                  autoComplete="off"
                />
                {errors.pickupAddress && <small className="field-error">{errors.pickupAddress}</small>}
              </label>
              <label className="field field-full">
                <span>Drop-off address</span>
                <input
                  type="text"
                  value={form.dropoffAddress}
                  onChange={(event) => update('dropoffAddress', event.target.value)}
                  placeholder={`e.g. 7 Admiralty Way, ${city.areas[Math.min(4, city.areas.length - 1)]}`}
                  autoComplete="off"
                />
                {errors.dropoffAddress && (
                  <small className="field-error">{errors.dropoffAddress}</small>
                )}
              </label>
            </div>
          </section>

          <section className="form-card">
            <div className="card-head">
              <span className="step-num">2</span>
              <div>
                <h2>Parcel details</h2>
                <p>Pick the size that fits best. You can add more than one parcel.</p>
              </div>
            </div>
            <div className="size-grid" role="group" aria-label="Parcel size">
              {SHIPMENT_SIZES.map((size) => {
                const active = form.sizeId === size.id;
                return (
                  <button
                    key={size.id}
                    type="button"
                    className={`size-option ${active ? 'active' : ''}`}
                    onClick={() => update('sizeId', size.id)}
                    aria-pressed={active}
                  >
                    <span className="size-option-top">
                      <Package size={18} aria-hidden="true" />
                      {active && <Check size={15} aria-hidden="true" />}
                    </span>
                    <strong>{size.label}</strong>
                    <small>{size.weight}</small>
                    <em>{formatNaira(size.price)}</em>
                  </button>
                );
              })}
            </div>
            <p className="size-desc">
              <strong>{selectedSize.label}:</strong> {selectedSize.description}
            </p>

            <div className="subhead">Pickup speed</div>
            <div className="speed-options speed-options-wide">
              <button
                type="button"
                className={`speed-option ${!form.express ? 'active' : ''}`}
                onClick={() => update('express', false)}
                aria-pressed={!form.express}
              >
                <span className="speed-icon">
                  <Clock size={17} aria-hidden="true" />
                </span>
                <span className="speed-text">
                  <strong>Standard pickup</strong>
                  <small>Rider assigned today</small>
                </span>
                <em>{formatNaira(standardPrice)}</em>
              </button>
              <button
                type="button"
                className={`speed-option ${form.express ? 'active' : ''}`}
                onClick={() => update('express', true)}
                aria-pressed={form.express}
              >
                <span className="speed-icon speed-icon-orange">
                  <Zap size={17} aria-hidden="true" />
                </span>
                <span className="speed-text">
                  <strong>Express pickup</strong>
                  <small>Priority rider, within 30 min</small>
                </span>
                <em>{formatNaira(expressPrice)}</em>
              </button>
            </div>

            <label className="check-card">
              <input
                type="checkbox"
                checked={form.fragile}
                onChange={(event) => update('fragile', event.target.checked)}
              />
              <span className="check-box" aria-hidden="true">
                <Check size={14} />
              </span>
              <span>
                <strong>Fragile handling</strong>
                <small>Extra care for glass, ceramics or electronics. +{formatNaira(FRAGILE_FEE)}.</small>
              </span>
            </label>
          </section>

          <section className="form-card">
            <div className="card-head">
              <span className="step-num">3</span>
              <div>
                <h2>Receiver details</h2>
                <p>The rider calls this person at drop-off.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>Receiver&apos;s name</span>
                <input
                  type="text"
                  value={form.receiverName}
                  onChange={(event) => update('receiverName', event.target.value)}
                  placeholder="e.g. Chika Eze"
                  autoComplete="off"
                />
                {errors.receiverName && <small className="field-error">{errors.receiverName}</small>}
              </label>
              <label className="field">
                <span>Receiver&apos;s phone</span>
                <input
                  type="tel"
                  value={form.receiverPhone}
                  onChange={(event) => update('receiverPhone', event.target.value)}
                  placeholder="0803 000 0000"
                  autoComplete="off"
                />
                {errors.receiverPhone && (
                  <small className="field-error">{errors.receiverPhone}</small>
                )}
              </label>
              <label className="field field-full">
                <span>Note for the rider (optional)</span>
                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(event) => update('note', event.target.value)}
                  placeholder="e.g. Call at the gate. The parcel is a birthday cake."
                />
              </label>
            </div>
          </section>
        </div>

        <aside className="quote-card">
          <span className="eyebrow">Your courier quote</span>
          <div className="quote-route">
            <div className="quote-stop">
              <span className="route-dot" aria-hidden="true" />
              <div>
                <small>Pickup</small>
                <strong>{city.name}</strong>
              </div>
            </div>
            <span className="quote-route-line" aria-hidden="true" />
            <div className="quote-stop">
              <span className="route-dot route-dot-orange" aria-hidden="true" />
              <div>
                <small>Drop-off</small>
                <strong>{city.name}</strong>
              </div>
            </div>
          </div>

          <div className="quote-big">{formatNaira(price)}</div>
          <p className="quote-caption">
            {selectedSize.label} parcel · {form.express ? 'Express pickup' : 'Standard pickup'}
            {form.fragile ? ' · Fragile' : ''}
          </p>

          <div className="quote-breakdown">
            <div>
              <span>Base fee ({selectedSize.weight})</span>
              <span>{formatNaira(basePrice)}</span>
            </div>
            {form.express && expressExtra > 0 && (
              <div>
                <span>Express pickup</span>
                <span>+{formatNaira(expressExtra)}</span>
              </div>
            )}
            {fragileExtra > 0 && (
              <div>
                <span>Fragile handling</span>
                <span>{formatNaira(fragileExtra)}</span>
              </div>
            )}
            <div className="quote-total">
              <span>Total</span>
              <span>{formatNaira(price)}</span>
            </div>
          </div>

          <div className="quote-share">
            <div className="drawer-section-head">
              <h4>
                <ShieldCheck size={16} aria-hidden="true" /> Fair share
              </h4>
            </div>
            <div className="share-bar" aria-hidden="true">
              <span
                className="dot-transporter"
                style={{ width: `${(shares.transporter / barTotal) * 100}%` }}
              />
              <span
                className="dot-platform"
                style={{ width: `${(shares.platform / barTotal) * 100}%` }}
              />
            </div>
            <div className="share-legend">
              <div className="share-legend-row">
                <span className="share-dot dot-transporter" aria-hidden="true" />
                <span className="share-legend-name">
                  <strong>Transporter</strong>
                  <small>{Math.round(RATES.transporterDelivery * 100)}% of the courier fee</small>
                </span>
                <span className="share-legend-value">{formatNaira(shares.transporter)}</span>
              </div>
              <div className="share-legend-row">
                <span className="share-dot dot-platform" aria-hidden="true" />
                <span className="share-legend-name">
                  <strong>FASTFAST</strong>
                  <small>Dispatch and support</small>
                </span>
                <span className="share-legend-value">{formatNaira(shares.platform)}</span>
              </div>
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-block">
            Add courier job to basket <ArrowRight size={18} aria-hidden="true" />
          </button>
          <p className="form-note">
            Review it in your basket. Pay online with Paystack or pay the rider on delivery at
            checkout.
          </p>
        </aside>
      </form>
    </div>
  );
}
