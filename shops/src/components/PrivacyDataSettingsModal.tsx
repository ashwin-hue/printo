import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Download,
  Trash2,
  Lock,
  Cookie,
  User,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Mail,
  BellRing,
  ExternalLink,
  X,
  Phone,
  RefreshCw,
} from 'lucide-react';
import type { Profile, CookiePreferences, Shop } from '../types/database';
import {
  getSavedConsent,
  exportUserData,
  executeCustomerAccountDeletion,
  submitDataSubjectRequest,
} from '../services/privacyConsent';
import { deleteShopAndData, upsertShopOwnerProfile } from '../services/nhostDb';

export interface PrivacyDataSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  shop?: Shop | null;
  profile?: Profile | null;
  onProfileUpdated?: (updated: Partial<Profile>) => void;
  onOpenLegalModal: (docType: 'privacy' | 'cookies' | 'terms' | 'retention') => void;
  onOpenCookiePreferences: () => void;
}

export const PrivacyDataSettingsModal: React.FC<PrivacyDataSettingsModalProps> = ({
  isOpen,
  onClose,
  userId,
  shop,
  profile,
  onProfileUpdated,
  onOpenLegalModal,
  onOpenCookiePreferences,
}) => {
  // Tabs: 'overview' | 'export' | 'correction' | 'communication' | 'deletion'
  const [activeTab, setActiveTab] = useState<'overview' | 'communication' | 'deletion'>('overview');

  // Profile edit state
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Communication Preferences state
  const [orderAlerts, setOrderAlerts] = useState(true);
  const [smsPickupAlerts, setSmsPickupAlerts] = useState(true);
  const [promoUpdates, setPromoUpdates] = useState(false);
  const [commSaved, setCommSaved] = useState(false);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);

  // Deletion state
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
    }
  }, [profile]);

  if (!isOpen) return null;

  const savedConsent = getSavedConsent();

  // Handle Profile Update / Correction
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSuccess(false);

    try {
      const ok = await upsertShopOwnerProfile({
        id: userId,
        email: profile?.email || '',
        fullName: fullName.trim(),
        phone: phone.trim(),
      });

      if (ok) {
        if (onProfileUpdated) {
          onProfileUpdated({ full_name: fullName.trim(), phone: phone.trim() });
        }
        setProfileSuccess(true);
        setTimeout(() => setProfileSuccess(false), 2000);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  // Handle Data Export (DPDP Act Data Portability)
  const handleExportData = async () => {
    setExporting(true);
    try {
      const { downloadUrl, filename } = await exportUserData(userId);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
      setExportDone(true);
      setTimeout(() => setExportDone(false), 3000);
    } catch (err) {
      console.error('Data export error:', err);
    } finally {
      setExporting(false);
    }
  };

  // Handle Communication Preferences Save
  const handleSaveCommunications = async () => {
    try {
      await submitDataSubjectRequest(userId, 'correction', {
        communication_preferences: {
          order_alerts: orderAlerts,
          sms_pickup_alerts: smsPickupAlerts,
          promo_updates: promoUpdates,
          updated_at: new Date().toISOString(),
        },
      });
      setCommSaved(true);
      setTimeout(() => setCommSaved(false), 2000);
    } catch {
      // Non-fatal
    }
  };

  // Handle Account Deletion
  const handleDeleteAccount = async () => {
    if (confirmDeleteText !== 'DELETE') return;
    setDeleting(true);
    setDeleteError(null);

    try {
      if (shop?.id) {
        await deleteShopAndData(shop.id);
      }
      const res = await executeCustomerAccountDeletion(userId);
      if (res.ok) {
        window.location.reload();
      } else {
        setDeleteError(res.error || 'Failed to delete account. Please try again or contact support.');
        setDeleting(false);
      }
    } catch (err: any) {
      setDeleteError(err?.message || 'Error deleting shop and account');
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="w-full max-w-2xl max-h-[92vh] rounded-[28px] bg-neutral-950 border border-white/15 text-white flex flex-col shadow-2xl overflow-hidden animate-panel-in">
        {/* Header */}
        <div className="p-4 sm:px-6 sm:py-4 border-b border-white/10 bg-neutral-900 shrink-0 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-transparent flex items-center justify-center shrink-0">
                <img src="/assets/3d/shield-3d.png" alt="Privacy Shield" className="w-8 h-8 object-contain" />
              </div>
              <div>
                <h3 className="font-serif font-black text-base text-white">
                  Privacy, Account Data & DPDP Rights
                </h3>
                <div className="text-[11px] text-neutral-400">
                  Manage your personal data, export records, and control communications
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

          {/* Sub Navigation */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white'
              }`}
            >
              Data Overview & Policies
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('communication')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'communication'
                  ? 'bg-[#FF3B00] text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-white'
              }`}
            >
              Communications & Profile
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('deletion')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'deletion'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-white/5 text-neutral-400 hover:text-rose-400'
              }`}
            >
              Account Deletion
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bento-scroll p-4 sm:p-6 space-y-5 text-xs">
          {/* TAB 1: DATA OVERVIEW & POLICIES */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* Account Identity Card */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white uppercase tracking-wider text-[11px] font-mono">
                    Authenticated Identity
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
                    Verified
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-neutral-300">
                  <div>
                    <span className="text-neutral-500 block text-[10px] font-mono">NAME</span>
                    <span className="font-medium text-white">{profile?.full_name || 'Not provided'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block text-[10px] font-mono">EMAIL</span>
                    <span className="font-mono text-white truncate block">{profile?.email || 'Nhost User'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block text-[10px] font-mono">PHONE</span>
                    <span className="font-mono text-white">{profile?.phone || 'Not provided'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block text-[10px] font-mono">USER ID</span>
                    <span className="font-mono text-neutral-400 text-[10px] truncate block">{userId}</span>
                  </div>
                </div>
              </div>

              {/* Data Portability / Export Card */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold text-white text-xs flex items-center gap-1.5">
                      <Download className="w-4 h-4 text-[#FF3B00]" />
                      <span>Download Personal Data Export (JSON)</span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                      Exercise your right to data portability under Section 12 of the DPDP Act 2023. Generates a machine-readable JSON archive of your profile, orders, and consent records.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportData}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {exporting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : exportDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{exporting ? 'Exporting...' : exportDone ? 'Exported!' : 'Export JSON'}</span>
                  </button>
                </div>
              </div>

              {/* Cookie Consent Status */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white text-xs flex items-center gap-1.5">
                    <Cookie className="w-4 h-4 text-amber-400" />
                    <span>Cookie Consent Preferences</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">
                    Status:{' '}
                    <span className="text-neutral-200 font-mono">
                      {savedConsent?.functional ? 'Custom Preferences' : 'Essential Only'}
                    </span>{' '}
                    (Version {savedConsent?.version || '1.0'})
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenCookiePreferences}
                  className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Modify
                </button>
              </div>

              {/* Legal Documentation Links */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider block">
                  Legal Documents & Policies
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLegalModal('privacy')}
                    className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Privacy Policy</span>
                    <ExternalLink className="w-3 h-3 text-neutral-500" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLegalModal('cookies')}
                    className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Cookie Policy</span>
                    <ExternalLink className="w-3 h-3 text-neutral-500" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLegalModal('terms')}
                    className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Terms & Conditions</span>
                    <ExternalLink className="w-3 h-3 text-neutral-500" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLegalModal('retention')}
                    className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center justify-between"
                  >
                    <span>Data Retention (8h Policy)</span>
                    <ExternalLink className="w-3 h-3 text-neutral-500" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COMMUNICATIONS & PROFILE CORRECTION */}
          {activeTab === 'communication' && (
            <div className="space-y-5">
              {/* Profile Correction Form */}
              <form onSubmit={handleSaveProfile} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-xs">
                    Correction of Personal Information
                  </span>
                  {profileSuccess && (
                    <span className="text-emerald-400 text-[11px] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Saved!
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Mobile Phone (for Counter Verification)</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="py-2 px-4 rounded-xl bg-[#FF3B00] hover:bg-[#D93200] text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Update Information'}
                </button>
              </form>

              {/* Notification & Communication Preferences */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-xs">
                    Communication Preferences
                  </span>
                  {commSaved && (
                    <span className="text-emerald-400 text-[11px] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Preferences Saved
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/20">
                    <div>
                      <div className="text-xs font-semibold text-white">Live Print Status Updates</div>
                      <div className="text-[10px] text-neutral-400">Order accepted, printing in progress, ready for pickup alerts</div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
                      Essential
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/20">
                    <div>
                      <div className="text-xs font-semibold text-white">WhatsApp / SMS Pickup Ping</div>
                      <div className="text-[10px] text-neutral-400">Optional text message reminder when order reaches counter</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSmsPickupAlerts(!smsPickupAlerts)}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${
                        smsPickupAlerts ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-white transition-transform ${
                          smsPickupAlerts ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/20">
                    <div>
                      <div className="text-xs font-semibold text-white">Campus Print Offers & Discounts</div>
                      <div className="text-[10px] text-neutral-400">Occasional coupons from participating campus print shops</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPromoUpdates(!promoUpdates)}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${
                        promoUpdates ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-white transition-transform ${
                          promoUpdates ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveCommunications}
                  className="py-2 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Save Communication Preferences
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: ACCOUNT & DATA DELETION */}
          {activeTab === 'deletion' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-xs text-rose-300">
                  <img src="/assets/3d/thumbs-down-3d.png" alt="Erasure" className="w-4 h-4 object-contain inline-block" />
                  <span>Right to Erasure (DPDP Act, 2023)</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Deleting your account will permanently purge your profile, remove any uncollected print jobs, revoke session tokens, and unlink past order history. This action is irrevocable.
                </p>
                <div className="text-[10px] text-rose-300/80 font-mono">
                  * Note: Minimal transaction line references may be retained anonymously where required for commercial tax accounting under Indian law.
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <label className="text-xs font-semibold text-neutral-200 block">
                  To confirm permanent deletion, type <span className="font-mono text-rose-400 font-bold">DELETE</span> below:
                </label>
                <input
                  type="text"
                  value={confirmDeleteText}
                  onChange={(e) => setConfirmDeleteText(e.target.value)}
                  placeholder="Type DELETE here..."
                  className="w-full text-xs font-mono font-bold bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
                />

                {deleteError && (
                  <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs">
                    {deleteError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={confirmDeleteText !== 'DELETE' || deleting}
                  onClick={handleDeleteAccount}
                  className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-rose-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deleting ? 'Permanently Deleting...' : 'Confirm & Permanently Delete My Account'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:px-6 border-t border-white/10 bg-neutral-900 flex items-center justify-between text-xs shrink-0">
          <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Securely authenticated by Nhost</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
