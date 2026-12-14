import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  BLUEPRINT_LIMITS,
  type CampaignChannel,
  type CampaignStatus,
  type ClientAccount,
  type ClientStatus,
  type FieldVisit,
  type LeadSourceChannel,
  type LeadStatus,
  type MarketingCampaign,
  type MarketingLead,
  type PhotoCategory,
  type StoreLocation,
  type StorePhoto,
  type StoreStatus,
  type VisitStatus,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export async function fetchUserWorkspaceData(uid: string): Promise<{
  clients: ClientAccount[];
  leads: MarketingLead[];
  campaigns: MarketingCampaign[];
  stores: StoreLocation[];
  photos: StorePhoto[];
  fieldVisits: FieldVisit[];
}> {
  const loadCollection = async <T>(colName: string): Promise<T[]> => {
    try {
      const q = query(
        collection(db, colName),
        where('ownerId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [clients, leads, campaigns, stores, photos, fieldVisits] = await Promise.all([
    loadCollection<ClientAccount>('clients'),
    loadCollection<MarketingLead>('leads'),
    loadCollection<MarketingCampaign>('campaigns'),
    loadCollection<StoreLocation>('stores'),
    loadCollection<StorePhoto>('photos'),
    loadCollection<FieldVisit>('fieldVisits'),
  ]);

  return { clients, leads, campaigns, stores, photos, fieldVisits };
}

export async function createClientRecord(
  uid: string,
  input: {
    name: string;
    industry: string;
    contactEmail: string;
    monthlyBudget: number;
    status: ClientStatus;
    primaryChannel: string;
  }
): Promise<ClientAccount> {
  const id = makeDocId('cli');
  const name = clampText(input.name, BLUEPRINT_LIMITS.NAME_MAX);
  const industry = clampText(input.industry, BLUEPRINT_LIMITS.INDUSTRY_MAX);
  const contactEmail = clampText(input.contactEmail, BLUEPRINT_LIMITS.EMAIL_MAX);
  const primaryChannel = clampText(input.primaryChannel, 40);

  if (name.length < 2) throw new Error('Client name must be at least 2 characters.');
  if (!BLUEPRINT_LIMITS.EMAIL_REGEX.test(contactEmail)) {
    throw new Error('Please enter a valid contact email.');
  }

  const payload = {
    ownerId: uid,
    name,
    industry: industry.length >= 2 ? industry : 'Retail',
    contactEmail,
    monthlyBudget: Math.max(0, Number(input.monthlyBudget) || 0),
    status: input.status,
    primaryChannel: primaryChannel.length >= 2 ? primaryChannel : 'Local SEO',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'clients', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clients/${id}`);
  }
}

export async function createLeadRecord(
  uid: string,
  input: {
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
  }
): Promise<MarketingLead> {
  const id = makeDocId('lead');
  const fullName = clampText(input.fullName, BLUEPRINT_LIMITS.NAME_MAX);
  const email = clampText(input.email, BLUEPRINT_LIMITS.EMAIL_MAX);

  if (fullName.length < 2) throw new Error('Lead full name must be at least 2 characters.');
  if (!BLUEPRINT_LIMITS.EMAIL_REGEX.test(email)) {
    throw new Error('Please enter a valid lead email.');
  }

  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    fullName,
    email,
    phone: clampText(input.phone, BLUEPRINT_LIMITS.PHONE_MAX),
    storeId: clampText(input.storeId, 128),
    sourceChannel: input.sourceChannel,
    campaignName:
      clampText(input.campaignName, BLUEPRINT_LIMITS.CAMPAIGN_MAX) || 'General Inbound',
    status: input.status,
    estimatedValue: Math.max(0, Number(input.estimatedValue) || 0),
    notes: clampText(input.notes, BLUEPRINT_LIMITS.NOTES_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'leads', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leads/${id}`);
  }
}

export async function updateLeadStatusRecord(
  leadId: string,
  status: LeadStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leads/${leadId}`);
  }
}

export async function createCampaignRecord(
  uid: string,
  input: {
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
  }
): Promise<MarketingCampaign> {
  const id = makeDocId('camp');
  const name = clampText(input.name, BLUEPRINT_LIMITS.CAMPAIGN_MAX);
  if (name.length < 2) throw new Error('Campaign name must be at least 2 characters.');

  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    name,
    channel: input.channel,
    status: input.status,
    impressions: Math.max(0, Number(input.impressions) || 0),
    clicks: Math.max(0, Number(input.clicks) || 0),
    leadsCount: Math.max(0, Number(input.leadsCount) || 0),
    conversions: Math.max(0, Number(input.conversions) || 0),
    spend: Math.max(0, Number(input.spend) || 0),
    revenue: Math.max(0, Number(input.revenue) || 0),
    period: clampText(input.period, BLUEPRINT_LIMITS.PERIOD_MAX) || '30D',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'campaigns', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `campaigns/${id}`);
  }
}

export async function createStoreRecord(
  uid: string,
  input: {
    clientId: string;
    placeId: string;
    name: string;
    formattedAddress: string;
    lat: number;
    lng: number;
    managerName: string;
    activeCampaign: string;
    status: StoreStatus;
  }
): Promise<StoreLocation> {
  const id = makeDocId('store');
  const name = clampText(input.name, BLUEPRINT_LIMITS.STORE_NAME_MAX);
  const formattedAddress = clampText(input.formattedAddress, BLUEPRINT_LIMITS.ADDRESS_MAX);

  if (name.length < 2) throw new Error('Store name must be at least 2 characters.');
  if (formattedAddress.length < 4) throw new Error('Store address is required.');

  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    placeId: clampText(input.placeId, 200),
    name,
    formattedAddress,
    lat: Number(input.lat),
    lng: Number(input.lng),
    managerName: clampText(input.managerName, BLUEPRINT_LIMITS.NAME_MAX),
    activeCampaign: clampText(input.activeCampaign, BLUEPRINT_LIMITS.CAMPAIGN_MAX),
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'stores', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${id}`);
  }
}

