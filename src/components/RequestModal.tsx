import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CATEGORIES } from '../data';

const EMPTY_FORM = {
  name: '',
  phone: '',
  need: '',
  budget: '',
  area: '',
  category: 'food',
};

export function RequestModal() {
  const { requestOpen, setRequestOpen, city, cityId, showToast } = useStore();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!requestOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRequestOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestOpen, setRequestOpen]);

  if (!requestOpen) return null;

  const update = (field: keyof typeof EMPTY_FORM, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      setError('Add your name so the shopper knows who to ask for.');
      return;
    }
    if (form.phone.trim().length < 7) {
      setError('Add a phone number the shopper can call.');
      return;
    }
    if (form.need.trim().length < 5) {
      setError('Tell us what you need, even in a few words.');
      return;
    }

    const request = {
      id: `REQ-${Date.now().toString(36).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      cityId,
      ...form,
    };
    try {
      const raw = localStorage.getItem('fastfast_requests');
      const existing: unknown = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(existing) ? existing : [];
      localStorage.setItem('fastfast_requests', JSON.stringify([request, ...list]));
    } catch {
      // The toast still confirms the demo action if storage is unavailable.
    }

    setForm(EMPTY_FORM);
    setError('');
    setRequestOpen(false);
    showToast('Request saved on this device. Live concierge is not connected yet.');
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setRequestOpen(false);
      }}
    >
      <div
        className="modal request-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-title"
      >
        <button
          className="modal-close"
          type="button"
          onClick={() => setRequestOpen(false)}
          aria-label="Close request form"
        >
          <X size={20} aria-hidden="true" />
        </button>
        <span className="eyebrow">
          <Sparkles size={15} aria-hidden="true" /> Personal shopper
        </span>
        <h2 id="request-title">Can&apos;t find it? Ask us to get it.</h2>
        <p className="modal-lead">
          A birthday cake, a spare fridge part, office chairs for ten people. Tell us what you need
          in {city.name}.
        </p>

        <form className="form-grid" onSubmit={submit} noValidate>
          <label className="field">
            <span>Your name</span>
            <input
              type="text"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="e.g. Amaka Obi"
              autoComplete="name"
            />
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
          </label>
          <label className="field field-full">
            <span>What do you need?</span>
            <textarea
              rows={3}
              value={form.need}
              onChange={(event) => update('need', event.target.value)}
              placeholder="e.g. A 1.5HP split AC that can be installed today in Gwarinpa."
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select
              value={form.category}
              onChange={(event) => update('category', event.target.value)}
            >
              {CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
              <option value="other">Something else</option>
            </select>
          </label>
          <label className="field">
            <span>Budget in naira (optional)</span>
            <input
              type="number"
              min={0}
              step={500}
              inputMode="numeric"
              value={form.budget}
              onChange={(event) => update('budget', event.target.value)}
              placeholder="e.g. 150000"
            />
          </label>
          <label className="field field-full">
            <span>Delivery area in {city.name}</span>
            <input
              type="text"
              value={form.area}
              onChange={(event) => update('area', event.target.value)}
              placeholder={`e.g. ${city.areas[0]}`}
            />
          </label>
          {error && (
            <p className="form-error field-full" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions field-full">
            <p className="form-note">Prototype: this saves the request on this device only.</p>
            <button className="btn btn-primary" type="submit">
              Save my request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
