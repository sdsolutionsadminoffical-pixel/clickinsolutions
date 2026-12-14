export type PortalSection = 'overview' | 'dashboard' | 'leads' | 'analytics' | 'stores' | 'visits';

export type ClientStatus = 'active' | 'onboarding' | 'paused';
export type LeadStatus = 'new' | 'qualified' | 'booked' | 'converted';
export type LeadSourceChannel =
  | 'Paid Search'
  | 'Local SEO'
  | 'Social Ads'
  | 'Store QR'
  | 'Referral'
  | 'Direct';

export type CampaignChannel =
  | 'Paid Search'
  | 'Local SEO'
  | 'Social Ads'
  | 'Store QR'
  | 'Email';

export type CampaignStatus = 'active' | 'paused' | 'completed';
export type StoreStatus = 'active' | 'opening' | 'paused';
export type VisitStatus = 'scheduled' | 'in_progress' | 'completed' | 'rescheduled';
export type PhotoCategory =
  | 'Storefront'
  | 'POS Display'
  | 'Signage'
  | 'Event'
  | 'Merchandising'
  | 'Dealer for Laptop'
  | 'Refurbished Mobile'
  | 'Second Hand Mobile'
  | 'Repair Store';

export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  EMAIL_REGEX: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  NAME_MIN: 2,
  NAME_MAX: 80,
  INDUSTRY_MIN: 2,
  INDUSTRY_MAX: 60,
  EMAIL_MIN: 5,
  EMAIL_MAX: 120,
  PHONE_MAX: 30,
  NOTES_MAX: 400,
  CAMPAIGN_MAX: 80,
  STORE_NAME_MAX: 100,
  ADDRESS_MAX: 200,
  CAPTION_MAX: 200,
  IMAGE_URL_MAX: 300,
  PERIOD_MAX: 30,
} as const;

export interface ClientAccount {
  id: string;
  ownerId: string;
  name: string;
  industry: string;
  contactEmail: string;
  monthlyBudget: number;
  status: ClientStatus;
  primaryChannel: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketingLead {
  id: string;
  ownerId: string;
  clientId: string;
  fullName: string;
  email: string;
  phone: string;
  storeId: string;
  sourceChannel: LeadSourceChannel;
  campaignName: string;
  status: LeadStatus;
  estimatedValue: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketingCampaign {
  id: string;
  ownerId: string;
  clientId: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  impressions: number;
  clicks: number;
  leadsCount: number;
  conversions: number;
  spend: number;
  revenue: number;
  period: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreLocation {
  id: string;
  ownerId: string;
  clientId: string;
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  managerName: string;
  activeCampaign: string;
  status: StoreStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StorePhoto {
  id: string;
  ownerId: string;
  clientId: string;
  storeId: string;
  storeName: string;
  campaignName: string;
  caption: string;
  category: PhotoCategory;
  imageUrl: string;
  capturedVia: 'camera' | 'upload' | 'studio';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FieldVisit {
  id: string;
  ownerId: string;
  clientId: string;
  employeeName: string;
  employeePhone: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  contactNumber: string;
  visitDate: string;
  marketingPurpose: string;
  photoDetails: string;
  photoUrl: string;
  visitStatus: VisitStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}
