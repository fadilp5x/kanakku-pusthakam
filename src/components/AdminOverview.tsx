import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronRight,
  HardHat,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  AlertCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useLanguage } from '../i18n/LanguageContext';
import { playFeedback } from '../utils/feedback';
import {
  cloudListAllSites,
  type AdminUserSiteSummary,
} from '../services/firebaseSync';

interface AdminOverviewProps {
  authUser: User | null;
  onSignInGoogle: () => void;
  onSelectSite: (site: AdminUserSiteSummary) => void;
  onLockAdmin: () => void;
  loadingSiteId: string | null;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  authUser,
  onSignInGoogle,
  onSelectSite,
  onLockAdmin,
  loadingSiteId,
}) => {
  const { t } = useLanguage();
  const [sites, setSites] = useState<AdminUserSiteSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadSites = useCallback(async () => {
    if (!authUser) {
      setSites([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await cloudListAllSites();
      setSites(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load user sites.';
      setError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'This Google account does not have Admin read permission in Firestore. Sign in with the Admin Google account.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    void loadSites();
  }, [loadSites]);

  const filteredSites = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) =>
        s.siteName.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q) ||
        s.ownerId.toLowerCase().includes(q)
    );
  }, [sites, search]);

  const totals = useMemo(() => {
    return sites.reduce(
      (acc, s) => {
        acc.users += 1;
        acc.workers += s.workerCount;
        acc.active += s.activeWorkerCount;
        return acc;
      },
      { users: 0, workers: 0, active: 0 }
    );
  }, [sites]);

  return (
    <section aria-label={t('adminTitle')} className="pb-12">
      {/* Liquid Glass Royal Blue Header */}
      <div className="glass-header rounded-b-[32px] px-4 pt-safe pb-6 text-white">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl glass-btn-amber text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold tracking-tight text-white truncate">
                  {t('adminTitle')}
                </h1>
                <p className="text-xs text-blue-100 truncate">{t('adminSubtitle')}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playFeedback('tap');
                  void loadSites();
                }}
                aria-label={t('refresh')}
                className="w-10 h-10 rounded-2xl glass-surface-blue text-white flex items-center justify-center active:scale-95 transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  playFeedback('tap');
                  onLockAdmin();
                }}
                className="h-10 px-3.5 rounded-2xl glass-btn glass-btn-light text-slate-900 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-blue-700" />
                {t('lockAdmin')}
              </button>
            </div>
          </div>

          {/* 3 Global Summary Glass Tiles */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl glass-surface-blue p-3 text-center">
              <div className="font-num text-2xl font-extrabold text-white">{totals.users}</div>
              <div className="text-[11px] font-bold text-blue-100 mt-0.5">{t('totalUsers')}</div>
            </div>
            <div className="rounded-2xl glass-surface-blue p-3 text-center">
              <div className="font-num text-2xl font-extrabold text-white">{totals.workers}</div>
              <div className="text-[11px] font-bold text-blue-100 mt-0.5">{t('totalWorkersAll')}</div>
            </div>
            <div className="rounded-2xl glass-btn-green p-3 text-center">
              <div className="font-num text-2xl font-extrabold text-white">{totals.active}</div>
              <div className="text-[11px] font-bold text-emerald-50 mt-0.5">{t('activeWorkersAll')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 mt-5 space-y-3.5">
        {!authUser ? (
          <div className="rounded-3xl glass-card p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl glass-btn-blue text-white mx-auto flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-800 max-w-sm mx-auto">
              {t('adminAuthRequired')}
            </p>
            <button
              type="button"
              onClick={() => {
                playFeedback('tap');
                onSignInGoogle();
              }}
              className="min-h-[48px] px-6 rounded-2xl glass-btn glass-btn-blue text-white text-sm font-extrabold inline-flex items-center gap-2"
            >
              {t('signInWithGoogle')}
            </button>
          </div>
        ) : (
          <>
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchUsers')}
                className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl glass-card text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            {error && (
              <div className="rounded-2xl bg-red-50/90 border border-red-200 p-4 flex items-start gap-3 text-red-800 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {loading && sites.length === 0 ? (
              <div className="rounded-3xl glass-card p-10 text-center text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" />
                <div className="text-xs font-bold">Loading user accounts...</div>
              </div>
            ) : filteredSites.length === 0 ? (
              <div className="rounded-3xl glass-card p-8 text-center text-slate-600 text-sm font-semibold">
                {t('noSitesFound')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredSites.map((site) => {
                  const isCurrent = authUser.uid === site.ownerId;
                  const isLoadingThis = loadingSiteId === site.ownerId;
                  const displayTitle = site.ownerName || site.ownerEmail || site.siteName;
                  const initials = displayTitle.trim().slice(0, 2).toUpperCase();
                  const lastActive =
                    site.updatedAtMs > 0
                      ? new Date(site.updatedAtMs).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—';

                  return (
                    <motion.article
                      key={site.ownerId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-3xl glass-card p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-2xl glass-btn-blue text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <h2 className="text-sm font-extrabold text-slate-950 truncate">
                              {displayTitle}
                              {isCurrent && (
                                <span className="ml-1.5 text-[10px] font-bold text-blue-700">
                                  (You)
                                </span>
                              )}
                            </h2>
                            <p className="text-xs text-slate-600 truncate">
                              {site.siteName}
                              {site.ownerEmail ? ` · ${site.ownerEmail}` : ''}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-btn-blue text-white font-num font-extrabold">
                            <HardHat className="w-3.5 h-3.5" />
                            {site.workerCount} {t('workersCount')}
                          </span>
                          <span className="inline-flex items-center px-2.5 py-1.5 rounded-xl glass-btn-green text-white font-num font-extrabold">
                            {site.activeWorkerCount} {t('activeWorkers')}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                          {lastActive}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(loadingSiteId)}
                        onClick={() => {
                          playFeedback('tap');
                          onSelectSite(site);
                        }}
                        className="w-full min-h-[46px] rounded-2xl glass-btn glass-btn-light text-blue-800 text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {isLoadingThis ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>{t('viewFullAccount')}</span>
                            <ChevronRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
