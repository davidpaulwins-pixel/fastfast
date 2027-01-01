import type { BuyerIdType, PropertyDocumentKind } from './api';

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

export interface PropertyDocumentSection {
  kind: PropertyDocumentKind;
  title: string;
  hint: string;
  accept: string;
  maxFiles: number;
}

export const PROPERTY_DOCUMENT_SECTIONS: PropertyDocumentSection[] = [
  {
    kind: 'property_photo',
    title: 'Pictures of the property',
    hint: 'Upload clear photos of the house or land from different sides. JPG, PNG or WEBP. Up to 6 photos.',
    accept: 'image/jpeg,image/png,image/webp',
    maxFiles: 6,
  },
  {
    kind: 'ownership_proof',
    title: 'Proof of land or house ownership',
    hint: 'Upload the C of O, survey plan, deed of assignment or allocation letter. JPG, PNG, WEBP or PDF. Up to 4 files.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
    maxFiles: 4,
  },
  {
    kind: 'agent_id',
    title: 'Proof that the agent is real',
    hint: 'Upload a government ID: NIN slip, passport, driver licence or voter card. JPG, PNG, WEBP or PDF. Up to 2 files.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
    maxFiles: 2,
  },
  {
    kind: 'agent_business_proof',
    title: 'Proof of real estate business',
    hint: 'Upload CAC certificate, agency licence or business registration papers. JPG, PNG, WEBP or PDF. Up to 2 files.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
    maxFiles: 2,
  },
];

export function propertyDocumentKindLabel(kind: string): string {
  if (kind === 'property_photo') return 'Property picture';
  if (kind === 'ownership_proof') return 'Proof of ownership';
  if (kind === 'agent_id') return 'Agent government ID';
  if (kind === 'agent_business_proof') return 'Proof of real estate business';
  return kind;
}

export function verificationStatusLabel(status?: string): string {
  if (status === 'awaiting_documents') return 'Upload pictures and proof';
  if (status === 'submitted') return 'Documents submitted for review';
  if (status === 'verified') return 'Documents verified';
  if (status === 'rejected') return 'Documents rejected';
  return '';
}

export function buyerVerificationStatusLabel(status: string): string {
  if (status === 'verified') return 'Identity verified';
  if (status === 'pending') return 'Waiting for FASTFAST review';
  if (status === 'rejected') return 'Needs changes';
  return 'Not verified';
}

export const BUYER_ID_TYPES: { value: BuyerIdType; label: string }[] = [
  { value: 'nin', label: 'NIN slip' },
  { value: 'passport', label: 'International passport' },
  { value: 'drivers_license', label: 'Driver licence' },
  { value: 'voter_card', label: 'Voter card' },
];

export function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const full = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  return `https://wa.me/${full}`;
}
