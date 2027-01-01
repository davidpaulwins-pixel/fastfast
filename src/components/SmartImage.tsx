import { useEffect, useState } from 'react';
import { CATEGORY_MAP } from '../data';
import type { CategoryId } from '../types';
import { CategoryIcon } from './CategoryIcon';

const FALLBACK_EMOJI: Record<CategoryId, string> = {
  food: '🍛',
  appliances: '🔌',
  furniture: '🛋️',
  groceries: '🥬',
  fashion: '🧵',
  beauty: '🧴',
  health: '💊',
  soap: '🧼',
  accessories: '🛍️',
  baby: '🍼',
};

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  category?: CategoryId;
}

/**
 * Shows a product photo. If the photo cannot load, it shows a branded
 * category tile instead, so the page never has broken images.
 */
export function SmartImage({ src, alt, className, category }: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    const cat = category ? CATEGORY_MAP[category] : undefined;
    return (
      <div
        className={`smart-fallback ${className ?? ''}`}
        style={{ background: cat?.tint ?? 'var(--green-100)' }}
        role="img"
        aria-label={alt}
      >
        <span className="smart-fallback-emoji" aria-hidden="true">
          {category ? FALLBACK_EMOJI[category] : '📦'}
        </span>
        <span className="smart-fallback-icon" aria-hidden="true">
          <CategoryIcon id={category ?? 'package'} size={28} />
        </span>
      </div>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
