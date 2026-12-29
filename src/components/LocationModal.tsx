import { useEffect } from 'react';
import { Check, MapPin, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CITIES } from '../data';
import { formatNaira } from '../lib/format';

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
}

export function LocationModal({ open, onClose }: LocationModalProps) {
  const { cityId, setCity } = useStore();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal location-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-title"
      >
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close location picker">
          <X size={20} aria-hidden="true" />
        </button>
        <span className="eyebrow">
          <MapPin size={15} aria-hidden="true" /> Delivery location
        </span>
        <h2 id="location-title">Where should we deliver?</h2>
        <p className="modal-lead">
          Pick your city. We show restaurants, showrooms and local spots that deliver there today.
        </p>
        <div className="city-grid">
          {CITIES.map((city) => {
            const active = city.id === cityId;
            return (
              <button
                key={city.id}
                type="button"
                className={`city-option ${active ? 'active' : ''}`}
                onClick={() => {
                  setCity(city.id);
                  onClose();
                }}
              >
                <span className="city-radio" aria-hidden="true">
                  {active && <Check size={13} />}
                </span>
                <span className="city-option-text">
                  <strong>{city.name}</strong>
                  <small>
                    {city.state} · from {formatNaira(city.baseFee)}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="modal-note">
          Standard products arrive today. Express delivery arrives within two hours. More cities are
          coming.
        </p>
      </div>
    </div>
  );
}