export async function deleteStoreRecord(storeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stores', storeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}`);
  }
}

export async function createPhotoRecord(
  uid: string,
  input: {
    clientId: string;
    storeId: string;
    storeName: string;
    campaignName: string;
    caption: string;
    category: PhotoCategory;
    imageUrl: string;
    capturedVia: 'camera' | 'upload' | 'studio';
  }
): Promise<StorePhoto> {
  const id = makeDocId('photo');
  const caption = clampText(input.caption, BLUEPRINT_LIMITS.CAPTION_MAX);
  const campaignName = clampText(input.campaignName, BLUEPRINT_LIMITS.CAMPAIGN_MAX);

  if (caption.length < 2) throw new Error('Photo caption must be at least 2 characters.');

  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    storeId: clampText(input.storeId, 128),
    storeName: clampText(input.storeName, BLUEPRINT_LIMITS.STORE_NAME_MAX),
    campaignName: campaignName.length >= 2 ? campaignName : 'Storefront Activation',
    caption,
    category: input.category,
    imageUrl: clampText(input.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
    capturedVia: input.capturedVia,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'photos', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `photos/${id}`);
  }
}

export async function deletePhotoRecord(photoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `photos/${photoId}`);
  }
}

export async function createFieldVisitRecord(
  uid: string,
  input: {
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
  }
): Promise<FieldVisit> {
  const id = makeDocId('visit');
  const employeeName = clampText(input.employeeName, BLUEPRINT_LIMITS.NAME_MAX);
  const storeName = clampText(input.storeName, BLUEPRINT_LIMITS.STORE_NAME_MAX);
  const contactNumber = clampText(input.contactNumber, BLUEPRINT_LIMITS.PHONE_MAX);
  const visitDate = clampText(input.visitDate, 30);
  const marketingPurpose = clampText(input.marketingPurpose, 120);

  if (employeeName.length < 2) throw new Error('Employee name must be at least 2 characters.');
  if (storeName.length < 2) throw new Error('Store name must be at least 2 characters.');
  if (contactNumber.length < 5) throw new Error('Contact number must be at least 5 characters.');
  if (visitDate.length < 4) throw new Error('Marketing visit date & time is required.');
  if (marketingPurpose.length < 2) throw new Error('Marketing purpose is required.');

  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    employeeName,
    employeePhone: clampText(input.employeePhone, BLUEPRINT_LIMITS.PHONE_MAX),
    storeId: clampText(input.storeId, 128),
    storeName,
    storeAddress: clampText(input.storeAddress, BLUEPRINT_LIMITS.ADDRESS_MAX),
    contactNumber,
    visitDate,
    marketingPurpose,
    photoDetails: clampText(input.photoDetails, 250),
    photoUrl: clampText(input.photoUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
    visitStatus: input.visitStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'fieldVisits', id), payload);
    return { ...payload, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `fieldVisits/${id}`);
  }
}

