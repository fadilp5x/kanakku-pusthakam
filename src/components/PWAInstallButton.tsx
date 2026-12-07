import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 active:scale-[0.98] transition whitespace-nowrap shadow-sm"
      >
        <Download className="w-4 h-4 shrink-0" />
        Install Kanakpustakam
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-white px-4 py-3 text-sm font-bold text-slate-900 hover:bg-blue-50 active:scale-[0.98] transition whitespace-nowrap"
      >
        <Smartphone className="w-4 h-4 shrink-0 text-blue-600" />
        {isIOS ? 'Install on iPhone Home Screen' : 'Add App to Home Screen'}
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl pb-safe">
            <div className="flex items-center justify-between mb-4">
              <h3 id="ios-install-title" className="text-lg font-bold text-slate-950">
                Add Kanakpustakam to iPhone
              </h3>
              <button
                type="button"
                aria-label="Close install guide"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <li className="flex items-start gap-3">
                <span className="font-num font-bold text-slate-900 mt-0.5">1.</span>
                <span>
                  Open this page in <strong>Safari</strong> and tap the{' '}
                  <Share className="inline w-4 h-4 text-blue-700 -mt-0.5 mx-0.5" />{' '}
                  <strong>Share</strong> button at the bottom of the screen.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-num font-bold text-slate-900 mt-0.5">2.</span>
                <span>
                  Scroll down and tap{' '}
                  <PlusSquare className="inline w-4 h-4 text-slate-800 -mt-0.5 mx-0.5" />{' '}
                  <strong>Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-num font-bold text-slate-900 mt-0.5">3.</span>
                <span>
                  Tap <strong>Add</strong> in the top-right corner. Kanakpustakam will open full-screen like a native app and work offline.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-2xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
