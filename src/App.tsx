import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Trophy } from 'lucide-react';
import {
  buildMilestones,
  buildShareMessage,
  calculateJourneyProgress,
  createDefaultSettings,
  formatInr,
  getLeaderboardHighlights,
  mergeDonationsWithFirstDonor,
} from './utils/journeyMath';
import {
  resolveAppRoute,
  resolveJourneyTabFromHash,
  type AppRoute,
  type JourneyTab,
} from './utils/routeUtils';
import {
  subscribeCampaignSettings,
  subscribeDonations,
  testConnection,
} from './lib/firebase';
import { VOICE_SCRIPTS } from './utils/voiceNarrator';
import type { CampaignSettings, DonationRecord } from './types/donation';
import {
  CalendarFlipIcon,
  DiyaFlameIcon,
  HeartPulseIcon,
  JourneyCompassIcon,
  TrendPaceIcon,
} from './components/AnimatedIcons';
import { DonateCard } from './components/DonateCard';
import { LeaderboardSection } from './components/LeaderboardSection';
import { ShareBar } from './components/ShareBar';
import { ThankYouOverlay } from './components/ThankYouOverlay';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminGate } from './components/AdminGate';
import { LiquidGlassTabs } from './components/LiquidGlassTabs';
import { VoiceButton } from './components/VoiceButton';

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => resolveAppRoute(window.location.pathname));
  const [activeTab, setActiveTab] = useState<JourneyTab>(() =>
    resolveJourneyTabFromHash(window.location.hash)
  );
  // Session token stays strictly in React memory (never persisted in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminAuthMode, setAdminAuthMode] = useState<'env' | 'db'>('db');

  const [settings, setSettings] = useState<CampaignSettings>(() => createDefaultSettings());
  const [rawDonations, setRawDonations] = useState<DonationRecord[]>([]);
  const [thankYou, setThankYou] = useState<{
    donorName: string;
    amount: number;
    referenceId: string;
  } | null>(null);
  const [todayTick, setTodayTick] = useState<number>(() => Date.now());

  // Sync SPA routing with browser back/forward buttons
  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveAppRoute(window.location.pathname));
      setActiveTab(resolveJourneyTabFromHash(window.location.hash));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Live midnight check so Day counter updates automatically if tab stays open
  useEffect(() => {
    const id = window.setInterval(() => setTodayTick(Date.now()), 60_000 * 15);
    return () => window.clearInterval(id);
  }, []);

  // Boot connection check & real-time Firestore listeners
  useEffect(() => {
    testConnection();
    const unsubSettings = subscribeCampaignSettings((next) => {
      setSettings(next);
    });
    const unsubDonations = subscribeDonations((items) => {
      setRawDonations(items);
    });
    return () => {
      unsubSettings();
      unsubDonations();
    };
  }, []);

  const donations = useMemo(
    () => mergeDonationsWithFirstDonor(rawDonations),
    [rawDonations]
  );

  const progress = useMemo(
    () => calculateJourneyProgress(settings, donations, new Date(todayTick)),
    [settings, donations, todayTick]
  );

  const milestones = useMemo(
    () => buildMilestones(progress.raisedAmount, progress.targetAmount),
    [progress.raisedAmount, progress.targetAmount]
  );

  const { sorted: leaderboard, firstDonor, topDonor, hasNewTopDonor } = useMemo(
    () => getLeaderboardHighlights(donations),
    [donations]
  );

  const pendingCount = useMemo(
    () => donations.filter((d) => d.status === 'pending').length,
    [donations]
  );

  const shareMessage = useMemo(
    () => buildShareMessage(settings.shareTemplate, progress),
    [settings.shareTemplate, progress]
  );

  const thankYouShareMessage = useMemo(
    () =>
      thankYou
        ? buildShareMessage(settings.shareTemplate, progress, {
            name: thankYou.donorName,
            amount: thankYou.amount,
          })
        : shareMessage,
    [settings.shareTemplate, progress, thankYou, shareMessage]
  );

  const navigateHome = (tab: JourneyTab = 'overview') => {
    const nextUrl = tab === 'overview' ? '/' : `/#${tab}`;
    if (window.location.pathname !== '/' || window.location.hash !== (tab === 'overview' ? '' : `#${tab}`)) {
      window.history.pushState({}, '', nextUrl);
    }
    setRoute('journey');
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: JourneyTab) => {
    setActiveTab(tab);
    const nextHash = tab === 'overview' ? '' : `#${tab}`;
    window.history.replaceState({}, '', `/${nextHash}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Hidden /admin route (no public button or link anywhere on the site)
  if (route === 'admin') {
    if (!adminToken) {
      return (
        <AdminGate
          onUnlock={(token, mode) => {
            setAdminToken(token);
            setAdminAuthMode(mode);
          }}
          onBack={() => navigateHome('overview')}
        />
      );
    }

    return (
      <div className="relative min-h-screen flex flex-col text-[#F4F3EF] overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 -top-28 h-[420px] flex justify-center -z-10"
        >
          <div className="w-[780px] h-full rounded-full bg-[radial-gradient(ellipse_at_center,rgba(229,169,60,0.12),rgba(194,24,91,0.04)_48%,transparent_72%)] blur-2xl ambient-hero-glow" />
        </div>

        <div className="flex-1">
          <AdminDashboard
            settings={settings}
            donations={donations}
            currentDay={progress.currentDay}
            adminToken={adminToken}
            authMode={adminAuthMode}
            onTokenRefresh={(nextToken) => setAdminToken(nextToken)}
            onLock={() => setAdminToken(null)}
            onBack={() => navigateHome('overview')}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col text-[#F4F3EF] overflow-x-clip">
      {/* Subtle drifting ambient horizon glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 -top-28 h-[440px] flex justify-center -z-10"
      >
        <div className="w-[820px] h-full rounded-full bg-[radial-gradient(ellipse_at_center,rgba(229,169,60,0.15),rgba(194,24,91,0.06)_48%,transparent_72%)] blur-2xl ambient-hero-glow" />
      </div>

      {/* Compact Sticky Liquid-Glass Header (NO Admin button or link anywhere) */}
      <header className="sticky top-0 z-40 pt-3 pb-2 px-4 sm:px-6 bg-gradient-to-b from-[#0B0B0E]/92 via-[#0B0B0E]/72 to-transparent">
        <div className="max-w-[1040px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4">
          <div className="w-full sm:w-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleSelectTab('overview')}
              className="text-base sm:text-[17px] font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              60 Din Ka Safar
            </button>

            <span className="sm:hidden font-mono text-[11px] font-medium text-[#E5A93C] tabular-nums">
              Day {progress.currentDay}/{progress.totalDays}
            </span>
          </div>

          <div className="w-full sm:flex-1 flex justify-center">
            <LiquidGlassTabs
              activeTab={activeTab}
              onChange={handleSelectTab}
              supporterCount={progress.supporterCount}
            />
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-[#E5A93C]">
            <CalendarFlipIcon className="text-[#E5A93C] shrink-0" size={16} />
            <span>Day {progress.currentDay}/{progress.totalDays}</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-6">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div
            id="panel-overview"
            role="tabpanel"
            aria-label="Journey overview"
            className="flex flex-col gap-6 animate-reveal"
          >
            <section className="max-w-[760px] w-full mx-auto flex flex-col gap-5">
              <div className="flex flex-col items-center text-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <span className="text-xs sm:text-[13px] font-medium text-[#E5A93C] font-mono tabular-nums">
                    Day {progress.currentDay} of {progress.totalDays}
                  </span>
                  <span className="text-[#5E5D66]" aria-hidden="true">·</span>
                  <span className="text-xs sm:text-[13px] text-[#A1A0A8]">
                    {progress.daysLeft} din baaki
                  </span>
                  <VoiceButton
                    compact
                    label="Suno"
                    track={{
                      id: 'hero-welcome',
                      label: 'journey welcome message',
                      text: VOICE_SCRIPTS.welcome(
                        progress.currentDay,
                        progress.totalDays,
                        progress.raisedAmount,
                        progress.targetAmount
                      ),
                    }}
                  />
                </div>

                <h1 className="text-3xl sm:text-5xl font-semibold leading-[1.06] tracking-tight text-[#F5F4F0]">
                  {settings.heroTitle}
                </h1>

                <p className="text-sm sm:text-base text-[#B5B4BC] leading-relaxed max-w-[54ch]">
                  {settings.heroSubtitle}
                </p>
              </div>

              {/* Clean Single-Surface Progress Card */}
              <div className="liquid-glass-card rounded-3xl overflow-hidden">
                <div className="p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#9A99A3] mb-0.5">Ab tak jama hua (verified)</p>
                      <div className="flex items-baseline gap-2">
                        <span
                          data-testid="raised-amount"
                          className="font-mono text-3xl sm:text-4xl font-semibold text-[#F5F4F0] tabular-nums"
                        >
                          {formatInr(progress.raisedAmount)}
                        </span>
                        <span className="font-mono text-xs sm:text-sm text-[#86858F] tabular-nums">
                          / {formatInr(progress.targetAmount)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xl sm:text-2xl font-semibold text-[#E5A93C] tabular-nums">
                      {progress.raisedPct}%
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div
                      role="progressbar"
                      aria-valuenow={progress.raisedPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Donation goal progress"
                      className="h-2.5 rounded-full bg-white/[0.08] overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C88B22] via-[#E5A93C] to-[#4ADE80] animate-progress-bar transition-all duration-500"
                        style={{ width: `${Math.max(progress.raisedAmount > 0 ? 1.8 : 0, progress.raisedPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-[#8E8D96] font-mono tabular-nums">
                      <span>Day {progress.currentDay}</span>
                      <div className="flex-1 h-1 rounded-full bg-white/[0.06] overflow-hidden" aria-hidden="true">
                        <div
                          className="h-full rounded-full bg-[#E5A93C]/55 transition-all duration-500"
                          style={{ width: `${progress.dayProgressPct}%` }}
                        />
                      </div>
                      <span>Day {progress.totalDays}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/[0.08]">
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-[#8E8D96] mb-0.5">
                        <TrendPaceIcon className="text-[#E5A93C] shrink-0" size={13} />
                        <span>Daily pace</span>
                      </div>
                      <p className="font-mono text-sm sm:text-base font-semibold text-[#F5F4F0] tabular-nums">
                        {formatInr(progress.dailyRequiredPace)}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-[#8E8D96] mb-0.5">
                        <JourneyCompassIcon className="text-[#E5A93C] shrink-0" size={13} />
                        <span>Baaki goal</span>
                      </div>
                      <p className="font-mono text-sm sm:text-base font-semibold text-[#F5F4F0] tabular-nums">
                        {formatInr(progress.remainingAmount)}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-[#8E8D96] mb-0.5">
                        <HeartPulseIcon className="text-[#F472B6] shrink-0" size={13} />
                        <span>Supporters</span>
                      </div>
                      <p className="font-mono text-sm sm:text-base font-semibold text-[#F5F4F0] tabular-nums">
                        {progress.supporterCount}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 pt-3 border-t border-white/[0.08]">
                    {milestones.map((ms) => (
                      <div key={ms.label} className="min-w-0">
                        <p className={`text-[11px] truncate ${ms.reached ? 'text-[#4ADE80]' : ms.isNext ? 'text-[#F2CA79]' : 'text-[#86858F]'}`}>
                          {ms.reached ? '✓ ' : ''}{ms.label}
                        </p>
                        <p className="font-mono text-xs font-semibold text-[#E4E3DD] tabular-nums">
                          {formatInr(ms.amount)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Quick CTA row switching tabs cleanly */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSelectTab('donate')}
                      className="flex-1 h-11 rounded-xl bg-gradient-to-b from-[#F2CA79] to-[#E5A93C] hover:from-[#F6D792] hover:to-[#EBB34E] text-[#0B0B0E] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-[0_10px_28px_-10px_rgba(229,169,60,0.65)] cursor-pointer"
                    >
                      <span>Abhi Support Bhejo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('leaderboard')}
                      className="sm:w-auto h-11 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-[#F4F3EF] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-[#E5A93C]" />
                      <span>Leaderboard ({progress.supporterCount})</span>
                    </button>
                  </div>
                </div>
              </div>

              <section
                aria-label="Share this journey"
                className="bg-[#131317]/80 border border-white/[0.08] rounded-2xl px-5 py-4"
              >
                <ShareBar message={shareMessage} />
              </section>
            </section>
          </div>
        )}

        {/* TAB 2: DONATE */}
        {activeTab === 'donate' && (
          <div
            id="panel-donate"
            role="tabpanel"
            aria-label="Donate via UPI"
            className="max-w-[520px] w-full mx-auto flex flex-col gap-5 animate-reveal"
          >
            <div className="text-center flex flex-col gap-1">
              <p className="text-xs font-medium text-[#E5A93C]">Zero Platform Fee · Direct UPI</p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#F5F4F0] tracking-tight">
                Safar ka hissa bano
              </h1>
              <p className="text-xs sm:text-sm text-[#A2A1AA]">
                Ab tak <strong className="text-[#F4F3EF] font-mono">{formatInr(progress.raisedAmount)}</strong> verified ho chuka hai · {formatInr(progress.remainingAmount)} baaki hai.
              </p>
            </div>

            <DonateCard
              settings={settings}
              currentDay={progress.currentDay}
              onDonationSubmitted={(payload) => setThankYou(payload)}
            />

            <div className="grid grid-cols-3 gap-3 text-center pt-1">
              <div className="px-2">
                <p className="text-[11px] font-medium text-[#F4F3EF]">1. Direct Pay</p>
                <p className="text-[11px] text-[#8E8D96] mt-0.5">Seedha UPI par</p>
              </div>
              <div className="px-2 border-x border-white/[0.07]">
                <p className="text-[11px] font-medium text-[#F4F3EF]">2. Save Ref ID</p>
                <p className="text-[11px] text-[#8E8D96] mt-0.5">Refresh safe QR</p>
              </div>
              <div className="px-2">
                <p className="text-[11px] font-medium text-[#F4F3EF]">3. Live Wall</p>
                <p className="text-[11px] text-[#8E8D96] mt-0.5">Verify hote hi live</p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <div
            id="panel-leaderboard"
            role="tabpanel"
            aria-label="Supporters leaderboard"
            className="flex flex-col gap-5 animate-reveal"
          >
            <LeaderboardSection
              settings={settings}
              firstDonor={firstDonor}
              topDonor={topDonor}
              hasNewTopDonor={hasNewTopDonor}
              leaderboard={leaderboard}
              pendingCount={pendingCount}
            />

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => handleSelectTab('donate')}
                className="h-10 px-5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-[#F2CA79] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Apna naam wall par add karo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: KAHANI */}
        {activeTab === 'story' && (
          <div
            id="panel-story"
            role="tabpanel"
            aria-label="Journey story"
            className="max-w-[820px] w-full mx-auto flex flex-col gap-6 animate-reveal"
          >
            <section className="liquid-glass-card rounded-3xl p-6 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-white/[0.08]">
                <div className="flex flex-col gap-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5A93C]">
                    <DiyaFlameIcon className="text-[#E5A93C] shrink-0" size={15} />
                    <span>Dil se baat</span>
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF] tracking-tight">
                    Ye safar kyun shuru kiya?
                  </h1>
                  <p className="text-xs text-[#8C8B94]">— {settings.creatorName}</p>
                </div>

                <VoiceButton
                  compact
                  label="Kahani suno"
                  track={{
                    id: 'story-narration',
                    label: 'journey story',
                    text: VOICE_SCRIPTS.story(settings.storyText),
                  }}
                />
              </div>

              <p className="text-sm sm:text-base text-[#D4D3CE] leading-relaxed">
                {settings.storyText}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-white/[0.08]">
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#F4F3EF] mb-1">01. Direct UPI</p>
                  <p className="text-xs text-[#9B9AA3] leading-relaxed">
                    Koi platform cut nahi — support seedha mere UPI account mein pahunchta hai.
                  </p>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#F4F3EF] mb-1">02. Manual Verify</p>
                  <p className="text-xs text-[#9B9AA3] leading-relaxed">
                    Ref ID verify karke hi live total aur leaderboard update hota hai.
                  </p>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#F4F3EF] mb-1">03. Har Din Update</p>
                  <p className="text-xs text-[#9B9AA3] leading-relaxed">
                    Start date ke hisaab se day counter roz khud update hota hai Day 60 tak.
                  </p>
                </div>
              </div>
            </section>

            <section
              aria-label="Share this journey"
              className="bg-[#131317]/80 border border-white/[0.08] rounded-2xl px-5 py-4"
            >
              <ShareBar message={shareMessage} />
            </section>
          </div>
        )}
      </main>

      {/* Quiet Compact Footer (NO Admin button or link anywhere) */}
      <footer className="mt-6 border-t border-[#1E1E26] bg-[#09090C]/90">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#8C8B94]">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#E4E3DD]">60 Din Ka Safar</span>
            <span aria-hidden="true">·</span>
            <span>Day {progress.currentDay} of {progress.totalDays}</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleSelectTab('donate')}
              className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
            >
              Support
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('leaderboard')}
              className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('story')}
              className="hover:text-[#F4F3EF] transition-colors cursor-pointer"
            >
              Kahani
            </button>
          </div>
        </div>
      </footer>

      {/* Special Thank You Celebration Overlay */}
      {thankYou && (
        <ThankYouOverlay
          donorName={thankYou.donorName}
          amount={thankYou.amount}
          referenceId={thankYou.referenceId}
          note={settings.thankYouNote}
          shareMessage={thankYouShareMessage}
          onClose={() => setThankYou(null)}
        />
      )}
    </div>
  );
}
