export type CategoryId =
  | 'food'
  | 'appliances'
  | 'furniture'
  | 'groceries'
  | 'fashion'
  | 'beauty'
  | 'health'
  | 'soap'
  | 'accessories'
  | 'baby';

export type StoreKind =
  | 'restaurant'
  | 'appliance'
  | 'furniture'
  | 'market'
  | 'grocery'
  | 'fashion'
  | 'beauty'
  | 'health'
  | 'soap'
  | 'accessories'
  | 'baby';

export type Speed = 'standard' | 'express';
export type PaymentMethod = 'transfer' | 'card' | 'cod';
export type ShipmentSizeId = 'small' | 'medium' | 'large' | 'bulky';

export interface City {
  id: string;
  name: string;
  state: string;
  baseFee: number;
  eta: string;
  areas: string[];
}

export interface Store {
  id: string;
  name: string;
  kind: StoreKind;
  tagline: string;
  cities: string[];
  area: string;
  rating: number;
  reviews: number;
  prepMins: number;
  emoji: string;
  accent: string;
  local?: boolean;
  badge?: string;
  phone?: string;
}

export interface Product {
  id: string;
  storeId: string;
  name: string;
  description: string;
  price: number;
  category: CategoryId;
  image: string;
  rating: number;
  reviews: number;
  prepMins: number;
  tags: string[];
  popular?: boolean;
  bulky?: boolean;
  unit?: string;
}

export interface ShipmentDetails {
  cityId: string;
  pickupAddress: string;
  dropoffAddress: string;
  receiverName: string;
  receiverPhone: string;
  sizeId: ShipmentSizeId;
  express: boolean;
  fragile: boolean;
  note?: string;
}

export interface CartLine {
  id: string;
  kind: 'product' | 'shipment';
  productId?: string;
  name: string;
  subtitle: string;
  price: number;
  qty: number;
  image?: string;
  storeId?: string;
  category?: CategoryId;
  bulky?: boolean;
  shipment?: ShipmentDetails;
}

export interface Shares {
  producer: number;
  creator: number;
  transporter: number;
  platform: number;
}

export interface CartTotals {
  itemsSubtotal: number;
  shipmentSubtotal: number;
  productDeliveryFee: number;
  total: number;
  productCount: number;
  bulkyCount: number;
  hasProducts: boolean;
  hasShipments: boolean;
  shares: Shares;
}

export interface CustomerDetails {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  area: string;
  landmark?: string;
  notes?: string;
}

export interface Rider {
  name: string;
  phone: string;
  bike: string;
}

export interface Order {
  id: string;
  createdAt: string;
  cityId: string;
  lines: CartLine[];
  speed: Speed;
  customer: CustomerDetails;
  paymentMethod: PaymentMethod;
  etaLabel: string;
  statusIndex: number;
  rider: Rider;
  totals: CartTotals;
}
