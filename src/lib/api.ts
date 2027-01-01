import type {
  CartLine,
  CartTotals,
  CustomerDetails,
  PaymentMethod,
  Rider,
  Shares,
  ShipmentDetails,
  Speed,
} from '../types';

export type Role = 'vendor' | 'rider' | 'admin' | 'customer' | 'provider' | 'agent' | 'brand' | 'venue';
export type PropertyType = 'house' | 'land';
export type PropertyStatus = 'pending_payment' | 'pending_review' | 'active' | 'rejected' | 'sold';
export type ProviderType = 'barber' | 'hair_salon' | 'nail_salon' | 'car_wash' | 'mechanic';
export type ServiceType = ProviderType | 'groceries';
export type AccountStatus = 'active' | 'pending' | 'suspended';
export type OrderStatus =
  | 'pending_payment'
  | 'awaiting_vendor'
  | 'preparing'
  | 'ready_for_pickup'
  | 'rider_assigned'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cod' | 'refunded';
export type StoreFulfillmentStatus = 'new' | 'preparing' | 'ready';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  status: AccountStatus;
  createdAt: string;
  storeId?: string;
  storeName?: string;
  cityId?: string;
  serviceType?: ProviderType;
  agencyName?: string;
  brandName?: string;
  verificationStatus?: string;
  instagram?: string;
  about?: string;
  businessName?: string;
  area?: string;
  address?: string;
  description?: string;
  bankName?: string;
  bankCode?: string;
  accountLast4?: string;
  payoutReady?: boolean;
  bikeNumber?: string;
}

export interface AppConfig {
  appName: string;
  paystackConfigured: boolean;
  platformPayout: { provider: string; accountNumber: string };
}

export interface StoreOption {
  id: string;
  name: string;
  kind: string;
  area: string;
  tagline: string;
  cities: string[];
}

export interface OrderStoreView {
  storeId: string;
  storeName: string;
  status: StoreFulfillmentStatus;
}

export interface ApiOrder {
  id: string;
  createdAt: string;
  updatedAt: string;
  cityId: string;
  speed: Speed;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  etaLabel: string;
  hasProducts: boolean;
  hasShipments: boolean;
  customer: CustomerDetails;
  lines: CartLine[];
  totals: CartTotals;
  shares: Shares;
  rider: Rider | null;
  riderLocation: { lat: number; lng: number; updatedAt: string } | null;
  stores: OrderStoreView[];
  deliveryCode?: string;
  paidAt: string | null;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}

export interface VendorOrder {
  id: string;
  createdAt: string;
  status: OrderStatus;
  storeStatus: StoreFulfillmentStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  cityId: string;
  speed: Speed;
  etaLabel: string;
  customer: CustomerDetails;
  lines: CartLine[];
  itemsSubtotal: number;
  producerShare: number;
  orderTotal: number;
  rider: Rider | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}

export interface RiderJob {
  id: string;
  createdAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  cityId: string;
  cityName: string;
  speed: Speed;
  etaLabel: string;
  customer: CustomerDetails;
  stores: OrderStoreView[];
  lines: CartLine[];
  totals: CartTotals;
  shares: Shares;
  earnings: number;
  collectsCash: boolean;
  cashAmount: number;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}

export interface RiderJobs {
  available: RiderJob[];
  mine: RiderJob[];
  completed: RiderJob[];
}

export type LedgerStatus = 'available' | 'processing' | 'paid' | 'manual' | 'creator' | 'platform';
export type PartyType = 'producer' | 'creator' | 'transporter' | 'platform';

export interface LedgerEntry {
  id: number;
  orderId: string;
  partyType: PartyType;
  partyUserId: number | null;
  storeId: string | null;
  amount: number;
  status: LedgerStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  orderTotal: number;
  paymentMethod?: PaymentMethod;
  orderPaymentStatus?: PaymentStatus;
}

export interface Balance {
  available: number;
  processing: number;
  paid: number;
  manual: number;
}

export interface VendorProfile {
  storeId: string;
  storeName: string;
  cityId: string;
  bankName: string;
  bankCode: string;
  accountLast4: string;
  payoutReady: boolean;
}

