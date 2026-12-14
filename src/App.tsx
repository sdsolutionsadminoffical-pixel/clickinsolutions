import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, X } from 'lucide-react';
import {
  auth,
  createCampaignRecord,
  createClientRecord,
  createFieldVisitRecord,
  createLeadRecord,
  createPhotoRecord,
  createStoreRecord,
  deleteFieldVisitRecord,
  deletePhotoRecord,
  deleteStoreRecord,
  fetchUserWorkspaceData,
  seedSampleWorkspace,
  signInWithGoogle,
  signOutUser,
  updateFieldVisitRecord,
  updateLeadStatusRecord,
} from './firebase';
import { OverviewLanding } from './components/OverviewLanding';
import { ClientDashboardView } from './components/ClientDashboardView';
import { LeadGenView } from './components/LeadGenView';
import { AnalyticsView } from './components/AnalyticsView';
import { ClickPhotoStoresView } from './components/ClickPhotoStoresView';
import { EmployeeVisitDashboardView } from './components/EmployeeVisitDashboardView';
import type {
  CampaignChannel,
  CampaignStatus,
  ClientAccount,
  ClientStatus,
  FieldVisit,
  LeadSourceChannel,
  LeadStatus,
  MarketingCampaign,
  MarketingLead,
  PhotoCategory,
  PortalSection,
  StoreLocation,
  StorePhoto,
  StoreStatus,
  VisitStatus,
} from './types';

const NAV_ITEMS: { id: PortalSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'dashboard', label: 'Dashboards' },
  { id: 'leads', label: 'Lead Tools' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'stores', label: 'Photo & Stores' },
  { id: 'visits', label: 'Employee Visits' },
];