export async function updateFieldVisitRecord(
  visitId: string,
  input: {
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
  }
): Promise<void> {
  const employeeName = clampText(input.employeeName, BLUEPRINT_LIMITS.NAME_MAX);
  const storeName = clampText(input.storeName, BLUEPRINT_LIMITS.STORE_NAME_MAX);
  const contactNumber = clampText(input.contactNumber, BLUEPRINT_LIMITS.PHONE_MAX);
  const visitDate = clampText(input.visitDate, 30);
  const marketingPurpose = clampText(input.marketingPurpose, 120);

  if (employeeName.length < 2) throw new Error('Employee name must be at least 2 characters.');
  if (storeName.length < 2) throw new Error('Store name must be at least 2 characters.');
  if (contactNumber.length < 5) throw new Error('Contact number must be at least 5 characters.');
  if (visitDate.length < 4) throw new Error('Marketing visit date & time is required.');

  try {
    await updateDoc(doc(db, 'fieldVisits', visitId), {
      employeeName,
      employeePhone: clampText(input.employeePhone, BLUEPRINT_LIMITS.PHONE_MAX),
      storeId: clampText(input.storeId, 128),
      storeName,
      storeAddress: clampText(input.storeAddress, BLUEPRINT_LIMITS.ADDRESS_MAX),
      contactNumber,
      visitDate,
      marketingPurpose: marketingPurpose.length >= 2 ? marketingPurpose : 'Marketing Visit',
      photoDetails: clampText(input.photoDetails, 250),
      photoUrl: clampText(input.photoUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
      visitStatus: input.visitStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `fieldVisits/${visitId}`);
  }
}

export async function deleteFieldVisitRecord(visitId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'fieldVisits', visitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `fieldVisits/${visitId}`);
  }
}