export interface RiderProfile {
  cityId: string;
  cityName: string;
  bikeNumber: string;
  bankName: string;
  bankCode: string;
  accountLast4: string;
  payoutReady: boolean;
}

export interface VendorSummary {
  profile: VendorProfile;
  ordersCount: number;
  balance: Balance;
  entries: LedgerEntry[];
}

export interface RiderSummary {
  profile: RiderProfile;
  balance: Balance;
  entries: LedgerEntry[];
}

export interface RiderOpportunity {
  key: string;
  kind: 'delivery_job' | 'grocery_errand';
  refId: string;
  title: string;
  summary: string;
  area: string;
  earnings: number | null;
  collectsCash: boolean;
  cashAmount: number;
  createdAt: string;
}

export interface RiderAlert {
  id: number;
  kind: 'delivery_job' | 'grocery_errand';
  refId: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
}

export interface RiderOpportunities {
  profile: {
    cityId: string;
    cityName: string;
    bikeNumber: string;
  };
  opportunities: RiderOpportunity[];
  counts: {
    deliveryJobs: number;
    groceryErrands: number;
    total: number;
  };
  potentialEarnings: number;
  alerts: RiderAlert[];
  unreadCount: number;
  updatedAt: string;
}

export interface PendingVendor {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  storeId: string;
  storeName: string;
  cityId: string;
  bankName: string;
  accountName: string;
  accountLast4: string;
}

export interface AdminOrderRow {
  id: string;
  createdAt: string;
  cityId: string;
  customerName: string;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  hasProducts: boolean;
  hasShipments: boolean;
}

export interface AdminLedgerEntry {
  id: number;
  orderId: string;
  partyType: PartyType;
  partyName: string;
  partyEmail: string | null;
  storeId: string | null;
  storeName: string | null;
  amount: number;
  status: LedgerStatus;
  note: string | null;
  transferCode: string | null;
  transferReference: string | null;
  otpRequired: boolean;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  orderPaymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
}

export interface LedgerSummary {
  available: number;
  processing: number;
  paid: number;
  manual: number;
  creatorPool: number;
  platform: number;
}

export interface AdminRider {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  status: string;
  cityId: string | null;
  bikeNumber: string | null;
  createdAt: string;
}

export interface PropertyAgent {
  name: string;
  agencyName: string | null;
  phone: string | null;
  email: string | null;
  area?: string | null;
}

export type PropertyDocumentKind =
  | 'property_photo'
  | 'ownership_proof'
  | 'agent_id'
  | 'agent_business_proof';

export interface PropertyDocument {
  id: number;
  kind: PropertyDocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  fileUrl?: string;
}

export interface PropertyPhoto {
  id: number;
  fileName: string;
  url: string;
}

export interface PropertyListing {
  id: string;
  title: string;
  propertyType: PropertyType;
  cityId: string;
  cityName: string;
  area: string;
  location: string;
  size: string;
  price: number;
  description: string;
  imageUrl: string | null;
  status: PropertyStatus;
  createdAt: string;
  publishedAt: string | null;
  soldAt: string | null;
  photos?: PropertyPhoto[];
  canContact?: boolean;
  agent: PropertyAgent | null;
  proofNote?: string;
  feeAmount?: number;
  feeStatus?: 'unpaid' | 'paid';
  paidAt?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  updatedAt?: string;
  salePrice?: number | null;
  successFee?: number | null;
  successFeeStatus?: 'none' | 'due' | 'paid';
  verificationStatus?: 'awaiting_documents' | 'submitted' | 'verified' | 'rejected';
  documentsSubmittedAt?: string | null;
  documents?: PropertyDocument[];
}

export type BuyerIdType = 'nin' | 'passport' | 'drivers_license' | 'voter_card';

export interface BuyerVerification {
  status: 'pending' | 'verified' | 'rejected';
  userId?: number;
  accountName?: string;
  accountEmail?: string;
  accountPhone?: string;
  fullLegalName: string;
  phone: string;
  idType: BuyerIdType;
  idNumber: string;
  address: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  documentFileName: string;
  documentMimeType: string;
  documentSizeBytes: number;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
  hasDocument?: boolean;
}

