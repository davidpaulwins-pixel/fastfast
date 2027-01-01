import type {
  BrandOrderStatus,
  BrandProductStatus,
  VenueDocumentKind,
  VenueEventType,
  VenueStatus,
  VenueType,
  VenueVerificationStatus,
} from './api';

export const BRAND_FEE_RATE = 0.1;

export function brandCategoryLabel(category: string): string {
  return category === 'accessories' ? 'Accessories' : 'Clothing';
}

export function brandStatusLabel(status: BrandProductStatus | string): string {
  if (status === 'active') return 'Live on FASTFAST';
  if (status === 'rejected') return 'Needs changes';
  if (status === 'pending_review') return 'Waiting for FASTFAST review';
  return status;
}

export function brandOrderStatusLabel(status: BrandOrderStatus | string): string {
  if (status === 'requested') return 'New order request';
  if (status === 'accepted') return 'Accepted';
  if (status === 'declined') return 'Declined';
  if (status === 'completed') return 'Completed';
  return status;
}

export function brandFeeLabel(status?: string): string {
  if (status === 'due') return 'Service fee due to FASTFAST';
  if (status === 'paid') return 'Service fee paid';
  return 'No fee due yet';
}

export const VENUE_TYPES: { value: VenueType; label: string }[] = [
  { value: 'event_hall', label: 'Event hall' },
  { value: 'garden', label: 'Garden or outdoor space' },
  { value: 'rooftop', label: 'Rooftop' },
  { value: 'hall', label: 'Community hall' },
  { value: 'other', label: 'Other building' },
];

export function venueTypeLabel(type: string): string {
  return VENUE_TYPES.find((item) => item.value === type)?.label || 'Venue';
}

export const VENUE_EVENT_TYPES: { value: VenueEventType; label: string }[] = [
  { value: 'birthday', label: 'Birthday party' },
  { value: 'wedding', label: 'Wedding' },
  { value: 'party', label: 'Party or celebration' },
  { value: 'meeting', label: 'Meeting or conference' },
  { value: 'other', label: 'Other event' },
];

export function venueEventLabel(type: string): string {
  return VENUE_EVENT_TYPES.find((item) => item.value === type)?.label || 'Event';
}

export function venueStatusLabel(status: VenueStatus | string): string {
  if (status === 'active') return 'Live on FASTFAST';
  if (status === 'rejected') return 'Needs changes';
  if (status === 'pending_review') return 'Waiting for FASTFAST review';
  return status;
}

export function venueVerificationLabel(status?: VenueVerificationStatus | string): string {
  if (status === 'awaiting_documents') return 'Upload ID and building papers';
  if (status === 'submitted') return 'Documents submitted for review';
  if (status === 'verified') return 'Owner and building verified';
  if (status === 'rejected') return 'Documents need changes';
  return 'Not verified';
}

export function venueBookingStatusLabel(status: string): string {
  if (status === 'requested') return 'New booking request';
  if (status === 'accepted') return 'Accepted';
  if (status === 'declined') return 'Declined';
  if (status === 'completed') return 'Completed';
  return status;
}

export interface VenueDocumentSection {
  kind: VenueDocumentKind;
  title: string;
  hint: string;
}

export const VENUE_DOCUMENT_SECTIONS: VenueDocumentSection[] = [
  {
    kind: 'government_id',
    title: 'Government ID of the building owner',
    hint: 'Upload NIN slip, passport, driver licence or voter card. JPG, PNG, WEBP or PDF. 2 MB or less.',
  },
  {
    kind: 'ownership_proof',
    title: 'Proof that you own the building or land',
    hint: 'Upload C of O, survey plan, deed, allocation letter or valid lease. JPG, PNG, WEBP or PDF. 2 MB or less.',
  },
  {
    kind: 'business_proof',
    title: 'Proof of business or building use',
    hint: 'Upload CAC certificate, business registration, permit or utility bill. JPG, PNG, WEBP or PDF. 2 MB or less.',
  },
];

export function venueDocumentLabel(kind: string): string {
  return VENUE_DOCUMENT_SECTIONS.find((item) => item.kind === kind)?.title || kind;
}