export async function seedSampleWorkspace(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const c1 = makeDocId('cli');
  const c2 = makeDocId('cli');
  const c3 = makeDocId('cli');

  batch.set(doc(db, 'clients', c1), {
    ownerId: uid,
    name: 'Malabar Roast Co.',
    industry: 'Specialty Coffee Retail',
    contactEmail: 'growth@malabarroast.in',
    monthlyBudget: 350000,
    status: 'active',
    primaryChannel: 'Local SEO',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'clients', c2), {
    ownerId: uid,
    name: 'Vayu Athletic India',
    industry: 'Performance Footwear',
    contactEmail: 'retail@vayuathletic.in',
    monthlyBudget: 620000,
    status: 'active',
    primaryChannel: 'Paid Search',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'clients', c3), {
    ownerId: uid,
    name: 'Vana Botanics',
    industry: 'Ayurvedic Skincare Boutiques',
    contactEmail: 'brand@vanabotanics.in',
    monthlyBudget: 280000,
    status: 'onboarding',
    primaryChannel: 'Social Ads',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'campaigns', makeDocId('camp')), {
    ownerId: uid,
    clientId: c1,
    name: 'Morning Filter Coffee Storefront QR',
    channel: 'Store QR',
    status: 'active',
    impressions: 142000,
    clicks: 8420,
    leadsCount: 615,
    conversions: 248,
    spend: 85000,
    revenue: 395000,
    period: '30D',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'campaigns', makeDocId('camp')), {
    ownerId: uid,
    clientId: c1,
    name: 'Chikmagalur Single Estate Tasting Club',
    channel: 'Local SEO',
    status: 'active',
    impressions: 98500,
    clicks: 6110,
    leadsCount: 410,
    conversions: 162,
    spend: 64000,
    revenue: 298000,
    period: '30D',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'campaigns', makeDocId('camp')), {
    ownerId: uid,
    clientId: c2,
    name: 'Mumbai Marathon Gait Fitting Bookings',
    channel: 'Paid Search',
    status: 'active',
    impressions: 215000,
    clicks: 11840,
    leadsCount: 740,
    conversions: 295,
    spend: 185000,
    revenue: 865000,
    period: '30D',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'campaigns', makeDocId('camp')), {
    ownerId: uid,
    clientId: c3,
    name: 'Ayurvedic Refill VIP Waitlist',
    channel: 'Social Ads',
    status: 'active',
    impressions: 124000,
    clicks: 5290,
    leadsCount: 388,
    conversions: 134,
    spend: 72000,
    revenue: 312000,
    period: '30D',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'leads', makeDocId('lead')), {
    ownerId: uid,
    clientId: c1,
    fullName: 'Riya Deshmukh',
    email: 'riya.deshmukh@example.in',
    phone: '+91 98204 51230',
    storeId: '',
    sourceChannel: 'Store QR',
    campaignName: 'Morning Filter Coffee Storefront QR',
    status: 'booked',
    estimatedValue: 24500,
    notes: 'Interested in office artisanal coffee subscription for 40 staff in Bengaluru.',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'leads', makeDocId('lead')), {
    ownerId: uid,
    clientId: c2,
    fullName: 'Kabir Malhotra',
    email: 'kabir.malhotra@example.in',
    phone: '+91 98112 73910',
    storeId: '',
    sourceChannel: 'Paid Search',
    campaignName: 'Mumbai Marathon Gait Fitting Bookings',
    status: 'qualified',
    estimatedValue: 18900,
    notes: 'Booked gait assessment and carbon-plate running shoe trial.',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'photos', makeDocId('photo')), {
    ownerId: uid,
    clientId: c1,
    storeId: '',
    storeName: 'Indiranagar Flagship Roastery',
    campaignName: 'Morning Filter Coffee Storefront QR',
    caption: 'Countertop QR standee and Chikmagalur single-estate feature signage.',
    category: 'POS Display',
    imageUrl: '/src/assets/images/store_flagship_roastery_1797229804508.jpg',
    capturedVia: 'studio',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'photos', makeDocId('photo')), {
    ownerId: uid,
    clientId: c2,
    storeId: '',
    storeName: 'Bandra West Running Showroom',
    campaignName: 'Mumbai Marathon Gait Fitting Bookings',
    caption: 'Brushed steel footwear pedestals and window performance vinyl.',
    category: 'Storefront',
    imageUrl: '/src/assets/images/store_athletic_showroom_1797229804988.jpg',
    capturedVia: 'studio',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'photos', makeDocId('photo')), {
    ownerId: uid,
    clientId: c3,
    storeId: '',
    storeName: 'Khan Market Botanical Studio',
    campaignName: 'Ayurvedic Refill VIP Waitlist',
    caption: 'Travertine island merchandising and lookbook placement.',
    category: 'Merchandising',
    imageUrl: '/src/assets/images/store_botanical_boutique_1797229806939.jpg',
    capturedVia: 'studio',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'fieldVisits', makeDocId('visit')), {
    ownerId: uid,
    clientId: c1,
    employeeName: 'Aarav Mehta',
    employeePhone: '+91 98450 21840',
    storeId: '',
    storeName: 'Indiranagar Flagship Roastery',
    storeAddress: '100 Feet Rd, Indiranagar, Bengaluru, Karnataka',
    contactNumber: '+91 80 4123 7890',
    visitDate: '2026-12-16T10:30',
    marketingPurpose: 'Countertop QR standee refresh & winter tasting signage',
    photoDetails: 'Updated espresso bar display photo with Q4 QR standee angle.',
    photoUrl: '/src/assets/images/store_flagship_roastery_1797229804508.jpg',
    visitStatus: 'scheduled',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'fieldVisits', makeDocId('visit')), {
    ownerId: uid,
    clientId: c2,
    employeeName: 'Sneha Joshi',
    employeePhone: '+91 98201 66412',
    storeId: '',
    storeName: 'Bandra West Running Showroom',
    storeAddress: 'Linking Rd, Bandra West, Mumbai, Maharashtra',
    contactNumber: '+91 22 2640 8821',
    visitDate: '2026-12-18T14:00',
    marketingPurpose: 'Window vinyl audit & gait-fitting promo stand setup',
    photoDetails: 'Front window vinyl glare check and pedestal lighting photo.',
    photoUrl: '/src/assets/images/store_athletic_showroom_1797229804988.jpg',
    visitStatus: 'in_progress',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'fieldVisits', makeDocId('visit')), {
    ownerId: uid,
    clientId: c3,
    employeeName: 'Rohan Verma',
    employeePhone: '+91 98115 33904',
    storeId: '',
    storeName: 'Khan Market Botanical Studio',
    storeAddress: 'Middle Lane, Khan Market, New Delhi',
    contactNumber: '+91 11 4175 2910',
    visitDate: '2026-12-20T11:00',
    marketingPurpose: 'Travertine table lookbook placement & refill QR cards',
    photoDetails: 'Needs updated daylight photo of refill apothecary bottles.',
    photoUrl: '/src/assets/images/store_botanical_boutique_1797229806939.jpg',
    visitStatus: 'rescheduled',
    createdAt: ts,
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace/seed');
  }
}
