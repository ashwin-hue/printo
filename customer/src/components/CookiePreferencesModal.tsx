import React, { useState, useEffect } from 'react';
import {
  Cookie,
  Lock,
  Sliders,
  Check,
  X,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import type { CookiePreferences } from '../types/database';
import {
  getSavedConsent,
  saveConsent,
  withdrawConsent,
} from '../services/privacyConsent';

export interface CookiePreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string | null;
  onOpenPrivacyPolicy?: () => void;
  onOpenCookiePolicy?: () => void;
}

export const CookiePreferencesModal: React.FC<CookiePreferencesModalProps> = ({
  isOpen,
  onClose,
  userId,
  onOpenPrivacyPolicy,
  onOpenCookiePolicy,
}) => {
  const [functional, setFunctional] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const current = getSavedConsent();
      if (current) {
        setFunctional(Boolean(current.functional));
        setAnalytics(Boolean(current.analytics));
        setMarketing(Boolean(current.marketing));
      } else {
        setFunctional(false);
        setAnalytics(false);
        setMarketing(false);
      }
      setSavedSuccess(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveConsent({ functional, analytics, marketing }, userId);
      setSavedSuccess(true);
      setTimeout(() => {
        onClose();
      }, 500);
    } finally {
      setSaving(false);
    }
  };

  const handleWithdrawAll = async () => {
    setSaving(true);
    try {
      await withdrawConsent(userId);
      setFunctional(false);
      setAnalytics(false);
      setMarketing(false);
      setSavedSuccess(true);
      setTimeout(() => {
        onClose();
      }, 500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="w-full max-w-xl max-h-[92vh] rounded-[28px] bg-neutral-950 border border-white/15 text-white flex flex-col shadow-2xl overflow-hidden animate-panel-in">
        {/* Header */}
        <div className="p-4 sm:px-6 sm:py-4 border-b border-white/10 bg-neutral-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#D93200]/20 text-[#FF3B00] border border-[#FF3B00]/30 flex items-center justify-center shrink-0">
              <Cookie className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-black text-base text-white">
                Cookie & Tracking Preferences
              </h3>
              <div className="text-[11px] text-neutral-400">
                Control how PrinRox stores preferences and diagnostic cookies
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

        {/* Categories List */}
        <div className="flex-1 min-h-0 overflow-y-auto bento-scroll p-4 sm:p-6 space-y-4">
          {/* Category 1: Essential Cookies */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold text-xs text-white">1. Strictly Essential Cookies</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
                Always Active
              </span>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Required for user authentication, Nhost session tokens, CSRF protection, and keeping your print order session active. Cannot be disabled.
            </p>
          </div>

          {/* Category 2: Functional Cookies */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#FF3B00] shrink-0" />
                <span className="font-bold text-xs text-white">2. Functional & Preference Storage</span>
              </div>
              <button
                type="button"
                onClick={() => setFunctional(!functional)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                  functional ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    functional ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Remembers your interface display preferences, deduplicates audio chimes, and keeps surprise cover page activities randomized.
            </p>
          </div>

          {/* Category 3: Analytics Cookies */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-white">3. Performance & Usage Analytics</span>
              </div>
              <button
                type="button"
                onClick={() => setAnalytics(!analytics)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                  analytics ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    analytics ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Provides aggregated, privacy-preserving performance metrics to diagnose map rendering speeds and queue response times.
            </p>
          </div>

          {/* Category 4: Marketing & Attribution */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-white">4. Marketing & External Attribution</span>
              </div>
              <button
                type="button"
                onClick={() => setMarketing(!marketing)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                  marketing ? 'bg-[#FF3B00]' : 'bg-neutral-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    marketing ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Controls whether promotional links and affiliate campus attribution codes can be tracked. Disabled by default.
            </p>
          </div>

          {/* Policy Links */}
          <div className="flex items-center gap-4 text-xs pt-1">
            {onOpenCookiePolicy && (
              <button
                type="button"
                onClick={onOpenCookiePolicy}
                className="text-neutral-400 hover:text-white underline cursor-pointer"
              >
                Read Cookie Policy
              </button>
            )}
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="text-neutral-400 hover:text-white underline cursor-pointer"
              >
                Read Privacy Policy
              </button>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:px-6 sm:py-3.5 border-t border-white/10 bg-neutral-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleWithdrawAll}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-neutral-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reject Non-Essential</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="py-2.5 px-5 rounded-xl bg-[#FF3B00] hover:bg-[#D93200] text-white font-semibold text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
            >
              {savedSuccess ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{savedSuccess ? 'Preferences Saved' : 'Save Preferences'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
