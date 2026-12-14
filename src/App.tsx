import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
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

const STORAGE_KEY = 'clickin_public_workspace_v1';

interface PublicWorkspace {
  clients: ClientAccount[];
  leads: MarketingLead[];
  campaigns: MarketingCampaign[];
  stores: StoreLocation[];
  photos: StorePhoto[];
  fieldVisits: FieldVisit[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultWorkspace(): PublicWorkspace {
  const clientId = 'cli_clickin_india';
  return {
    clients: [
      {
        id: clientId,
        ownerId: 'public',
        name: 'Click In Solutions India',
        industry: 'Flipkart CLT & Amazon Device Partner',
        contactEmail: 'partners@clickinsolutions.in',
        monthlyBudget: 450000,
        status: 'active',
        primaryChannel: 'Local SEO',
      },
    ],
    stores: [
      {
        id: 'store_blr_koramangala',
        ownerId: 'public',
        clientId,
        placeId: 'ChIJ_clickin_blr_1',
        name: 'Click In Solutions — Koramangala Hub',
        formattedAddress: '80 Feet Rd, 4th Block, Koramangala, Bengaluru, Karnataka 560034',
        lat: 12.9352,
        lng: 77.6245,
        managerName: 'Aarav Mehta',
        activeCampaign: 'Flipkart CLT & Refurbished Devices',
        status: 'active',
      },
      {
        id: 'store_bom_bandra',
        ownerId: 'public',
        clientId,
        placeId: 'ChIJ_clickin_bom_2',
        name: 'Click In Solutions — Bandra Device Centre',
        formattedAddress: 'Linking Rd, Bandra West, Mumbai, Maharashtra 400050',
        lat: 19.0607,
        lng: 72.8362,
        managerName: 'Sneha Joshi',
        activeCampaign: 'Amazon Partner & Global iPhones',
        status: 'active',
      },
    ],
    photos: [
      {
        id: 'photo_seed_1',
        ownerId: 'public',
        clientId,
        storeId: 'store_blr_koramangala',
        storeName: 'Click In Solutions — Koramangala Hub',
        campaignName: 'Flipkart CLT & Refurbished Devices',
        caption: 'Refurbished laptop and Global iPhone dealer showcase counter.',
        category: 'Dealer for Laptop',
        imageUrl: '/src/assets/images/store_flagship_roastery_1797229804508.jpg',
        capturedVia: 'studio',
      },
    ],
    leads: [
      {
        id: 'lead_seed_1',
        ownerId: 'public',
        clientId,
        fullName: 'Rohan Kulkarni',
        email: 'rohan.kulkarni@deccanmobiles.in',
        phone: '+91 98450 21840',
        storeId: 'store_blr_koramangala',
        sourceChannel: 'Store QR',
        campaignName: 'Flipkart CLT Partner Supply',
        status: 'qualified',
        estimatedValue: 185000,
        notes: 'Bulk requirement for refurbished laptops and Global iPhones in Bengaluru.',
      },
    ],
    campaigns: [
      {
        id: 'camp_seed_1',
        ownerId: 'public',
        clientId,
        name: 'Pan-India Refurbished Mobile & Laptop Dealers',
        channel: 'Local SEO',
        status: 'active',
        impressions: 148000,
        clicks: 9120,
        leadsCount: 640,
        conversions: 215,
        spend: 95000,
        revenue: 460000,
        period: '30D',
      },
    ],
    fieldVisits: [],
  };
}

function loadInitialWorkspace(): PublicWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PublicWorkspace>;
      if (Array.isArray(parsed.clients) && parsed.clients.length > 0) {
        return {
          clients: parsed.clients,
          leads: Array.isArray(parsed.leads) ? parsed.leads : [],
          campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
          stores: Array.isArray(parsed.stores) ? parsed.stores : [],
          photos: Array.isArray(parsed.photos) ? parsed.photos : [],
          fieldVisits: Array.isArray(parsed.fieldVisits) ? parsed.fieldVisits : [],
        };
      }
    }
  } catch {
    // Fall back to default public workspace
  }
  return createDefaultWorkspace();
}