export interface BuyerVerificationPayload {
  fullLegalName: string;
  phone: string;
  idType: BuyerIdType;
  idNumber: string;
  address: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

export interface PropertyDocumentUploadPayload {
  kind: PropertyDocumentKind;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

export type BrandProductCategory = 'clothing' | 'accessories';
export type BrandProductStatus = 'pending_review' | 'active' | 'rejected';
export type BrandOrderStatus = 'requested' | 'accepted' | 'declined' | 'completed';

export interface BrandProduct {
  id: string;
  name: string;
  category: BrandProductCategory;
  description: string;
  price: number;
  sizes: string;
  stock: number;
  status: BrandProductStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  imageUrl: string;
  brand: {
    id: number;
    brandName: string;
    fullName: string;
    cityId: string;
    cityName: string;
    area: string;
    instagram: string | null;
  } | null;
}

export interface BrandOrder {
  id: string;
  productId: string;
  productName: string;
  productImageUrl: string;
  brand: { brandName: string; cityName: string } | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  brandShare: number;
  platformFee: number;
  feeStatus: 'none' | 'due' | 'paid';
  status: BrandOrderStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  completedAt: string | null;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string | null;
  cityId?: string;
  cityName?: string;
  deliveryAddress?: string;
  note?: string;
}

export interface BrandProfile {
  brandName: string;
  cityId: string;
  cityName: string;
  area: string;
  instagram: string;
  about: string;
}

export interface BrandDashboardResponse {
  profile: BrandProfile;
  products: BrandProduct[];
  orders: BrandOrder[];
  feeRate: number;
}

export interface RegisterBrandPayload {
  brandName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  instagram?: string;
  about?: string;
}

export interface CreateBrandProductPayload {
  name: string;
  category: BrandProductCategory;
  description: string;
  price: number;
  sizes?: string;
  stock: number;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

export interface CreateBrandOrderPayload {
  productId: string;
  quantity: number;
  customerName: string;
  customerPhone: string;
  cityId: string;
  deliveryAddress: string;
  note?: string;
}

export type VenueType = 'event_hall' | 'garden' | 'rooftop' | 'hall' | 'other';
export type VenueVerificationStatus = 'awaiting_documents' | 'submitted' | 'verified' | 'rejected';
export type VenueDocumentKind = 'government_id' | 'ownership_proof' | 'business_proof';
export type VenueStatus = 'pending_review' | 'active' | 'rejected';
export type VenueEventType = 'birthday' | 'wedding' | 'party' | 'meeting' | 'other';
export type VenueBookingStatus = 'requested' | 'accepted' | 'declined' | 'completed';

export interface VenueDocument {
  id: number;
  kind: VenueDocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  fileUrl?: string;
}

export interface VenueOwner {
  id?: number;
  businessName: string;
  fullName?: string;
  email?: string;
  phone?: string;
  area: string;
  address?: string;
  about?: string;
  verificationStatus?: VenueVerificationStatus;
  reviewNote?: string | null;
  verified?: boolean;
}

export interface VenueListing {
  id: string;
  name: string;
  venueType: VenueType;
  cityId: string;
  cityName: string;
  area: string;
  location: string;
  capacity: number;
  pricePerDay: number;
  description: string;
  status: VenueStatus;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  imageUrl: string;
  hasImage: boolean;
  owner: VenueOwner | null;
}

export interface VenueBooking {
  id: string;
  venueId: string;
  venueName: string;
  venueCityId: string;
  venueCityName: string;
  venueAddress: string;
  venuePricePerDay: number;
  owner: { businessName: string; phone: string; email: string };
  eventType: VenueEventType;
  purpose: string;
  eventDate: string;
  guests: number;
  status: VenueBookingStatus;
  createdAt: string;
  updatedAt: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string | null;
  note?: string;
}

export interface VenueProfile {
  businessName: string;
  cityId: string;
  cityName: string;
  area: string;
  address: string;
  about: string;
  verificationStatus: VenueVerificationStatus;
  reviewNote: string | null;
  submittedAt: string | null;
}

export interface VenueDashboardResponse {
  profile: VenueProfile;
  documents: VenueDocument[];
  listings: VenueListing[];
  bookings: VenueBooking[];
}

export interface AdminVenueProfile extends VenueProfile {
  userId: number;
  fullName: string;
  email: string;
  phone: string;
  reviewedAt: string | null;
  createdAt: string;
  documents: VenueDocument[];
}

export interface RegisterVenuePayload {
  businessName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  address: string;
  about?: string;
}

export interface VenueDocumentUploadPayload {
  kind: VenueDocumentKind;
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

export interface CreateVenueListingPayload {
  name: string;
  venueType: VenueType;
  cityId: string;
  area: string;
  location: string;
  capacity: number;
  pricePerDay: number;
  description: string;
  image?: { fileName: string; mimeType: string; dataBase64: string };
}

export interface CreateVenueBookingPayload {
  venueId: string;
  customerName: string;
  customerPhone: string;
  eventType: VenueEventType;
  purpose: string;
  eventDate: string;
  guests: number;
  note?: string;
}

export interface AgentPropertiesResponse {
  profile: {
    agencyName: string;
    cityId: string;
    cityName: string;
    area: string;
    address: string | null;
    about: string | null;
  };
  properties: PropertyListing[];
  feeAmount: number;
  successFeeRate: number;
}

export interface RegisterAgentPayload {
  agencyName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  address?: string;
  about?: string;
}

export interface CreatePropertyPayload {
  title: string;
  propertyType: PropertyType;
  cityId: string;
  area: string;
  location: string;
  size: string;
  price: number;
  description: string;
  imageUrl?: string;
  proofNote: string;
  proofConfirmed: boolean;
}

export interface AdminOverview {
  stats: {
    orders: number;
    onlinePaidOrders: number;
    codOrders: number;
    onlineRevenue: number;
    vendorsActive: number;
    vendorsPending: number;
    ridersActive: number;
  };
  ledgerSummary: LedgerSummary;
  pendingVendors: PendingVendor[];
  riders: AdminRider[];
  properties: PropertyListing[];
  buyerVerifications: BuyerVerification[];
  brandProducts: BrandProduct[];
  brandOrders: BrandOrder[];
  venueProfiles: AdminVenueProfile[];
  venueListings: VenueListing[];
  recentOrders: AdminOrderRow[];
  ledger: AdminLedgerEntry[];
  paystackConfigured: boolean;
}

export interface PayoutOutcome {
  entryId: number;
  ok: boolean;
  error?: string;
  payee?: string;
  amount?: number;
  status?: string;
  transferCode?: string | null;
  requiresOtp?: boolean;
}

export interface PayoutResult {
  attempted?: number;
  checked?: number;
  sent?: number;
  failed?: number;
  remaining?: number;
  requiresOtp?: boolean;
  results: PayoutOutcome[];
  ledgerSummary: LedgerSummary;
  ledger: AdminLedgerEntry[];
}

export interface PayoutResendResult {
  ok: true;
  message: string;
  ledgerSummary: LedgerSummary;
  ledger: AdminLedgerEntry[];
}

export interface RegisterVendorPayload {
  storeId: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export interface RegisterCustomerPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface RegisterProviderPayload {
  serviceType: ProviderType;
  businessName: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  area: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  description?: string;
}

export interface ServiceProvider {
  id: number;
  businessName: string;
  fullName: string;
  serviceType: ProviderType;
  cityId: string;
  area: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  phone: string;
  createdAt: string;
}

export interface ServiceRequestDetails {
  service?: string;
  time?: string;
  notes?: string;
  vehicle?: string;
  address?: string;
  location?: string;
  problem?: string;
  problemDetails?: string;
  list?: string;
  budget?: number | null;
}

export interface ServiceRequestProvider {
  kind: 'provider' | 'rider';
  name: string;
  phone: string;
  businessName?: string | null;
  area?: string | null;
  address?: string | null;
  bike?: string;
}

export interface ServiceRequest {
  id: string;
  serviceType: ServiceType;
  cityId: string;
  cityName: string;
  status: 'pending' | 'accepted' | 'completed' | 'cancelled';
  customer: { fullName: string; phone: string };
  details: ServiceRequestDetails;
  provider: ServiceRequestProvider | null;
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
}

export interface ProviderRequests {
  profile: {
    serviceType: ProviderType;
    businessName: string;
    cityId: string;
    cityName: string;
    area: string;
    address: string | null;
    description: string | null;
  };
  pending: ServiceRequest[];
  mine: ServiceRequest[];
  completed: ServiceRequest[];
}

export interface GroceryRequests {
  pending: ServiceRequest[];
  mine: ServiceRequest[];
  completed: ServiceRequest[];
}

export interface CreateServiceRequestPayload {
  serviceType: ServiceType;
  cityId: string;
  fullName: string;
  phone: string;
  service?: string;
  time?: string;
  notes?: string;
  vehicle?: string;
  address?: string;
  location?: string;
  problem?: string;
  problemDetails?: string;
  list?: string;
  budget?: number | string | null;
}

export interface RegisterRiderPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  cityId: string;
  bikeNumber: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export type OrderLineInput =
  | { kind: 'product'; productId: string; qty: number }
  | { kind: 'shipment'; shipment: ShipmentDetails };

export interface CreateOrderPayload {
  cityId: string;
  speed: Speed;
  paymentMethod: PaymentMethod;
  customer: CustomerDetails;
  lines: OrderLineInput[];
}

export interface CreateOrderResult {
  order: ApiOrder;
  authorizationUrl: string | null;
  accessToken: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError('Cannot reach the FASTFAST server. Check your connection and try again.');
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

/* Public */
export const getConfig = () => api<AppConfig>('/config');
export const getMe = () => api<{ user: AuthUser | null }>('/auth/me');
export const login = (email: string, password: string) =>
  api<{ user: AuthUser }>('/auth/login', { method: 'POST', body: { email, password } });
export const logout = () => api<{ ok: true }>('/auth/logout', { method: 'POST' });
export const forgotPassword = (email: string) =>
  api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email } });
export const resetPassword = (token: string, password: string) =>
  api<{ ok: true; message: string }>('/auth/reset-password', {
    method: 'POST',
    body: { token, password },
  });
export const getAvailableStores = () => api<{ stores: StoreOption[] }>('/auth/stores');
export const registerVendor = (payload: RegisterVendorPayload) =>
  api<{ message: string; status: 'pending' }>('/auth/register/vendor', { method: 'POST', body: payload });
export const registerRider = (payload: RegisterRiderPayload) =>
  api<{ user: AuthUser }>('/auth/register/rider', { method: 'POST', body: payload });
export const registerCustomer = (payload: RegisterCustomerPayload) =>
  api<{ user: AuthUser }>('/auth/register/customer', { method: 'POST', body: payload });
export const registerProvider = (payload: RegisterProviderPayload) =>
  api<{ user: AuthUser }>('/auth/register/provider', { method: 'POST', body: payload });
export const registerAgent = (payload: RegisterAgentPayload) =>
  api<{ user: AuthUser }>('/auth/register/agent', { method: 'POST', body: payload });
export const getProperties = (filters: { type?: string; cityId?: string; q?: string } = {}) => {
  const params = new URLSearchParams();
  if (filters.type) params.set('type', filters.type);
  if (filters.cityId) params.set('cityId', filters.cityId);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return api<{ properties: PropertyListing[] }>(`/properties${query ? `?${query}` : ''}`);
};
export const getProperty = (propertyId: string) =>
  api<{ property: PropertyListing }>(`/properties/${encodeURIComponent(propertyId)}`);
export const getAgentProperties = () => api<AgentPropertiesResponse>('/agent/properties');
export const createProperty = (payload: CreatePropertyPayload) =>
  api<{ property: PropertyListing }>('/agent/properties', { method: 'POST', body: payload });
export const payPropertyFee = (propertyId: string) =>
  api<{ authorizationUrl: string }>(`/agent/properties/${encodeURIComponent(propertyId)}/pay-fee`, {
    method: 'POST',
  });
export const uploadPropertyDocument = (
  propertyId: string,
  payload: PropertyDocumentUploadPayload,
) =>
  api<{ property: PropertyListing }>(
    `/agent/properties/${encodeURIComponent(propertyId)}/documents`,
    { method: 'POST', body: payload },
  );
export const deletePropertyDocument = (propertyId: string, docId: number) =>
  api<{ property: PropertyListing }>(
    `/agent/properties/${encodeURIComponent(propertyId)}/documents/${docId}`,
    { method: 'DELETE' },
  );
export const submitPropertyDocuments = (propertyId: string) =>
  api<{ property: PropertyListing }>(
    `/agent/properties/${encodeURIComponent(propertyId)}/submit-documents`,
    { method: 'POST' },
  );
export const markPropertySold = (propertyId: string, salePrice?: number) =>
  api<{ property: PropertyListing }>(`/agent/properties/${encodeURIComponent(propertyId)}/sold`, {
    method: 'POST',
    body: salePrice === undefined ? {} : { salePrice },
  });
export const getServiceProviders = (type: ProviderType, cityId: string) =>
  api<{ providers: ServiceProvider[] }>(
    `/service-providers?type=${encodeURIComponent(type)}&cityId=${encodeURIComponent(cityId)}`,
  );
export const createServiceRequest = (payload: CreateServiceRequestPayload) =>
  api<{ request: ServiceRequest; accessToken: string }>('/service-requests', {
    method: 'POST',
    body: payload,
  });
export const getServiceRequest = (requestId: string, token?: string) =>
  api<{ request: ServiceRequest }>(
    `/service-requests/${encodeURIComponent(requestId)}${token ? `?t=${encodeURIComponent(token)}` : ''}`,
  );
export const getCustomerRequests = () => api<{ requests: ServiceRequest[] }>('/customer/requests');
export const getCustomerVerification = () =>
  api<{ verification: BuyerVerification | null; propertyContactRequired: boolean }>(
    '/customer/verification',
  );
export const submitCustomerVerification = (payload: BuyerVerificationPayload) =>
  api<{ verification: BuyerVerification }>('/customer/verification', {
    method: 'POST',
    body: payload,
  });
export const getBanks = () => api<{ banks: { name: string; code: string }[] }>('/paystack/banks');

/* Customer orders */
export const createOrder = (payload: CreateOrderPayload) =>
  api<CreateOrderResult>('/orders', { method: 'POST', body: payload });
export const getOrder = (orderId: string, token?: string) =>
  api<{ order: ApiOrder }>(
    `/orders/${encodeURIComponent(orderId)}${token ? `?t=${encodeURIComponent(token)}` : ''}`,
  );
export const payOrder = (orderId: string, token?: string) =>
  api<{ authorizationUrl: string }>(`/orders/${encodeURIComponent(orderId)}/pay`, {
    method: 'POST',
    body: token ? { token } : {},
  });
export const getCustomerOrders = () => api<{ orders: ApiOrder[] }>('/customer/orders');

/* Vendor */
export const getVendorOrders = () => api<{ orders: VendorOrder[] }>('/vendor/orders');
export const updateVendorOrderStatus = (orderId: string, status: 'preparing' | 'ready') =>
  api<{ order: VendorOrder }>(`/vendor/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'POST',
    body: { status },
  });
export const getVendorSummary = () => api<VendorSummary>('/vendor/summary');

/* Rider */
export const getRiderJobs = () => api<RiderJobs>('/rider/jobs');
export const acceptRiderJob = (orderId: string) =>
  api<{ job: RiderJob }>(`/rider/jobs/${encodeURIComponent(orderId)}/accept`, { method: 'POST' });
export const updateRiderJobStatus = (orderId: string, status: 'picked_up' | 'on_the_way') =>
  api<{ job: RiderJob }>(`/rider/jobs/${encodeURIComponent(orderId)}/status`, {
    method: 'POST',
    body: { status },
  });
export const deliverRiderJob = (orderId: string, code: string) =>
  api<{ ok: true; job: RiderJob; message: string }>(`/rider/jobs/${encodeURIComponent(orderId)}/deliver`, {
    method: 'POST',
    body: { code },
  });
export const updateRiderLocation = (orderId: string, lat: number, lng: number) =>
  api<{ ok: true; location: { lat: number; lng: number; updatedAt: string } }>(
    `/rider/jobs/${encodeURIComponent(orderId)}/location`,
    { method: 'POST', body: { lat, lng } },
  );
export const getRiderSummary = () => api<RiderSummary>('/rider/summary');
export const getRiderOpportunities = () => api<RiderOpportunities>('/rider/opportunities');
export const markRiderAlertsRead = () =>
  api<{ ok: true; marked: number }>('/rider/alerts/read', { method: 'POST' });
export const getRiderGroceryRequests = () => api<GroceryRequests>('/rider/grocery-requests');
export const acceptRiderGroceryRequest = (requestId: string) =>
  api<{ request: ServiceRequest }>(`/rider/grocery-requests/${encodeURIComponent(requestId)}/accept`, {
    method: 'POST',
  });
export const completeRiderGroceryRequest = (requestId: string) =>
  api<{ request: ServiceRequest }>(`/rider/grocery-requests/${encodeURIComponent(requestId)}/complete`, {
    method: 'POST',
  });

/* Service providers */
export const getProviderRequests = () => api<ProviderRequests>('/provider/requests');
export const acceptProviderRequest = (requestId: string) =>
  api<{ request: ServiceRequest }>(`/provider/requests/${encodeURIComponent(requestId)}/accept`, {
    method: 'POST',
  });
export const completeProviderRequest = (requestId: string) =>
  api<{ request: ServiceRequest }>(`/provider/requests/${encodeURIComponent(requestId)}/complete`, {
    method: 'POST',
  });

/* Admin */
export const getAdminOverview = () => api<AdminOverview>('/admin/overview');
export const approveVendor = (userId: number) =>
  api<{ user: AuthUser }>(`/admin/vendors/${userId}/approve`, { method: 'POST' });
export const rejectVendor = (userId: number) =>
  api<{ ok: true }>(`/admin/vendors/${userId}/reject`, { method: 'POST' });
export const runPayouts = () => api<PayoutResult>('/admin/payouts/run', { method: 'POST' });
export const refreshPayouts = () => api<PayoutResult>('/admin/payouts/refresh', { method: 'POST' });
export const finalizePayout = (entryId: number, otp: string) =>
  api<PayoutResult>('/admin/payouts/finalize', { method: 'POST', body: { entryId, otp } });
export const resendPayoutOtp = (entryId: number) =>
  api<PayoutResendResult>('/admin/payouts/resend-otp', { method: 'POST', body: { entryId } });
export const confirmPropertyFee = (propertyId: string) =>
  api<{ property: PropertyListing }>(`/admin/properties/${encodeURIComponent(propertyId)}/confirm-fee`, {
    method: 'POST',
  });
export const approveProperty = (propertyId: string) =>
  api<{ property: PropertyListing }>(`/admin/properties/${encodeURIComponent(propertyId)}/approve`, {
    method: 'POST',
  });
export const rejectProperty = (propertyId: string, note?: string) =>
  api<{ property: PropertyListing }>(`/admin/properties/${encodeURIComponent(propertyId)}/reject`, {
    method: 'POST',
    body: note ? { note } : {},
  });
export const markPropertySuccessFeePaid = (propertyId: string) =>
  api<{ property: PropertyListing }>(
    `/admin/properties/${encodeURIComponent(propertyId)}/success-fee-paid`,
    { method: 'POST' },
  );
export const verifyBuyer = (userId: number) =>
  api<{ verification: BuyerVerification }>(`/admin/buyer-verifications/${userId}/verify`, {
    method: 'POST',
  });
export const rejectBuyer = (userId: number, note?: string) =>
  api<{ verification: BuyerVerification }>(`/admin/buyer-verifications/${userId}/reject`, {
    method: 'POST',
    body: note ? { note } : {},
  });

/* Young brands, venues and baby section */
export const registerBrand = (payload: RegisterBrandPayload) =>
  api<{ user: AuthUser }>('/auth/register/brand', { method: 'POST', body: payload });
export const registerVenue = (payload: RegisterVenuePayload) =>
  api<{ user: AuthUser }>('/auth/register/venue', { method: 'POST', body: payload });
export const getBrandProducts = (
  filters: { category?: string; cityId?: string; q?: string } = {},
) => {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.cityId) params.set('cityId', filters.cityId);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return api<{ products: BrandProduct[]; brandFeeRate: number }>(
    `/brand-products${query ? `?${query}` : ''}`,
  );
};
export const createBrandOrder = (payload: CreateBrandOrderPayload) =>
  api<{ order: BrandOrder; accessToken: string }>('/brand-orders', {
    method: 'POST',
    body: payload,
  });
export const getBrandDashboard = () => api<BrandDashboardResponse>('/brand/dashboard');
export const uploadBrandProduct = (payload: CreateBrandProductPayload) =>
  api<{ product: BrandProduct }>('/brand/products', { method: 'POST', body: payload });
export const brandOrderAction = (orderId: string, action: 'accept' | 'decline' | 'complete') =>
  api<{ order: BrandOrder }>(`/brand/orders/${encodeURIComponent(orderId)}/${action}`, {
    method: 'POST',
  });
export const getVenues = (filters: { cityId?: string; q?: string } = {}) => {
  const params = new URLSearchParams();
  if (filters.cityId) params.set('cityId', filters.cityId);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return api<{ venues: VenueListing[] }>(`/venues${query ? `?${query}` : ''}`);
};
export const getVenue = (venueId: string) =>
  api<{ venue: VenueListing }>(`/venues/${encodeURIComponent(venueId)}`);
export const createVenueBooking = (payload: CreateVenueBookingPayload) =>
  api<{ booking: VenueBooking; accessToken: string }>('/venue-bookings', {
    method: 'POST',
    body: payload,
  });
export const getVenueDashboard = () => api<VenueDashboardResponse>('/venue/dashboard');
export const uploadVenueDocument = (payload: VenueDocumentUploadPayload) =>
  api<{ documents: VenueDocument[] }>('/venue/documents', { method: 'POST', body: payload });
export const submitVenueDocuments = () =>
  api<{ profile: { verificationStatus: VenueVerificationStatus; submittedAt: string } }>(
    '/venue/documents/submit',
    { method: 'POST' },
  );
export const createVenueListing = (payload: CreateVenueListingPayload) =>
  api<{ venue: VenueListing }>('/venue/listings', { method: 'POST', body: payload });
export const venueBookingAction = (
  bookingId: string,
  action: 'accept' | 'decline' | 'complete',
) =>
  api<{ booking: VenueBooking }>(`/venue/bookings/${encodeURIComponent(bookingId)}/${action}`, {
    method: 'POST',
  });
export const adminApproveBrandProduct = (productId: string) =>
  api<{ product: BrandProduct }>(`/admin/brand-products/${encodeURIComponent(productId)}/approve`, {
    method: 'POST',
  });
export const adminRejectBrandProduct = (productId: string, note?: string) =>
  api<{ product: BrandProduct }>(`/admin/brand-products/${encodeURIComponent(productId)}/reject`, {
    method: 'POST',
    body: note ? { note } : {},
  });
export const adminMarkBrandFeePaid = (orderId: string) =>
  api<{ order: BrandOrder }>(`/admin/brand-orders/${encodeURIComponent(orderId)}/fee-paid`, {
    method: 'POST',
  });
export const adminVerifyVenue = (userId: number) =>
  api<{ profile: AdminVenueProfile }>(`/admin/venues/${userId}/verify`, { method: 'POST' });
export const adminRejectVenue = (userId: number, note?: string) =>
  api<{ profile: AdminVenueProfile }>(`/admin/venues/${userId}/reject`, {
    method: 'POST',
    body: note ? { note } : {},
  });
export const adminApproveVenueListing = (venueId: string) =>
  api<{ venue: VenueListing }>(`/admin/venue-listings/${encodeURIComponent(venueId)}/approve`, {
    method: 'POST',
  });
export const adminRejectVenueListing = (venueId: string, note?: string) =>
  api<{ venue: VenueListing }>(`/admin/venue-listings/${encodeURIComponent(venueId)}/reject`, {
    method: 'POST',
    body: note ? { note } : {},
  });
