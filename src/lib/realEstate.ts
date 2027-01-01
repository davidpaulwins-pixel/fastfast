export const PROPERTY_FEE = 150000;
export const PROPERTY_SUCCESS_RATE = 0.01;

export const PROOF_CONTACTS = {
  phones: ['07048114243', '08146213519'],
  email: 'davipaulwins@gmail.com',
};

export function propertyTypeLabel(type: string): string {
  return type === 'land' ? 'Land' : 'House';
}

export function propertyStatusLabel(status: string): string {
  if (status === 'pending_payment') return 'Service fee unpaid';
  if (status === 'pending_review') return 'Waiting for FASTFAST review';
  if (status === 'active') return 'Live on FASTFAST';
  if (status === 'rejected') return 'Needs changes';
  if (status === 'sold') return 'Sold';
  return status;
}

export function successFeeLabel(status?: string): string {
  if (status === 'due') return 'Due to FASTFAST';
  if (status === 'paid') return 'Paid to FASTFAST';
  return 'Not sold yet';
}

export function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const full = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  return `https://wa.me/${full}`;
}