export default function App() {
  const [section, setSection] = useState<PortalSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');

  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [leads, setLeads] = useState<MarketingLead[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [stores, setStores] = useState<StoreLocation[]>([]);
  const [photos, setPhotos] = useState<StorePhoto[]>([]);
  const [fieldVisits, setFieldVisits] = useState<FieldVisit[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const loadWorkspace = useCallback(async (uid: string) => {
    setLoadingWorkspace(true);
    try {
      const data = await fetchUserWorkspaceData(uid);
      setClients(data.clients);
      setLeads(data.leads);
      setCampaigns(data.campaigns);
      setStores(data.stores);
      setPhotos(data.photos);
      setFieldVisits(data.fieldVisits);
      setSelectedClientId((prev) => {
        if (prev && data.clients.some((c) => c.id === prev)) return prev;
        return data.clients[0]?.id || '';
      });
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadWorkspace(nextUser.uid);
      } else {
        setClients([]);
        setLeads([]);
        setCampaigns([]);
        setStores([]);
        setPhotos([]);
        setFieldVisits([]);
        setSelectedClientId('');
      }
    });
    return unsubscribe;
  }, [loadWorkspace]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete sign-in.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setSection('overview');
  };

  const handleCreateClient = async (input: {
    name: string;
    industry: string;
    contactEmail: string;
    monthlyBudget: number;
    status: ClientStatus;
    primaryChannel: string;
  }) => {
    if (!user) return;
    const created = await createClientRecord(user.uid, input);
    setClients((prev) => [created, ...prev]);
    setSelectedClientId(created.id);
  };

  const handleSeedWorkspace = async () => {
    if (!user) return;
    await seedSampleWorkspace(user.uid);
    await loadWorkspace(user.uid);
  };

  const handleCreateLead = async (input: {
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
  }) => {
    if (!user) return;
    const created = await createLeadRecord(user.uid, input);
    setLeads((prev) => [created, ...prev]);
  };

  const handleUpdateLeadStatus = async (leadId: string, status: LeadStatus) => {
    await updateLeadStatusRecord(leadId, status);
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, status } : l))
    );
  };

  const handleCreateCampaign = async (input: {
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
  }) => {
    if (!user) return;
    const created = await createCampaignRecord(user.uid, input);
    setCampaigns((prev) => [created, ...prev]);
  };

  const handleCreateStore = async (input: {
    clientId: string;
    placeId: string;
    name: string;
    formattedAddress: string;
    lat: number;
    lng: number;
    managerName: string;
    activeCampaign: string;
    status: StoreStatus;
  }) => {
    if (!user) return;
    const created = await createStoreRecord(user.uid, input);
    setStores((prev) => [created, ...prev]);
  };

  const handleDeleteStore = async (storeId: string) => {
    await deleteStoreRecord(storeId);
    setStores((prev) => prev.filter((s) => s.id !== storeId));
  };

  const handleCreatePhoto = async (input: {
    clientId: string;
    storeId: string;
    storeName: string;
    campaignName: string;
    caption: string;
    category: PhotoCategory;
    imageUrl: string;
    capturedVia: 'camera' | 'upload' | 'studio';
  }) => {
    if (!user) return;
    const created = await createPhotoRecord(user.uid, input);
    setPhotos((prev) => [created, ...prev]);
  };

  const handleDeletePhoto = async (photoId: string) => {
    await deletePhotoRecord(photoId);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleCreateVisit = async (input: {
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
  }) => {
    if (!user) return;
    const created = await createFieldVisitRecord(user.uid, input);
    setFieldVisits((prev) => [created, ...prev]);
  };

  const handleUpdateVisit = async (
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
  ) => {
    await updateFieldVisitRecord(visitId, input);
    setFieldVisits((prev) =>
      prev.map((v) =>
        v.id === visitId
          ? {
              ...v,
              ...input,
            }
          : v
      )
    );
  };

  const handleDeleteVisit = async (visitId: string) => {
    await deleteFieldVisitRecord(visitId);
    setFieldVisits((prev) => prev.filter((v) => v.id !== visitId));
  };

  const navigateTo = (next: PortalSection) => {
    setSection(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isSignedIn = authReady && Boolean(user);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Company Logo */}
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            aria-label="Click In Solutions Home"
            className="flex items-center shrink-0 focus:outline-none"
          >
            <img
              src="/assets/aistudio/Gemini_Generated_Image_2ogc7r2ogc7r2ogc_531d8255.png"
              alt="Click In Solutions"
              referrerPolicy="no-referrer"
              className="h-11 w-auto object-contain mix-blend-multiply"
            />
          </button>

          {/* Zone 2: Remaining Header Nav Link */}
          <nav
            aria-label="Primary portal navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {NAV_ITEMS.filter((item) => item.id === 'stores' || item.id === 'visits').map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-900 border-blue-800'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Client Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-slate-700 hover:text-slate-900"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-3 flex flex-col gap-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`text-left py-2 text-sm font-medium ${
                  section === item.id ? 'text-blue-800' : 'text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {authError && (
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError('')}
              className="underline font-medium"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main>
        {section === 'overview' && (
          <OverviewLanding
            onNavigate={navigateTo}
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
          />
        )}

        {section === 'dashboard' && (
          <ClientDashboardView
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            leads={leads}
            campaigns={campaigns}
            stores={stores}
            photos={photos}
            loading={loadingWorkspace}
            onCreateClient={handleCreateClient}
            onSeedSampleWorkspace={handleSeedWorkspace}
            onNavigate={navigateTo}
          />
        )}

        {section === 'leads' && (
          <LeadGenView
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={stores}
            leads={leads}
            onCreateLead={handleCreateLead}
            onUpdateLeadStatus={handleUpdateLeadStatus}
          />
        )}

        {section === 'analytics' && (
          <AnalyticsView
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            campaigns={campaigns}
            onCreateCampaign={handleCreateCampaign}
          />
        )}

        {section === 'stores' && (
          <ClickPhotoStoresView
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={stores}
            photos={photos}
            onCreateStore={handleCreateStore}
            onDeleteStore={handleDeleteStore}
            onCreatePhoto={handleCreatePhoto}
            onDeletePhoto={handleDeletePhoto}
          />
        )}

        {section === 'visits' && (
          <EmployeeVisitDashboardView
            isSignedIn={isSignedIn}
            onSignIn={() => void handleSignIn()}
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={stores}
            photos={photos}
            fieldVisits={fieldVisits}
            onCreateVisit={handleCreateVisit}
            onUpdateVisit={handleUpdateVisit}
            onDeleteVisit={handleDeleteVisit}
          />
        )}
      </main>
    </div>
  );
}