export default function App() {
  const [section, setSection] = useState<PortalSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [workspace, setWorkspace] = useState<PublicWorkspace>(() => loadInitialWorkspace());
  const [selectedClientId, setSelectedClientId] = useState<string>(
    () => workspace.clients[0]?.id || ''
  );

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspace]);

  const handleCreateClient = async (input: {
    name: string;
    industry: string;
    contactEmail: string;
    monthlyBudget: number;
    status: ClientStatus;
    primaryChannel: string;
  }) => {
    const created: ClientAccount = {
      id: makeId('cli'),
      ownerId: 'public',
      name: input.name.trim(),
      industry: input.industry.trim() || 'Retail',
      contactEmail: input.contactEmail.trim(),
      monthlyBudget: Math.max(0, Number(input.monthlyBudget) || 0),
      status: input.status,
      primaryChannel: input.primaryChannel.trim() || 'Local SEO',
    };
    setWorkspace((prev) => ({
      ...prev,
      clients: [created, ...prev.clients],
    }));
    setSelectedClientId(created.id);
  };

  const handleSeedWorkspace = async () => {
    const fresh = createDefaultWorkspace();
    setWorkspace(fresh);
    setSelectedClientId(fresh.clients[0]?.id || '');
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
    const created: MarketingLead = {
      id: makeId('lead'),
      ownerId: 'public',
      ...input,
    };
    setWorkspace((prev) => ({
      ...prev,
      leads: [created, ...prev.leads],
    }));
  };

  const handleUpdateLeadStatus = async (leadId: string, status: LeadStatus) => {
    setWorkspace((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.id === leadId ? { ...l, status } : l)),
    }));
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
    const created: MarketingCampaign = {
      id: makeId('camp'),
      ownerId: 'public',
      ...input,
    };
    setWorkspace((prev) => ({
      ...prev,
      campaigns: [created, ...prev.campaigns],
    }));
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
    const created: StoreLocation = {
      id: makeId('store'),
      ownerId: 'public',
      ...input,
    };
    setWorkspace((prev) => ({
      ...prev,
      stores: [created, ...prev.stores],
    }));
  };

  const handleDeleteStore = async (storeId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      stores: prev.stores.filter((s) => s.id !== storeId),
    }));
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
    const created: StorePhoto = {
      id: makeId('photo'),
      ownerId: 'public',
      ...input,
    };
    setWorkspace((prev) => ({
      ...prev,
      photos: [created, ...prev.photos],
    }));
  };

  const handleDeletePhoto = async (photoId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== photoId),
    }));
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
    const created: FieldVisit = {
      id: makeId('visit'),
      ownerId: 'public',
      ...input,
    };
    setWorkspace((prev) => ({
      ...prev,
      fieldVisits: [created, ...prev.fieldVisits],
    }));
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
    setWorkspace((prev) => ({
      ...prev,
      fieldVisits: prev.fieldVisits.map((v) =>
        v.id === visitId ? { ...v, ...input } : v
      ),
    }));
  };

  const handleDeleteVisit = async (visitId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      fieldVisits: prev.fieldVisits.filter((v) => v.id !== visitId),
    }));
  };

  const navigateTo = (next: PortalSection) => {
    setSection(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

      {/* Top Navigation Bar */}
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

          {/* Zone 2: Header Nav Links */}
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

          {/* Zone 3: Mobile Navigation Toggle */}
          <div className="flex items-center gap-3 shrink-0 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="p-2 text-slate-700 hover:text-slate-900"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-3 flex flex-col gap-2">
            {NAV_ITEMS.filter((item) => item.id === 'stores' || item.id === 'visits').map((item) => (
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

      <main>
        {section === 'overview' && (
          <OverviewLanding onNavigate={navigateTo} />
        )}

        {section === 'dashboard' && (
          <ClientDashboardView
            clients={workspace.clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            leads={workspace.leads}
            campaigns={workspace.campaigns}
            stores={workspace.stores}
            photos={workspace.photos}
            loading={false}
            onCreateClient={handleCreateClient}
            onSeedSampleWorkspace={handleSeedWorkspace}
            onNavigate={navigateTo}
          />
        )}

        {section === 'leads' && (
          <LeadGenView
            clients={workspace.clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={workspace.stores}
            leads={workspace.leads}
            onCreateLead={handleCreateLead}
            onUpdateLeadStatus={handleUpdateLeadStatus}
          />
        )}

        {section === 'analytics' && (
          <AnalyticsView
            clients={workspace.clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            campaigns={workspace.campaigns}
            onCreateCampaign={handleCreateCampaign}
          />
        )}

        {section === 'stores' && (
          <ClickPhotoStoresView
            clients={workspace.clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={workspace.stores}
            photos={workspace.photos}
            onCreateStore={handleCreateStore}
            onDeleteStore={handleDeleteStore}
            onCreatePhoto={handleCreatePhoto}
            onDeletePhoto={handleDeletePhoto}
          />
        )}

        {section === 'visits' && (
          <EmployeeVisitDashboardView
            clients={workspace.clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            stores={workspace.stores}
            photos={workspace.photos}
            fieldVisits={workspace.fieldVisits}
            onCreateVisit={handleCreateVisit}
            onUpdateVisit={handleUpdateVisit}
            onDeleteVisit={handleDeleteVisit}
          />
        )}
      </main>
    </div>
  );
}
