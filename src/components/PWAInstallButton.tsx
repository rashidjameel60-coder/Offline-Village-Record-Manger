import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { LangCode } from '../lib/i18n';

interface PWAInstallButtonProps {
  lang: LangCode;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#14532D] px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#166534]"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        {lang === 'ur' ? 'آف لائن ایپ انسٹال کریں' : 'Install Offline App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-700/30 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          {lang === 'ur' ? 'فون پر انسٹال' : 'Install on iOS'}
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  {lang === 'ur' ? 'آف لائن ایپ انسٹال کرنے کا طریقہ' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                {lang === 'ur' ? (
                  <>
                    1. سفاری کے نیچے <strong>Share</strong> بٹن دبائیں۔
                    <br />
                    2. نیچے جا کر <strong>Add to Home Screen</strong> منتخب کریں۔
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari toolbar.
                    <br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-md bg-slate-100 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200"
              >
                {lang === 'ur' ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
