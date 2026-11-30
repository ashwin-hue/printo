import React, { useState, useEffect } from 'react';
import { Cookie, ShieldCheck, Sliders, Check, X } from 'lucide-react';
import { getSavedConsent, saveConsent } from '../services/privacyConsent';

export interface CookieConsentBannerProps {
  userId?: string | null;
  onOpenPreferences: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenCookiePolicy: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  userId,
  onOpenPreferences,
  onOpenPrivacyPolicy,
  onOpenCookiePolicy,
}) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Only show if user has not yet given or customized consent
    const existing = getSavedConsent();
    if (!existing) {
      // Short delay so it slides in smoothly
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, []);

  if (!isVisible) return null;

  const handleAcceptAll = async () => {
    await saveConsent(
      {
        functional: true,
        analytics: true,
        marketing: true,
      },
      userId
    );
    setIsVisible(false);
  };

  const handleRejectNonEssential = async () => {
    await saveConsent(
      {
        functional: false,
        analytics: false,
        marketing: false,
      },
      userId
    );
    setIsVisible(false);
  };

  return (
    <aside
      aria-label="Cookie consent banner"
      role="region"
      className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-xl z-50 animate-panel-in"
    >
      <div className="p-4 sm:p-5 rounded-[24px] bg-[#FAF9F6] text-[#0F1115] border-2 border-black/15 shadow-2xl space-y-3.5 backdrop-blur-md">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FDE09B] border border-black/10 flex items-center justify-center shrink-0 mt-0.5 p-1">
            <img src="/assets/3d/shield-3d.png" alt="Privacy Shield" className="w-full h-full object-contain" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-serif font-black text-sm text-[#0F1115]">
                Your Privacy Choices on PrinRox
              </h4>
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="text-neutral-500 hover:text-black cursor-pointer p-0.5"
                title="Dismiss and keep strictly essential cookies"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              We use strictly essential cookies for secure login and print order dispatch. You can optionally allow functional and analytics cookies, or reject all non-essential cookies with one click.
            </p>

            <div className="flex items-center gap-3 text-[11px] pt-0.5">
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="text-neutral-700 hover:text-[#D93200] font-semibold underline cursor-pointer"
              >
                Privacy Policy
              </button>
              <span className="text-neutral-300">&bull;</span>
              <button
                type="button"
                onClick={onOpenCookiePolicy}
                className="text-neutral-700 hover:text-[#D93200] font-semibold underline cursor-pointer"
              >
                Cookie Policy
              </button>
            </div>
          </div>
        </div>

        {/* Action Buttons: Accept All, Reject Non-Essential (Equally prominent), Customize */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-black/10">
          <button
            type="button"
            onClick={onOpenPreferences}
            className="px-3.5 py-2 rounded-full border border-black/20 bg-white hover:border-black text-[#0F1115] text-xs font-sans font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-neutral-600" />
            <span>Customize</span>
          </button>

          <button
            type="button"
            onClick={handleRejectNonEssential}
            className="px-4 py-2 rounded-full bg-white hover:bg-neutral-100 border border-black/30 text-[#0F1115] text-xs font-sans font-semibold transition-colors cursor-pointer"
          >
            Reject Non-Essential
          </button>

          <button
            type="button"
            onClick={handleAcceptAll}
            className="px-4 py-2 rounded-full bg-[#D93200] hover:bg-black text-white text-xs font-sans font-semibold transition-colors cursor-pointer shadow-sm flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Accept All</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
