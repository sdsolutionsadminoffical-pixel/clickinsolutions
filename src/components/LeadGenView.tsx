import { useMemo, useState, type FormEvent } from 'react';
import { Download, Plus, Search, CheckCircle2 } from 'lucide-react';
import type {
  ClientAccount,
  LeadSourceChannel,
  LeadStatus,
  MarketingLead,
  StoreLocation,
} from '../types';

interface LeadGenViewProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  clients: ClientAccount[];
  selectedClientId: string;
  onSelectClient: (id: string) => void;
  stores: StoreLocation[];
  leads: MarketingLead[];
  onCreateLead: (input: {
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
  }) => Promise<void>;
  onUpdateLeadStatus: (leadId: string, status: LeadStatus) => Promise<void>;
}

const LEAD_STATUS_OPTIONS: LeadStatus[] = ['new', 'qualified', 'booked', 'converted'];

function LeadStatusText({ status }: { status: LeadStatus }) {
  if (status === 'converted') {
    return <span className="text-xs font-medium text-emerald-700">Converted</span>;
  }
  if (status === 'booked') {
    return <span className="text-xs font-medium text-blue-800">Booked</span>;
  }
  if (status === 'qualified') {
    return <span className="text-xs font-medium text-amber-700">Qualified</span>;
  }
  return <span className="text-xs font-medium text-slate-600">New</span>;
}

export function LeadGenView({
  isSignedIn,
  onSignIn,
  clients,
  selectedClientId,
  onSelectClient,
  stores,
  leads,
  onCreateLead,
  onUpdateLeadStatus,
}: LeadGenViewProps) {
  const activeClient =
    clients.find((c) => c.id === selectedClientId) || clients[0] || null;

  const clientStores = useMemo(
    () => (activeClient ? stores.filter((s) => s.clientId === activeClient.id) : []),
    [stores, activeClient]
  );

  const clientLeads = useMemo(
    () => (activeClient ? leads.filter((l) => l.clientId === activeClient.id) : []),
    [leads, activeClient]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');

  // Lead Capture Builder & Intake State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [storeId, setStoreId] = useState('');
  const [sourceChannel, setSourceChannel] = useState<LeadSourceChannel>('Store QR');
  const [campaignName, setCampaignName] = useState('Local Storefront Offer');
  const [estimatedValue, setEstimatedValue] = useState('18500');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const filteredLeads = useMemo(() => {
    return clientLeads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.campaignName.toLowerCase().includes(q) ||
        lead.sourceChannel.toLowerCase().includes(q)
      );
    });
  }, [clientLeads, statusFilter, searchTerm]);

  const handleCaptureSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClient) {
      setFormError('Create or select a client account first.');
      return;
    }
    setFormError('');
    setSavedNotice('');
    setSubmitting(true);
    try {
      await onCreateLead({
        clientId: activeClient.id,
        fullName,
        email,
        phone,
        storeId,
        sourceChannel,
        campaignName,
        status: 'new',
        estimatedValue: Number(estimatedValue) || 0,
        notes,
      });
      setSavedNotice(`Lead "${fullName.trim()}" added to ${activeClient.name} pipeline.`);
      setFullName('');
      setEmail('');
      setPhone('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Name', 'Email', 'Phone', 'Channel', 'Campaign', 'Status', 'Value INR'];
    const rows = filteredLeads.map((l) => [
      `"${l.fullName.replace(/"/g, '""')}"`,
      `"${l.email.replace(/"/g, '""')}"`,
      `"${l.phone.replace(/"/g, '""')}"`,
      `"${l.sourceChannel}"`,
      `"${l.campaignName.replace(/"/g, '""')}"`,
      `"${l.status}"`,
      String(l.estimatedValue || 0),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeClient?.name || 'click-in-leads').toLowerCase().replace(/\s+/g, '-')}-leads.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isSignedIn) {
    return (
      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
          <h1 className="text-2xl font-semibold text-slate-900">
            Sign in to access Lead Generation Tools
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Capture store-attributed leads, route inquiries to local retail teams, and export
            pipeline CSV reports with your Google workspace account.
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

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Workspace / Lead Generation Tools
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Lead Capture Engine & Pipeline
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {clients.length > 0 && (
            <select
              aria-label="Select client for leads"
              value={activeClient?.id || ''}
              onChange={(e) => onSelectClient(e.target.value)}
              className="px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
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
            onClick={handleExportCsv}
            disabled={filteredLeads.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Download CSV
          </button>
        </div>
      </div>

      {!activeClient ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          Please create or load a client account on the Client Dashboard tab before logging
          leads.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Interactive Lead Capture Form */}
          <form
            onSubmit={handleCaptureSubmit}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="space-y-1">
              <p className="text-xs font-medium text-blue-800">Lead Intake Form</p>
              <h2 className="text-lg font-semibold text-slate-900">
                Log or Test Campaign Lead
              </h2>
              <p className="text-xs text-slate-500">
                Attributed to {activeClient.name}
              </p>
            </div>

            {formError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {formError}
              </div>
            )}
            {savedNotice && (
              <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prospect Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Rohan Kulkarni"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan@company.in"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98201 44512"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source Channel
                </label>
                <select
                  value={sourceChannel}
                  onChange={(e) => setSourceChannel(e.target.value as LeadSourceChannel)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Store QR">Store QR</option>
                  <option value="Paid Search">Paid Search</option>
                  <option value="Local SEO">Local SEO</option>
                  <option value="Social Ads">Social Ads</option>
                  <option value="Referral">Referral</option>
                  <option value="Direct">Direct</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Est. Value (INR ₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Store Location
              </label>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">General / Unassigned Store</option>
                {clientStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Campaign Tag
              </label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Qualification Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Requested in-store consultation or promo code..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60 transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Saving Lead...' : 'Capture Lead'}
            </button>
          </form>

          {/* Right: Filterable Lead Pipeline Table */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name, email, or campaign..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({clientLeads.length})
                </button>
                {LEAD_STATUS_OPTIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredLeads.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">No leads match this filter</p>
                <p className="text-xs text-slate-500">
                  Capture a new lead using the intake form on the left or clear your search filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-3 px-4 font-medium">Lead Contact</th>
                      <th className="py-3 px-4 font-medium">Source & Campaign</th>
                      <th className="py-3 px-4 font-medium text-right">Value</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Stage Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredLeads.map((lead) => {
                      const linkedStore = stores.find((s) => s.id === lead.storeId);
                      return (
                        <tr key={lead.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{lead.fullName}</p>
                            <p className="text-xs text-slate-500">
                              {lead.email}
                              {lead.phone ? ` · ${lead.phone}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-xs font-medium text-slate-800">
                              {lead.campaignName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {lead.sourceChannel}
                              {linkedStore ? ` · ${linkedStore.name}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            ₹{(lead.estimatedValue || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4">
                            <LeadStatusText status={lead.status} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            {lead.status === 'converted' ? (
                              <span className="text-xs text-slate-400">Locked</span>
                            ) : (
                              <select
                                aria-label={`Update status for ${lead.fullName}`}
                                value={lead.status}
                                onChange={(e) =>
                                  void onUpdateLeadStatus(
                                    lead.id,
                                    e.target.value as LeadStatus
                                  )
                                }
                                className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
                              >
                                <option value="new">New</option>
                                <option value="qualified">Qualified</option>
                                <option value="booked">Booked</option>
                                <option value="converted">Converted</option>
                              </select>
                            )}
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
      )}
    </div>
  );
}
