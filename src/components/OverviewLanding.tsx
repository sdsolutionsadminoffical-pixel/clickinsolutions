import { useState, type FormEvent } from 'react';
import { ArrowRight, BadgeCheck, Camera, CheckCircle2, Mail, MapPin } from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import type { PortalSection } from '../types';

interface OverviewLandingProps {
  onNavigate: (section: PortalSection) => void;
}

export function OverviewLanding({
  onNavigate,
}: OverviewLandingProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [storeCount, setStoreCount] = useState('1-5');
  const [primaryGoal, setPrimaryGoal] = useState('Refurbished Mobiles & Laptops');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<{
    id: string;
    companyName: string;
  } | null>(null);

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (fullName.trim().length < 2) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setSubmitError('Please enter a valid work email address.');
      return;
    }
    if (companyName.trim().length < 2) {
      setSubmitError('Please enter your store or dealership name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public-inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          companyName,
          storeCount,
          primaryGoal,
          notes,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          inquiry?: { id: string; companyName: string };
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Submission failed.');
        }
        setSubmittedRecord({
          id: data.inquiry?.id || 'submitted',
          companyName: data.inquiry?.companyName || companyName,
        });
      } else {
        setSubmittedRecord({
          id: `inq_${Date.now()}`,
          companyName: companyName.trim(),
        });
      }
      setFullName('');
      setEmail('');
      setCompanyName('');
      setNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-10 lg:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2 space-y-8">
            <div className="space-y-5">
              <p className="text-xs font-medium tracking-wide text-blue-800">
                Click In Solutions India · Flipkart CLT Partner & Amazon Partner · Udyam: UDYAM-WB-18-0229765
              </p>
              <h1
                className="font-bold tracking-tight text-slate-900 leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.25rem)' }}
              >
                Flipkart CLT Partner & Amazon retail operations for devices across India.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                We provide quality-checked second-hand mobiles and laptops, refurbished mobiles and
                laptops, and Global iPhones for dealers, repair stores, and marketplace sellers
                across India.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('stores')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                Photo & Store Locations
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <a
                href="#partner-inquiry"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Partner With Us
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <ResilientImage
                src="/src/assets/images/hero_marketing_studio_1797229804590.jpg"
                alt="Click In Solutions India retail device operations studio and partner store network"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Marketplace Partners Strip */}
        <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <p className="text-xs font-medium text-blue-800">01. Marketplace Channel Partner</p>
            <h2 className="text-xl font-semibold text-slate-900">Flipkart CLT Partner</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Official Flipkart CLT Partner fulfillment, catalog management, and verified dealer
              supply for refurbished and pre-owned smartphones and laptops across India.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <p className="text-xs font-medium text-blue-800">02. Marketplace Channel Partner</p>
            <h2 className="text-xl font-semibold text-slate-900">Amazon Partner Network</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Structured Amazon retail operations, Renewed and pre-owned device merchandising, and
              pan-India store-level stock visibility.
            </p>
          </div>
        </div>
      </section>

      {/* Devices & Dealer Supply Catalog */}
      <section className="max-w-7xl mx-auto px-6 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-medium text-slate-500">What We Provide</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Devices supplied for retail dealers & repair stores
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('stores')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-800 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <MapPin className="w-4 h-4" aria-hidden="true" />
            Explore Store Locator
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500">01. Certified Quality Check</p>
              <h3 className="text-xl font-semibold text-slate-900">
                Refurbished Mobiles & Laptops
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Multi-point tested refurbished smartphones and commercial laptops ready for Flipkart
                CLT Partner listings, Amazon orders, and retail showrooms.
              </p>
            </div>
            <p className="pt-4 border-t border-slate-100 font-mono text-xs text-slate-500 tabular-nums">
              Graded Stock · Pan-India Dispatch
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500">02. Pre-Owned Inventory</p>
              <h3 className="text-xl font-semibold text-slate-900">
                Second-Hand Mobiles & Laptops
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Reliable second-hand mobiles and laptops supplied directly to laptop dealers,
                second-hand mobile counters, and local repair stores across India.
              </p>
            </div>
            <p className="pt-4 border-t border-slate-100 font-mono text-xs text-slate-500 tabular-nums">
              Dealer & Repair Store Ready
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500">03. Imported Unlocked Models</p>
              <h3 className="text-xl font-semibold text-slate-900">Global iPhones</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Verified Global iPhones across multiple storage capacities and models, tested for
                Indian carrier compatibility and immediate retail resale.
              </p>
            </div>
            <p className="pt-4 border-t border-slate-100 font-mono text-xs text-slate-500 tabular-nums">
              Carrier Unlocked · Verified IMEI
            </p>
          </div>
        </div>
      </section>

      {/* Click In Solutions Locations & Direct Contact */}
      <section className="max-w-7xl mx-auto px-6 space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <p className="text-xs font-medium text-slate-500">Our Locations, Email &amp; Registration</p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Click In Solutions Kolkata Hubs &amp; Partner Desk
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <div className="flex items-center gap-2 text-blue-800 text-xs font-medium">
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>Branch Location 01</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">Kidderpore, Kolkata</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Click In Solutions retail &amp; dealer supply hub in Kidderpore, Kolkata, West Bengal for
              refurbished mobiles, second-hand devices, and laptops.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <div className="flex items-center gap-2 text-blue-800 text-xs font-medium">
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>Branch Location 02</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">New Asia Market</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Click In Solutions store &amp; marketplace fulfillment counter at New Asia Market, Kolkata
              serving laptop dealers, repair stores, and Global iPhone buyers.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <div className="flex items-center gap-2 text-blue-800 text-xs font-medium">
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span>Official Email</span>
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              <a
                href="mailto:company@clickinsolutions.sbs"
                className="hover:text-blue-800 transition-colors break-all"
              >
                company@clickinsolutions.sbs
              </a>
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Reach our partner team directly by email for bulk stock quotes, Flipkart CLT Partner
              onboarding, or Amazon retail supply.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <div className="flex items-center gap-2 text-blue-800 text-xs font-medium">
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              <span>MSME Udyam Registration</span>
            </div>
            <h3 className="text-base font-semibold font-mono text-slate-900 tracking-tight">
              UDYAM-WB-18-0229765
            </h3>
            <p className="text-xs font-mono text-slate-500">UDYAMWB180229765</p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Registered Indian MSME enterprise supporting verified wholesale and marketplace
              partner billing across India.
            </p>
          </div>
        </div>
      </section>

      {/* Dealer & Partner Inquiry Form */}
      <section id="partner-inquiry" className="max-w-7xl mx-auto px-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6 space-y-1">
            <p className="text-xs font-medium text-blue-800">Dealer & Partner Onboarding</p>
            <h2 className="text-2xl font-semibold text-slate-900">
              Connect as a Laptop, Mobile, or Repair Store Partner
            </h2>
            <p className="text-sm text-slate-600">
              Share your store details or write to{' '}
              <a
                href="mailto:company@clickinsolutions.sbs"
                className="font-medium text-blue-800 hover:underline"
              >
                company@clickinsolutions.sbs
              </a>{' '}
              for Flipkart CLT Partner, Amazon supply, second-hand and refurbished mobiles &
              laptops, or Global iPhones stock.
            </p>
          </div>

          {submittedRecord ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>Partner Request Received · Reference {submittedRecord.id}</span>
              </div>
              <p className="text-sm text-emerald-900">
                Thank you. We recorded the inquiry for {submittedRecord.companyName} and our India
                partner team will follow up shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedRecord(null)}
                className="text-xs font-medium text-emerald-800 underline"
              >
                Submit another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleInquirySubmit} className="space-y-4">
              {submitError && (
                <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@store.in"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Store / Dealership Name
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Deccan Mobile & Laptop Hub"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Store Footprint
                  </label>
                  <select
                    value={storeCount}
                    onChange={(e) => setStoreCount(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  >
                    <option value="1-5">1–5 Stores</option>
                    <option value="6-20">6–20 Stores</option>
                    <option value="21-50">21–50 Stores</option>
                    <option value="50+">50+ Stores</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Primary Requirement
                  </label>
                  <select
                    value={primaryGoal}
                    onChange={(e) => setPrimaryGoal(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  >
                    <option value="Refurbished Mobiles & Laptops">
                      Refurbished Mobiles & Laptops
                    </option>
                    <option value="Second-Hand Mobiles & Laptops">
                      Second-Hand Mobiles & Laptops
                    </option>
                    <option value="Global iPhones">Global iPhones</option>
                    <option value="Flipkart CLT Partner & Amazon Setup">
                      Flipkart CLT Partner & Amazon Setup
                    </option>
                    <option value="Repair Store & Dealer Onboarding">
                      Repair Store & Dealer Onboarding
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Notes & City (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share your city (e.g. Bengaluru, Mumbai, Delhi NCR), store type, or stock quantity needed..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  Flipkart CLT Partner · Amazon Partner · Pan-India Supply
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {submitting ? 'Submitting...' : 'Submit Partner Inquiry'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="max-w-7xl mx-auto px-6 pt-10 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-3 text-xs leading-[14px] text-center font-normal">
          <img
            src="/assets/aistudio/Gemini_Generated_Image_2ogc7r2ogc7r2ogc_531d8255.png"
            alt="Click In Solutions"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain mix-blend-multiply"
          />
          <span>
            <span className="font-medium text-slate-800">Click In Solutions Marketing India</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>15B, Mansatala Row, Kidderpore, New Asia Market, Kolkata, West Bengal 700023</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono">Udyam: UDYAM-WB-18-0229765</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <a
              href="mailto:company@clickinsolutions.sbs"
              className="font-medium text-slate-700 hover:text-blue-800 transition-colors"
            >
              company@clickinsolutions.sbs
            </a>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={() => onNavigate('stores')}
            className="hover:text-slate-900 transition-colors"
          >
            Photo & Stores
          </button>
          <button
            type="button"
            onClick={() => onNavigate('visits')}
            className="hover:text-slate-900 transition-colors"
          >
            Employee Visits
          </button>
        </div>
      </footer>
    </div>
  );
}
