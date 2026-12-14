import { useState, type FormEvent } from 'react';
import {
  Plus,
  Building2,
  ArrowUpRight,
  Camera,
  MapPin,
  BarChart3,
  Users,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import type {
  ClientAccount,
  ClientStatus,
  MarketingCampaign,
  MarketingLead,
  PortalSection,
  StoreLocation,
  StorePhoto,
} from '../types';

interface ClientDashboardViewProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  clients: ClientAccount[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  leads: MarketingLead[];
  campaigns: MarketingCampaign[];
  stores: StoreLocation[];
  photos: StorePhoto[];
  loading: boolean;
  onCreateClient: (input: {
    name: string;
    industry: string;
    contactEmail: string;
    monthlyBudget: number;
    status: ClientStatus;
    primaryChannel: string;
  }) => Promise<void>;
  onSeedSampleWorkspace: () => Promise<void>;
  onNavigate: (section: PortalSection) => void;
}

function StatusLabel({ status }: { status: ClientStatus | string }) {
  if (status === 'active') {
    return <span className="text-xs font-medium text-emerald-700">Active</span>;
  }
  if (status === 'onboarding') {
    return <span className="text-xs font-medium text-amber-700">Onboarding</span>;
  }
  if (status === 'completed') {
    return <span className="text-xs font-medium text-blue-800">Completed</span>;
  }
  return <span className="text-xs font-medium text-slate-600">Paused</span>;
}

export function ClientDashboardView({
  isSignedIn,
  onSignIn,
  clients,
  selectedClientId,
  onSelectClient,
  leads,
  campaigns,
  stores,
  photos,
  loading,
  onCreateClient,
  onSeedSampleWorkspace,
  onNavigate,
}: ClientDashboardViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState('250000');
  const [primaryChannel, setPrimaryChannel] = useState('Local SEO');
  const [status, setStatus] = useState<ClientStatus>('active');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');

  if (!isSignedIn) {
    return (
      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
          <Building2 className="w-8 h-8 text-blue-800 mx-auto" aria-hidden="true" />
          <h1 className="text-2xl font-semibold text-slate-900">
            Sign in to access your Client Dashboards
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Authenticate with your Google account to manage client retainers, view real-time
            lead pipelines, log storefront Click Photos, and map client retail locations.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

  const activeClient =
    clients.find((c) => c.id === selectedClientId) || clients[0] || null;

  const clientLeads = activeClient
    ? leads.filter((l) => l.clientId === activeClient.id)
    : [];
  const clientCampaigns = activeClient
    ? campaigns.filter((c) => c.clientId === activeClient.id)
    : [];
  const clientStores = activeClient
    ? stores.filter((s) => s.clientId === activeClient.id)
    : [];
  const clientPhotos = activeClient
    ? photos.filter((p) => p.clientId === activeClient.id)
    : [];

  const totalPipeline = clientLeads.reduce((acc, l) => acc + (l.estimatedValue || 0), 0);
  const totalSpend = clientCampaigns.reduce((acc, c) => acc + (c.spend || 0), 0);
  const totalRevenue = clientCampaigns.reduce((acc, c) => acc + (c.revenue || 0), 0);
  const blendedRoas = totalSpend > 0 ? totalRevenue / totalSpend : 0;

  const handleSubmitClient = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onCreateClient({
        name,
        industry,
        contactEmail,
        monthlyBudget: Number(monthlyBudget) || 0,
        status,
        primaryChannel,
      });
      setName('');
      setIndustry('');
      setContactEmail('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save client.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleWorkspace();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-8">
      {/* Header & Client Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Workspace / Client Dashboards
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {activeClient ? activeClient.name : 'Client Account Overview'}
          </h1>
          {activeClient && (
            <p className="mt-1 text-xs text-slate-500">
              {activeClient.industry} · {activeClient.contactEmail} · Primary Channel:{' '}
              {activeClient.primaryChannel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {clients.length > 0 && (
            <select
              aria-label="Select active client"
              value={activeClient?.id || ''}
              onChange={(e) => onSelectClient(e.target.value)}
              className="px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Client
          </button>
        </div>
      </div>

      {/* Add Client Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleSubmitClient}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Add Marketing Client</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          {error && (
            <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Client Brand Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Surya Optics India"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Retail Sector
              </label>
              <input
                type="text"
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="Eyewear Boutiques"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Contact Email
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="marketing@suryaoptics.in"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly Budget (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Channel
              </label>
              <select
                value={primaryChannel}
                onChange={(e) => setPrimaryChannel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Local SEO">Local SEO</option>
                <option value="Paid Search">Paid Search</option>
                <option value="Social Ads">Social Ads</option>
                <option value="Store QR">Store QR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ClientStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="paused">Paused</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Create Client'}
            </button>
          </div>
        </form>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : clients.length === 0 ? (
        /* Empty State */
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            No client accounts in your workspace yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Create your first retail marketing client above, or load sample client accounts,
            campaigns, leads, and studio photos to explore the portal right away.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {seeding ? 'Loading Sample Workspace...' : 'Load Sample Client Workspace'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Add Client Manually
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Monthly Retainer Budget</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹{(activeClient?.monthlyBudget || 0).toLocaleString('en-IN')}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <StatusLabel status={activeClient?.status || 'active'} />
                <span>{activeClient?.primaryChannel}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Active Lead Pipeline</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹{totalPipeline.toLocaleString('en-IN')}
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                {clientLeads.length} captured leads ·{' '}
                {clientLeads.filter((l) => l.status === 'booked' || l.status === 'converted').length}{' '}
                booked/converted
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Blended Campaign ROAS</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {blendedRoas.toFixed(2)}x
              </p>
              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                ₹{totalRevenue.toLocaleString('en-IN')} rev on ₹{totalSpend.toLocaleString('en-IN')} spend
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Mapped Stores & Click Photos</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {clientStores.length} / {clientPhotos.length}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Verified locations · Field photos logged
              </p>
            </div>
          </div>

          {/* All Clients Roster & Active Campaigns Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Client Portfolio</h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {clients.length} accounts
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {clients.map((client) => {
                  const isSelected = client.id === activeClient?.id;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => onSelectClient(client.id)}
                      className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-4 transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {client.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {client.industry} · {client.primaryChannel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          ₹{client.monthlyBudget.toLocaleString('en-IN')}/mo
                        </p>
                        <StatusLabel status={client.status} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Active Campaigns · {activeClient?.name}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline"
                >
                  Full Analytics
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              {clientCampaigns.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    No campaigns logged for {activeClient?.name} yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900"
                  >
                    Log First Campaign
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-2.5 px-4 font-medium">Campaign</th>
                        <th className="py-2.5 px-4 font-medium">Channel</th>
                        <th className="py-2.5 px-4 font-medium text-right">Leads</th>
                        <th className="py-2.5 px-4 font-medium text-right">Spend</th>
                        <th className="py-2.5 px-4 font-medium text-right">ROAS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {clientCampaigns.map((camp) => {
                        const roas = camp.spend > 0 ? camp.revenue / camp.spend : 0;
                        return (
                          <tr key={camp.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-medium text-slate-900">
                              {camp.name}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-600">
                              {camp.channel}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                              {camp.leadsCount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                              ₹{camp.spend.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                              {roas.toFixed(1)}x
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Quick Jump Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-800/40 transition-colors flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Capture & Route Client Leads
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create store-attributed leads or export CSV reports
                </p>
              </div>
              <Users className="w-5 h-5 text-blue-800 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-800/40 transition-colors flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Inspect Marketing Analytics
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Channel revenue, cost per lead, and funnel conversion
                </p>
              </div>
              <BarChart3 className="w-5 h-5 text-blue-800 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('stores')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-800/40 transition-colors flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Click Photo & Client Store Map
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Take live storefront photos and pin verified store locations
                </p>
              </div>
              <div className="flex items-center gap-1 text-blue-800 shrink-0">
                <Camera className="w-4 h-4" aria-hidden="true" />
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('visits')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-800/40 transition-colors flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Employee Store Visits
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Update store photo details, contact numbers, and visit dates
                </p>
              </div>
              <CalendarClock className="w-5 h-5 text-blue-800 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
