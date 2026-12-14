import { useMemo, useState, type FormEvent } from 'react';
import { Plus, TrendingUp } from 'lucide-react';
import type {
  CampaignChannel,
  CampaignStatus,
  ClientAccount,
  MarketingCampaign,
} from '../types';

interface AnalyticsViewProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  clients: ClientAccount[];
  selectedClientId: string;
  onSelectClient: (id: string) => void;
  campaigns: MarketingCampaign[];
  onCreateCampaign: (input: {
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
  }) => Promise<void>;
}

const CHANNELS: CampaignChannel[] = [
  'Paid Search',
  'Local SEO',
  'Social Ads',
  'Store QR',
  'Email',
];

export function AnalyticsView({
  isSignedIn,
  onSignIn,
  clients,
  selectedClientId,
  onSelectClient,
  campaigns,
  onCreateCampaign,
}: AnalyticsViewProps) {
  const [scope, setScope] = useState<'client' | 'all'>('client');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | '7D' | '30D' | '90D'>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | CampaignChannel>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);

  // New Campaign form state
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<CampaignChannel>('Paid Search');
  const [status, setStatus] = useState<CampaignStatus>('active');
  const [impressions, setImpressions] = useState('45000');
  const [clicks, setClicks] = useState('2100');
  const [leadsCount, setLeadsCount] = useState('180');
  const [conversions, setConversions] = useState('64');
  const [spend, setSpend] = useState('120000');
  const [revenue, setRevenue] = useState('540000');
  const [period, setPeriod] = useState('30D');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeClient =
    clients.find((c) => c.id === selectedClientId) || clients[0] || null;

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (scope === 'client' && activeClient && c.clientId !== activeClient.id) {
        return false;
      }
      if (periodFilter !== 'ALL' && c.period !== periodFilter) return false;
      if (channelFilter !== 'ALL' && c.channel !== channelFilter) return false;
      return true;
    });
  }, [campaigns, scope, activeClient, periodFilter, channelFilter]);

  const totals = useMemo(() => {
    return filteredCampaigns.reduce(
      (acc, c) => {
        acc.impressions += c.impressions || 0;
        acc.clicks += c.clicks || 0;
        acc.leads += c.leadsCount || 0;
        acc.conversions += c.conversions || 0;
        acc.spend += c.spend || 0;
        acc.revenue += c.revenue || 0;
        return acc;
      },
      { impressions: 0, clicks: 0, leads: 0, conversions: 0, spend: 0, revenue: 0 }
    );
  }, [filteredCampaigns]);

  const channelBreakdown = useMemo(() => {
    return CHANNELS.map((ch) => {
      const items = filteredCampaigns.filter((c) => c.channel === ch);
      const chSpend = items.reduce((s, c) => s + (c.spend || 0), 0);
      const chRev = items.reduce((s, c) => s + (c.revenue || 0), 0);
      const chLeads = items.reduce((s, c) => s + (c.leadsCount || 0), 0);
      return {
        channel: ch,
        spend: chSpend,
        revenue: chRev,
        leads: chLeads,
        roas: chSpend > 0 ? chRev / chSpend : 0,
      };
    });
  }, [filteredCampaigns]);

  const maxChannelRevenue = Math.max(
    1,
    ...channelBreakdown.map((item) => Math.max(item.revenue, item.spend))
  );

  const ctr = totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0;
  const cpl = totals.leads > 0 ? totals.spend / totals.leads : 0;
  const cvr = totals.leads > 0 ? (totals.conversions / totals.leads) * 100 : 0;
  const roas = totals.spend > 0 ? totals.revenue / totals.spend : 0;

  const handleSubmitCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClient) {
      setError('Select or create a client account first.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onCreateCampaign({
        clientId: activeClient.id,
        name,
        channel,
        status,
        impressions: Number(impressions) || 0,
        clicks: Number(clicks) || 0,
        leadsCount: Number(leadsCount) || 0,
        conversions: Number(conversions) || 0,
        spend: Number(spend) || 0,
        revenue: Number(revenue) || 0,
        period,
      });
      setName('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save campaign.');
    } finally {
      setSaving(false);
    }
  };

  if (!isSignedIn) {
    return (
      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
          <TrendingUp className="w-8 h-8 text-blue-800 mx-auto" aria-hidden="true" />
          <h1 className="text-2xl font-semibold text-slate-900">
            Sign in to view Marketing Analytics
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Analyze Paid Search, Local SEO, Social Ads, and Store QR attribution with
            tabular cost-per-lead and ROAS tracking.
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
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Workspace / Marketing Analytics
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Channel Attribution & Campaign ROI
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('client')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === 'client'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Client
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Portfolio
            </button>
          </div>

          {scope === 'client' && clients.length > 0 && (
            <select
              aria-label="Select client for analytics"
              value={activeClient?.id || ''}
              onChange={(e) => onSelectClient(e.target.value)}
              className="px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Log Campaign
          </button>
        </div>
      </div>

      {/* Add Campaign Form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmitCampaign}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Log Campaign Metrics · {activeClient?.name}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          {error && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Campaign Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Festive Storefront Window Promo"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as CampaignChannel)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reporting Window
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="7D">7D</option>
                <option value="30D">30D</option>
                <option value="90D">90D</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Impressions
              </label>
              <input
                type="number"
                min={0}
                value={impressions}
                onChange={(e) => setImpressions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Clicks
              </label>
              <input
                type="number"
                min={0}
                value={clicks}
                onChange={(e) => setClicks(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Leads
              </label>
              <input
                type="number"
                min={0}
                value={leadsCount}
                onChange={(e) => setLeadsCount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Conversions
              </label>
              <input
                type="number"
                min={0}
                value={conversions}
                onChange={(e) => setConversions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Spend (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                value={spend}
                onChange={(e) => setSpend(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Revenue (INR ₹)
              </label>
              <input
                type="number"
                min={0}
                value={revenue}
                onChange={(e) => setRevenue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CampaignStatus)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="active">Status: Active</option>
              <option value="paused">Status: Paused</option>
              <option value="completed">Status: Completed</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Campaign'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['ALL', '7D', '30D', '90D'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriodFilter(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                periodFilter === p
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p === 'ALL' ? 'All Periods' : p}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500">Channel:</label>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'ALL' | CampaignChannel)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="ALL">All Channels</option>
            {CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Column Tabular KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Attributed Revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            ₹{totals.revenue.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-emerald-700 font-medium tabular-nums">
            {roas.toFixed(2)}x ROAS on ₹{totals.spend.toLocaleString('en-IN')} spend
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Leads & Conversions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totals.leads.toLocaleString('en-IN')} / {totals.conversions.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {cvr.toFixed(1)}% lead-to-sale conversion
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Cost Per Lead (CPL)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            ₹{cpl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Across {filteredCampaigns.length} tracked campaigns
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Click-Through Rate (CTR)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {ctr.toFixed(2)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {totals.clicks.toLocaleString()} clicks / {totals.impressions.toLocaleString()} impr.
          </p>
        </div>
      </div>

      {/* Visual Analytics: Channel Spend vs Revenue + Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Channel Revenue vs. Ad Spend
              </h2>
              <p className="text-xs text-slate-500">
                Direct comparison across active marketing channels
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-blue-800 rounded-xs inline-block" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-slate-300 rounded-xs inline-block" />
                Spend
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {channelBreakdown.map((item) => {
              const revPct = Math.round((item.revenue / maxChannelRevenue) * 100);
              const spendPct = Math.round((item.spend / maxChannelRevenue) * 100);
              return (
                <div key={item.channel} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.channel}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      ₹{item.revenue.toLocaleString('en-IN')} rev · ₹{item.spend.toLocaleString('en-IN')} spend ·{' '}
                      <strong className="text-slate-900">{item.roas.toFixed(1)}x</strong>
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="w-full h-2.5 bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-blue-800 rounded-xs"
                        style={{ width: `${Math.max(item.revenue > 0 ? 3 : 0, revPct)}%` }}
                      />
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-slate-400 rounded-xs"
                        style={{ width: `${Math.max(item.spend > 0 ? 2 : 0, spendPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Conversion Funnel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Acquisition & Store Conversion Funnel
            </h2>
            <p className="text-xs text-slate-500">
              Stage-by-stage drop-off for selected campaigns
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                label: '01. Impressions',
                value: totals.impressions,
                pct: 100,
                sub: 'Total campaign reach',
              },
              {
                label: '02. Link & Map Clicks',
                value: totals.clicks,
                pct: totals.impressions > 0 ? Math.min(100, (totals.clicks / totals.impressions) * 100 * 6) : 0,
                sub: `${ctr.toFixed(2)}% click-through rate`,
              },
              {
                label: '03. Captured Leads',
                value: totals.leads,
                pct: totals.clicks > 0 ? Math.min(100, (totals.leads / totals.clicks) * 100) : 0,
                sub: totals.clicks > 0 ? `${((totals.leads / totals.clicks) * 100).toFixed(1)}% click-to-lead` : '0% click-to-lead',
              },
              {
                label: '04. Store Conversions',
                value: totals.conversions,
                pct: totals.leads > 0 ? Math.min(100, (totals.conversions / totals.leads) * 100) : 0,
                sub: `${cvr.toFixed(1)}% lead-to-conversion`,
              },
            ].map((step) => (
              <div key={step.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{step.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {step.value.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-slate-900 rounded-xs"
                    style={{ width: `${Math.max(step.value > 0 ? 4 : 0, Math.round(step.pct))}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500">{step.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Campaign Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Campaign Performance Ledger</h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredCampaigns.length} rows
          </span>
        </div>

        {filteredCampaigns.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No campaigns match the active filters. Click “Log Campaign” to record performance metrics.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Campaign</th>
                  <th className="py-3 px-4 font-medium">Channel · Window</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Clicks</th>
                  <th className="py-3 px-4 font-medium text-right">Leads</th>
                  <th className="py-3 px-4 font-medium text-right">CPL</th>
                  <th className="py-3 px-4 font-medium text-right">Spend</th>
                  <th className="py-3 px-4 font-medium text-right">Revenue</th>
                  <th className="py-3 px-4 font-medium text-right">ROAS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCampaigns.map((c) => {
                  const rowCpl = c.leadsCount > 0 ? c.spend / c.leadsCount : 0;
                  const rowRoas = c.spend > 0 ? c.revenue / c.spend : 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {c.channel} · {c.period}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {c.status === 'active' && (
                          <span className="font-medium text-emerald-700">Active</span>
                        )}
                        {c.status === 'paused' && (
                          <span className="font-medium text-amber-700">Paused</span>
                        )}
                        {c.status === 'completed' && (
                          <span className="font-medium text-blue-800">Completed</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {c.clicks.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {c.leadsCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        ₹{rowCpl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        ₹{c.spend.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        ₹{c.revenue.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {rowRoas.toFixed(2)}x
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
  );
}
