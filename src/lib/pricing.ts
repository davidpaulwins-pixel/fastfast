import type { CartLine, CartTotals, City, Shares, ShipmentSizeId, Speed } from '../types';

/** The fair-pay rule used across the whole app. */
export const RATES = {
  /** Producer keeps 82 kobo of every naira of item sales. */
  producerItems: 0.82,
  /** Creator (the partner who listed or referred the sale) earns 4 kobo per naira. */
  creatorItems: 0.04,
  /** FASTFAST keeps the remaining 14 kobo of item sales. */
  platformItems: 0.14,
  /** The rider keeps 85 kobo of every naira of delivery fees. */
  transporterDelivery: 0.85,
  /** FASTFAST keeps 15 kobo of delivery fees for dispatch and support. */
  platformDelivery: 0.15,
} as const;

export const BULKY_SURCHARGE = 2500;
export const EXPRESS_MULTIPLIER = 1.6;

export const SHIPMENT_SIZES: {
  id: ShipmentSizeId;
  label: string;
  weight: string;
  description: string;
  price: number;
}[] = [
  {
    id: 'small',
    label: 'Small',
    weight: 'Up to 2 kg',
    description: 'Documents, small parcels, food packs.',
    price: 2500,
  },
  {
    id: 'medium',
    label: 'Medium',
    weight: 'Up to 10 kg',
    description: 'Cartons, grocery bags, small appliances.',
    price: 4500,
  },
  {
    id: 'large',
    label: 'Large',
    weight: 'Up to 25 kg',
    description: 'Large boxes, suitcases, bulk shopping.',
    price: 7500,
  },
  {
    id: 'bulky',
    label: 'Bulky',
    weight: 'Up to 100 kg',
    description: 'Furniture, fridges, gas cylinders, building items.',
    price: 15000,
  },
];

export const FRAGILE_FEE = 500;

export function roundTo50(value: number): number {
  return Math.round(value / 50) * 50;
}

export function calcShares(itemsSubtotal: number, deliveryPool: number): Shares {
  const producer = Math.round(itemsSubtotal * RATES.producerItems);
  const creator = Math.round(itemsSubtotal * RATES.creatorItems);
  const platformItems = itemsSubtotal - producer - creator;
  const transporter = Math.round(deliveryPool * RATES.transporterDelivery);
  const platformDelivery = deliveryPool - transporter;

  return {
    producer,
    creator,
    transporter,
    platform: platformItems + platformDelivery,
  };
}

export function quoteShipment(sizeId: ShipmentSizeId, express: boolean, fragile: boolean): number {
  const size = SHIPMENT_SIZES.find((item) => item.id === sizeId) ?? SHIPMENT_SIZES[0];
  let price = size.price;
  if (express) price = roundTo50(price * EXPRESS_MULTIPLIER);
  if (fragile) price += FRAGILE_FEE;
  return price;
}

export function productDeliveryFee(
  city: City,
  bulkyCount: number,
  speed: Speed,
  hasProducts: boolean,
): number {
  if (!hasProducts) return 0;
  const standard = city.baseFee + bulkyCount * BULKY_SURCHARGE;
  return speed === 'express' ? roundTo50(standard * EXPRESS_MULTIPLIER) : standard;
}

export function calcCart(lines: CartLine[], city: City, speed: Speed): CartTotals {
  const productLines = lines.filter((line) => line.kind === 'product');
  const shipmentLines = lines.filter((line) => line.kind === 'shipment');

  const itemsSubtotal = productLines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const shipmentSubtotal = shipmentLines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const bulkyCount = productLines.reduce((sum, line) => sum + (line.bulky ? line.qty : 0), 0);
  const hasProducts = productLines.length > 0;
  const hasShipments = shipmentLines.length > 0;

  const productDelivery = productDeliveryFee(city, bulkyCount, speed, hasProducts);
  const total = itemsSubtotal + shipmentSubtotal + productDelivery;
  const shares = calcShares(itemsSubtotal, productDelivery + shipmentSubtotal);

  return {
    itemsSubtotal,
    shipmentSubtotal,
    productDeliveryFee: productDelivery,
    total,
    productCount: productLines.reduce((sum, line) => sum + line.qty, 0),
    bulkyCount,
    hasProducts,
    hasShipments,
    shares,
  };
}
