import {
  Baby,
  Droplets,
  HeartPulse,
  LayoutGrid,
  Package,
  PlugZap,
  Send,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Sofa,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  all: LayoutGrid,
  food: UtensilsCrossed,
  appliances: PlugZap,
  furniture: Sofa,
  groceries: ShoppingBasket,
  fashion: Shirt,
  beauty: Sparkles,
  health: HeartPulse,
  soap: Droplets,
  accessories: ShoppingBag,
  baby: Baby,
  transport: Send,
  package: Package,
};

export function CategoryIcon({ id, size = 22 }: { id: string; size?: number }) {
  const Icon = ICONS[id] ?? Package;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}
