import type { ServiceType } from './api';

export interface ServiceTypeInfo {
  id: ServiceType;
  shortTitle: string;
  title: string;
  providerTitle: string;
  blurb: string;
  shortBlurb: string;
  emoji: string;
  tint: string;
}

export const SERVICE_TYPES: ServiceTypeInfo[] = [
  {
    id: 'barber',
    shortTitle: 'Barber',
    title: 'Barber shops near you',
    providerTitle: 'Barber shop',
    blurb:
      'Tell barber shops in your city that you are coming in. Add your name, number and time. A barber accepts and calls you.',
    shortBlurb: 'Send your name, number and time.',
    emoji: '💈',
    tint: '#E8EEF9',
  },
  {
    id: 'hair_salon',
    shortTitle: 'Ladies hair salon',
    title: 'Ladies hair salons near you',
    providerTitle: 'Ladies hair salon',
    blurb:
      'Book a ladies hair salon in your city. Add your name, number, service and the time you will come in.',
    shortBlurb: 'Book a wash, braids or styling.',
    emoji: '💇🏾‍♀️',
    tint: '#FCE8F1',
  },
  {
    id: 'nail_salon',
    shortTitle: 'Nail salon',
    title: 'Nail salons near you',
    providerTitle: 'Nail salon',
    blurb:
      'Get your nails done. Tell nail salons in your city your name, number, service and time.',
    shortBlurb: 'Manicure, pedicure and nail art.',
    emoji: '💅',
    tint: '#F7E8FA',
  },
  {
    id: 'car_wash',
    shortTitle: 'Car wash',
    title: 'Quick car wash near you',
    providerTitle: 'Car wash',
    blurb:
      'Find a car wash vendor in your city. Call them or send a quick request with your car and location.',
    shortBlurb: 'Quick wash at your place or theirs.',
    emoji: '🚗',
    tint: '#E4F4F7',
  },
  {
    id: 'mechanic',
    shortTitle: 'Mechanic',
    title: 'Mechanics near you',
    providerTitle: 'Mechanic',
    blurb:
      'Faulty car, flat tire or gas fill up? Send a quick problem report with your contact details. A mechanic accepts and calls you.',
    shortBlurb: 'Faulty car, tire or gas fill up.',
    emoji: '🔧',
    tint: '#FFF0DF',
  },
  {
    id: 'groceries',
    shortTitle: 'Groceries errand',
    title: 'Send a rider for groceries',
    providerTitle: 'Grocery errand',
    blurb:
      'Write your grocery list, set a budget and add your delivery address. A rider in your city accepts and buys the groceries for you.',
    shortBlurb: 'A rider buys and brings your list.',
    emoji: '🛒',
    tint: '#E6F4E0',
  },
];

export const PROVIDER_TYPES = SERVICE_TYPES.filter((item) => item.id !== 'groceries');

export function serviceInfo(type: string): ServiceTypeInfo {
  return SERVICE_TYPES.find((item) => item.id === type) ?? SERVICE_TYPES[0];
}

export function serviceLabel(type: string): string {
  return serviceInfo(type).shortTitle;
}

export function formatRequestTime(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function requestStatusLabel(status: string): string {
  if (status === 'accepted') return 'Accepted';
  if (status === 'completed') return 'Completed';
  if (status === 'cancelled') return 'Cancelled';
  return 'Waiting for someone to accept';
}
