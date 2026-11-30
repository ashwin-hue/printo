import React, { useState } from 'react';
import {
  ShieldCheck,
  Cookie,
  FileText,
  Clock,
  X,
  Lock,
  ExternalLink,
  ChevronRight,
  AlertTriangle,
  Mail,
  CheckCircle2,
} from 'lucide-react';

export type LegalDocType = 'privacy' | 'cookies' | 'terms' | 'retention';

export interface LegalPrivacyModalProps {
  initialDoc?: LegalDocType;
  isOpen: boolean;
  onClose: () => void;
  onOpenCookiePreferences?: () => void;
}

export const LegalPrivacyModal: React.FC<LegalPrivacyModalProps> = ({
  initialDoc = 'privacy',
  isOpen,
  onClose,
  onOpenCookiePreferences,
}) => {
  const [activeTab, setActiveTab] = useState<LegalDocType>(initialDoc);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="w-full max-w-3xl max-h-[92vh] rounded-[28px] bg-neutral-950 border border-white/15 text-white flex flex-col shadow-2xl overflow-hidden animate-panel-in">
        {/* Header with 4 Navigation Tabs */}
        <div className="p-4 sm:px-6 sm:py-4 border-b border-white/10 bg-neutral-900 shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-transparent flex items-center justify-center shrink-0">
                <img src="/assets/3d/shield-3d.png" alt="Privacy Shield" className="w-8 h-8 object-contain" />
              </div>
              <div>
                <h2 className="font-serif font-black text-lg text-white">
                  PrinRox Legal, Privacy & Compliance Hub
                </h2>
                <div className="text-[11px] text-neutral-400">
                  Compliant with India Digital Personal Data Protection (DPDP) Act, 2023
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-white/5 hover:bg-white/20 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 4 Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'privacy'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cookies')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'cookies'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Cookie className="w-3.5 h-3.5" />
              <span>Cookie Policy</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('terms')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'terms'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms & Conditions</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('retention')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'retention'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Data Retention Policy</span>
            </button>
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto bento-scroll p-4 sm:p-6 text-neutral-300 text-xs leading-relaxed space-y-6">
          {activeTab === 'privacy' && <PrivacyPolicyContent onOpenCookiePreferences={onOpenCookiePreferences} />}
          {activeTab === 'cookies' && <CookiePolicyContent onOpenCookiePreferences={onOpenCookiePreferences} />}
          {activeTab === 'terms' && <TermsContent />}
          {activeTab === 'retention' && <DataRetentionContent />}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:px-6 border-t border-white/10 bg-neutral-900 flex flex-wrap items-center justify-between gap-3 text-[11px] text-neutral-400 shrink-0">
          <div className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>End-to-end data isolation across campus shops.</span>
          </div>

          <div className="flex items-center gap-3">
            {onOpenCookiePreferences && (
              <button
                type="button"
                onClick={onOpenCookiePreferences}
                className="text-[#FF3B00] hover:underline font-semibold cursor-pointer"
              >
                Manage Cookie Preferences
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==============================================================================
// 1. PRIVACY POLICY CONTENT
// ==============================================================================
function PrivacyPolicyContent({ onOpenCookiePreferences }: { onOpenCookiePreferences?: () => void }) {
  return (
    <article className="space-y-4">
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white font-serif">PrinRox Privacy Policy</span>
          <span className="text-[10px] font-mono text-neutral-400">Effective Date: November 2026</span>
        </div>
        <p className="text-[11px] text-neutral-400">
          This policy describes how PrinRox (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) collects, processes, and protects your personal data in accordance with the <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong> of India.
        </p>
      </div>

      <section className="space-y-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          1. Information We Actually Collect
        </h4>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Account Information:</strong> Full name, verified email address, phone number, and authentication tokens provided during Google or Magic Link sign-in.
          </li>
          <li>
            <strong>Print Files & Documents:</strong> Uploaded PDF files, images, photos, and passport documents. Uploaded files are placed exclusively in private object storage buckets.
          </li>
          <li>
            <strong>Order Details & Specifications:</strong> Service chosen (Xerox, thesis binding, banner, etc.), paper size, color mode, copies, binding finish, delivery address (where delivery is requested), and customer special instructions.
          </li>
          <li>
            <strong>Pickup OTP & Counter ID:</strong> A lightweight 4-digit code generated for quick counter collection.
          </li>
          <li>
            <strong>Location Coordinates:</strong> When you permit location access, your latitude and longitude are calculated in your browser solely to calculate distances to nearby campus print shops. We do not track background user movements.
          </li>
          <li>
            <strong>Payment Reference:</strong> Transaction status, total payable, and optional UPI reference IDs. PrinRox does not store payment card CVVs or bank PINs.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          2. How We Use & Share Your Data
        </h4>
        <p>
          Your personal information is used strictly to fulfill your print orders:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Sharing with Selected Shop:</strong> The print shop you choose receives your order specifications, uploaded file, and 4-digit ID number to print and assemble your order. No other print shop can view or access your documents.
          </li>
          <li>
            <strong>No Third-Party Advertising Sale:</strong> We never sell, rent, or trade your personal data or document contents to advertising brokers.
          </li>
          <li>
            <strong>Infrastructure Subprocessors:</strong> We use Nhost (PostgreSQL database, authentication, and secure object storage) and OpenFreeMap (vector map tile rendering without personal profiling).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          3. Document Confidentiality & 8-Hour Auto-Deletion
        </h4>
        <p>
          We apply strict data minimization:
        </p>
        <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs">
          <strong>Automatic File Purge:</strong> Uploaded customer print documents are automatically deleted <strong>8 hours</strong> after your order reaches &quot;Ready for Collection&quot; status. Once deleted, files cannot be recovered.
        </div>
      </section>

      <section className="space-y-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          4. Your Rights Under DPDP Act 2023
        </h4>
        <p>You have full legal rights over your personal data:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li><strong>Right to Access:</strong> View all stored profile data and orders in your account.</li>
          <li><strong>Right to Correction:</strong> Update your name, phone number, and preferences anytime.</li>
          <li><strong>Right to Data Portability:</strong> Download a full machine-readable JSON copy of your personal data from the Privacy Settings panel.</li>
          <li><strong>Right to Erasure / Deletion:</strong> Request permanent deletion of your profile and data.</li>
          <li><strong>Right to Withdraw Consent:</strong> Modify or withdraw non-essential cookie consents at any time.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          5. Contact & Grievance Officer
        </h4>
        <p>
          For privacy inquiries or grievance redressal, contact our designated Data Protection Officer at:
        </p>
        <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs space-y-1 font-mono">
          <div>Email: <a href="mailto:privacy@prinrox.in" className="text-[#FF3B00] underline">privacy@prinrox.in</a></div>
          <div>Jurisdiction: Bengaluru, Karnataka, India</div>
        </div>
      </section>
    </article>
  );
}

// ==============================================================================
// 2. COOKIE POLICY CONTENT
// ==============================================================================
function CookiePolicyContent({ onOpenCookiePreferences }: { onOpenCookiePreferences?: () => void }) {
  return (
    <article className="space-y-4">
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white font-serif">PrinRox Cookie Policy</span>
          <span className="text-[10px] font-mono text-neutral-400">Version 1.0</span>
        </div>
        <p className="text-[11px] text-neutral-400">
          We believe in transparent data collection. Cookies and browser local storage are used to keep you securely signed in and remember your preferences.
        </p>
      </div>

      <div className="space-y-3">
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>1. Essential Cookies & Storage (Always Active)</span>
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
              Mandatory
            </span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Necessary for logging in, verifying session JWT tokens with Nhost, CSRF mitigation, and maintaining your shopping order session. The platform cannot function without these.
          </p>
          <div className="text-[10px] font-mono text-neutral-500">
            Storage: sessionStorage & localStorage (nhostSession, prinrox_pending_shop) &bull; Duration: Session / 30 days
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">2. Functional Cookies & Preferences</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-neutral-300">
              Optional
            </span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Remembers your interface preferences, audio chime settings, and prevent duplicate notifications from chiming repeatedly.
          </p>
          <div className="text-[10px] font-mono text-neutral-500">
            Storage: localStorage (prinrox_seen_alert_keys, cover_activity_history) &bull; Duration: 180 days
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">3. Analytics Technologies</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-neutral-300">
              Optional
            </span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Collects aggregated, anonymous usage patterns to optimize map loading times and printer dispatch performance. Disabled by default.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white text-xs">4. Marketing & Attribution</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-neutral-300">
              Optional
            </span>
          </div>
          <p className="text-[11px] text-neutral-400">
            We do not run third-party advertising retargeting networks. This category remains disabled unless specific campaign attribution is explicitly permitted.
          </p>
        </div>
      </div>

      {onOpenCookiePreferences && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onOpenCookiePreferences}
            className="w-full py-2.5 px-4 rounded-xl bg-[#FF3B00] hover:bg-[#D93200] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <Cookie className="w-4 h-4" />
            <span>Customize Cookie Preferences</span>
          </button>
        </div>
      )}
    </article>
  );
}

// ==============================================================================
// 3. TERMS & CONDITIONS CONTENT
// ==============================================================================
function TermsContent() {
  return (
    <article className="space-y-4">
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white font-serif">Terms & Conditions</span>
          <span className="text-[10px] font-mono text-neutral-400">Updated: Nov 2026</span>
        </div>
        <p className="text-[11px] text-neutral-400">
          Governs your usage of PrinRox Customer App and PrinRox Store Portal in India.
        </p>
      </div>

      <section className="space-y-1.5">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          1. Platform Role & Marketplace Model
        </h4>
        <p>
          PrinRox is a technology platform connecting campus print customers with independent printing shops. PrinRox provides order queue management, document dispatch, and status tracking. Each print shop operates as an independent business responsible for print hardware, paper stock, and physical binding.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          2. Customer Uploaded Content & Copyright
        </h4>
        <p>
          You warrant that you own or possess legal license/permission for all documents, notes, books, and images submitted for printing. You agree not to upload defamatory, pirated, or legally prohibited content. You agree to indemnify PrinRox and the printing shop against copyright infringement claims arising from your uploads.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          3. Direct Payments to Shops & Pricing
        </h4>
        <p>
          All service charges, rush fees, and delivery charges displayed are calculated based on the respective shop&apos;s active pricing configuration. Payment is made directly to the print shop counter via UPI QR or cash. PrinRox does not act as an escrow agent.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          4. Document Handling & Collection Window
        </h4>
        <p>
          Printed orders must be collected from the shop counter by presenting the unique 4-digit ID number. Documents uploaded for printing are retained in digital storage for 8 hours after pickup status before automatic deletion.
        </p>
      </section>

      <section className="space-y-1.5">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider text-[#FF3B00]">
          5. Limitation of Liability & Indian Jurisdiction
        </h4>
        <p>
          PrinRox shall not be liable for shop machine jams, paper misfeeds, or minor ink tone variations. These Terms are governed by the laws of India. Any disputes shall be subject to the exclusive jurisdiction of the competent courts in Bengaluru, Karnataka.
        </p>
      </section>
    </article>
  );
}

// ==============================================================================
// 4. DATA RETENTION POLICY CONTENT
// ==============================================================================
function DataRetentionContent() {
  return (
    <article className="space-y-4">
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white font-serif">Data Retention & Deletion Policy</span>
          <span className="text-[10px] font-mono text-neutral-400">Policy Ver: 1.0</span>
        </div>
        <p className="text-[11px] text-neutral-400">
          Details the exact retention lifecycle for each category of personal data and uploaded customer documents.
        </p>
      </div>

      <div className="border border-white/10 rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-white/5 border-b border-white/10 text-neutral-300 font-mono text-[11px]">
              <th className="p-3">Data Category</th>
              <th className="p-3">Retention Period</th>
              <th className="p-3">Action at Expiry</th>
              <th className="p-3">Purpose</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-[11px]">
            <tr>
              <td className="p-3 font-semibold text-white">Ready for Collection Print Files</td>
              <td className="p-3 font-mono text-amber-400">8 Hours</td>
              <td className="p-3 text-rose-400 font-semibold">Permanent Deletion</td>
              <td className="p-3 text-neutral-400">Counter pickup collection window</td>
            </tr>
            <tr>
              <td className="p-3 font-semibold text-white">Cancelled / Rejected Order Files</td>
              <td className="p-3 font-mono text-amber-400">24 Hours</td>
              <td className="p-3 text-rose-400 font-semibold">Permanent Deletion</td>
              <td className="p-3 text-neutral-400">Allows customer to review or dispute cancellation</td>
            </tr>
            <tr>
              <td className="p-3 font-semibold text-white">Unsubmitted Upload Drafts</td>
              <td className="p-3 font-mono text-amber-400">24 Hours</td>
              <td className="p-3 text-rose-400 font-semibold">Permanent Deletion</td>
              <td className="p-3 text-neutral-400">Temporary workspace while configuring specs</td>
            </tr>
            <tr>
              <td className="p-3 font-semibold text-white">Order Receipt Summary & Metadata</td>
              <td className="p-3 font-mono text-neutral-300">365 Days</td>
              <td className="p-3 text-amber-300 font-semibold">Anonymization</td>
              <td className="p-3 text-neutral-400">Accounting, shop payout, and tax audit compliance</td>
            </tr>
            <tr>
              <td className="p-3 font-semibold text-white">Account Profile (Name, Phone, Email)</td>
              <td className="p-3 font-mono text-neutral-300">Until User Deletion</td>
              <td className="p-3 text-rose-400 font-semibold">Complete Erasure</td>
              <td className="p-3 text-neutral-400">Active account maintenance</td>
            </tr>
            <tr>
              <td className="p-3 font-semibold text-white">Cookie Consent Preferences Log</td>
              <td className="p-3 font-mono text-neutral-300">180 Days</td>
              <td className="p-3 text-neutral-400 font-semibold">Purged</td>
              <td className="p-3 text-neutral-400">DPDP Act 2023 legal audit proof</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-1">
        <div className="font-semibold text-white flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Automated Daily Purge Jobs</span>
        </div>
        <p className="text-[11px] text-neutral-400 leading-relaxed">
          PrinRox runs continuous background cleanups that inspect timestamps on completed and cancelled orders, purging expired files and removing unreferenced storage blobs automatically.
        </p>
      </div>
    </article>
  );
}
