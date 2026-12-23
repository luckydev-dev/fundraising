import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Medal,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CampaignSettings, DonationRecord } from '../types/donation';
import { FIRST_DONOR_PROOF_IMAGE, formatInr } from '../utils/journeyMath';
import { VOICE_SCRIPTS } from '../utils/voiceNarrator';
import { CrownFirstIcon, DiyaFlameIcon, TrophyRayIcon } from './AnimatedIcons';
import { VoiceButton } from './VoiceButton';

interface LeaderboardSectionProps {
  settings: CampaignSettings;
  firstDonor: DonationRecord;
  topDonor: DonationRecord | null;
  hasNewTopDonor: boolean;
  leaderboard: DonationRecord[];
  pendingCount: number;
}

type SortMode = 'top' | 'latest';

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-gradient-to-b from-[#F7DC94] to-[#D99B29] text-[#0B0B0E] shadow-[0_0_16px_-3px_rgba(229,169,60,0.65)]';
  }
  if (rank === 2) {
    return 'bg-gradient-to-b from-[#E5E7EB] to-[#9CA3AF] text-[#0B0B0E]';
  }
  if (rank === 3) {
    return 'bg-gradient-to-b from-[#E5B890] to-[#B07346] text-[#0B0B0E]';
  }
  return 'bg-white/[0.06] text-[#9E9DA6] border border-white/[0.08]';
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  settings,
  firstDonor,
  topDonor,
  hasNewTopDonor,
  leaderboard,
  pendingCount,
}) => {
  const [showProof, setShowProof] = useState(false);
  const [proofFailed, setProofFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('top');

  const totalConfirmedAmount = useMemo(
    () => Math.round(leaderboard.reduce((sum, d) => sum + d.amount, 0) * 100) / 100,
    [leaderboard]
  );
  const highestAmount = useMemo(
    () => leaderboard.reduce((m, d) => Math.max(m, d.amount), 0),
    [leaderboard]
  );
  const maxAmount = Math.max(highestAmount, 1);

  const rankedMap = useMemo(() => {
    const map = new Map<string, number>();
    leaderboard.forEach((d, idx) => map.set(d.id, idx + 1));
    return map;
  }, [leaderboard]);

  const displayedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = leaderboard
      .map((donor) => ({ donor, rank: rankedMap.get(donor.id) || 1 }))
      .filter(({ donor }) => {
        if (!q) return true;
        return donor.donorName.toLowerCase().includes(q) || donor.message.toLowerCase().includes(q);
      });

    if (sortMode === 'latest') {
      return [...base].sort((a, b) => {
        if (b.donor.dayNumber !== a.donor.dayNumber) return b.donor.dayNumber - a.donor.dayNumber;
        const aSec = (a.donor.createdAt as { seconds?: number } | null)?.seconds ?? 0;
        const bSec = (b.donor.createdAt as { seconds?: number } | null)?.seconds ?? 0;
        return bSec - aSec;
      });
    }
    return base;
  }, [leaderboard, rankedMap, query, sortMode]);

  const podiumTop3 = leaderboard.length >= 2 ? leaderboard.slice(0, 3) : [];
  const proofSrc = firstDonor.proofImageUrl || FIRST_DONOR_PROOF_IMAGE;

  return (
    <section id="leaderboard" aria-labelledby="leaderboard-heading" className="flex flex-col gap-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-medium text-[#E5A93C] mb-0.5 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-[#E5A93C]" />
            <span>Community Honor Wall · Live Verified</span>
          </p>
          <h2
            id="leaderboard-heading"
            className="text-xl sm:text-2xl font-semibold text-[#F5F4F0] tracking-tight flex items-center gap-2"
          >
            <TrophyRayIcon className="text-[#E5A93C] shrink-0" size={22} />
            <span>Supporters Leaderboard</span>
          </h2>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-[#A2A1AA] tabular-nums">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] text-[#E4E3DD]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" aria-hidden="true" />
            {leaderboard.length} verified
          </span>
          {pendingCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-[#E5A93C]/12 border border-[#E5A93C]/30 text-[#F2CA79]">
              {pendingCount} pending
            </span>
          )}
        </div>
      </div>

      {/* Ultra-Compact First Donor Tribute Ribbon (Vikrant Rajendra Sonawane) */}
      <article
        aria-label="First Donor Tribute"
        data-testid="first-donor-card"
        className={`relative overflow-hidden rounded-xl bg-[#131317] border ${
          hasNewTopDonor ? 'border-[#C2185B]/45' : 'border-[#E5A93C]/35 surface-sheen-gold'
        }`}
      >
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-[#E5A93C]/65 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_48%_100%_at_95%_50%,rgba(194,24,91,0.13),transparent_70%)]"
        />

        <div className="relative px-3.5 py-2.5 sm:px-4 sm:py-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            {/* Top/Left: compact avatar + full name + mobile amount */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-[#C2185B] text-white flex items-center justify-center text-xs font-semibold shrink-0 ring-1 ring-[#E5A93C]/55"
              >
                {firstDonor.donorName.trim().charAt(0).toUpperCase() || 'V'}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between sm:justify-start gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#F5F4F0] truncate">
                    {firstDonor.donorName}
                  </span>
                  <span className="sm:hidden inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#4ADE80] tabular-nums whitespace-nowrap shrink-0">
                    + {formatInr(firstDonor.amount)}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-medium text-[#F2CA79] whitespace-nowrap shrink-0">
                    <CrownFirstIcon className="text-[#E5A93C] shrink-0" size={11} />
                    <span>First Donor</span>
                  </span>
                  <span className="hidden md:inline text-[#5E5D66] text-[10.5px]" aria-hidden="true">·</span>
                  <span className="hidden md:inline text-[10.5px] text-[#9A99A3] whitespace-nowrap">
                    {firstDonor.dateLabel || '21 December'}
                  </span>
                </div>
                <p
                  title={settings.firstDonorNote}
                  className="hidden sm:block text-[11px] text-[#9A99A3] truncate leading-snug"
                >
                  {settings.firstDonorNote}
                </p>
                <div className="flex sm:hidden items-center gap-1.5 text-[10.5px] text-[#F2CA79] mt-0.5">
                  <CrownFirstIcon className="text-[#E5A93C] shrink-0" size={11} />
                  <span>First Donor</span>
                  <span className="text-[#5E5D66]" aria-hidden="true">·</span>
                  <span className="text-[#9A99A3]">{firstDonor.dateLabel || '21 December'}</span>
                </div>
              </div>
            </div>

            {/* Bottom/Right: desktop amount + compact Tribute & Proof actions */}
            <div className="flex items-center justify-end sm:justify-end gap-2 sm:gap-2.5 shrink-0 pl-10 sm:pl-0">
              <span className="hidden sm:inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#4ADE80] tabular-nums whitespace-nowrap">
                <DiyaFlameIcon className="text-[#E5A93C] shrink-0" size={12} />
                + {formatInr(firstDonor.amount)}
              </span>

              <VoiceButton
                compact
                label="Tribute"
                track={{
                  id: 'first-donor-tribute',
                  label: 'first donor tribute',
                  text: VOICE_SCRIPTS.firstDonor(firstDonor.donorName, firstDonor.amount),
                }}
              />

              {settings.showFirstDonorProof && (
                <button
                  type="button"
                  onClick={() => setShowProof((v) => !v)}
                  aria-expanded={showProof}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[11px] font-medium text-[#D0CFD7] hover:text-[#E5A93C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3 h-3 text-[#E5A93C]" />
                  <span>{showProof ? 'Hide' : 'Proof'}</span>
                  {showProof ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              )}
            </div>
          </div>

          {settings.showFirstDonorProof && showProof && (
            <div className="mt-2.5 pt-2.5 border-t border-white/[0.08] animate-reveal">
              <div className="rounded-lg overflow-hidden border border-white/[0.1] bg-[#0B0B0E] max-w-xs">
                {!proofFailed ? (
                  <img
                    src={proofSrc}
                    alt={`${firstDonor.donorName} + ₹${firstDonor.amount} payment proof from ${firstDonor.dateLabel}`}
                    referrerPolicy="no-referrer"
                    onError={() => setProofFailed(true)}
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-[#C2185B] text-white flex items-center justify-center text-xs font-medium shrink-0">
                        V
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F5F4F0] truncate">{firstDonor.donorName}</div>
                        <div className="text-[10.5px] text-[#A2A1AA]">{firstDonor.dateLabel}</div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#4ADE80] shrink-0">
                      + {formatInr(firstDonor.amount)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </article>

      {/* Engaging Live Summary Metrics Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-[#131317]/90 border border-white/[0.08] px-3.5 py-3 sm:px-4">
          <p className="text-[10.5px] sm:text-[11px] text-[#8E8D96]">Wall Total</p>
          <p className="font-mono text-base sm:text-lg font-semibold text-[#4ADE80] tabular-nums mt-0.5 truncate">
            {formatInr(totalConfirmedAmount)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#131317]/90 border border-white/[0.08] px-3.5 py-3 sm:px-4">
          <p className="text-[10.5px] sm:text-[11px] text-[#8E8D96]">#1 Top Support</p>
          <p className="font-mono text-base sm:text-lg font-semibold text-[#F2CA79] tabular-nums mt-0.5 truncate">
            {highestAmount > 0 ? formatInr(highestAmount) : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[#131317]/90 border border-white/[0.08] px-3.5 py-3 sm:px-4">
          <p className="text-[10.5px] sm:text-[11px] text-[#8E8D96] flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#E5A93C] shrink-0" />
            <span className="truncate">Beat #1 With</span>
          </p>
          <p className="font-mono text-base sm:text-lg font-semibold text-[#F5F4F0] tabular-nums mt-0.5 truncate">
            {formatInr(Math.floor(highestAmount) + 1)}+
          </p>
        </div>
      </div>

      {/* Live #1 Leader Spotlight (when overtaken) OR Engaging Top-3 Podium */}
      {hasNewTopDonor && topDonor && podiumTop3.length < 2 && (
        <article
          aria-label="Current Top Supporter"
          data-testid="top-supporter-card"
          className="relative overflow-hidden rounded-2xl liquid-glass-card border-[#E5A93C]/45 px-4 py-3.5 flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-full bg-[#E5A93C]/22 text-[#F2CA79] ring-1 ring-[#E5A93C]/60 flex items-center justify-center text-base font-semibold shrink-0">
            {topDonor.donorName.trim().charAt(0).toUpperCase() || 'T'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-[#F2CA79] inline-flex items-center gap-1">
              <TrophyRayIcon size={12} />
              <span>#1 Top Supporter · Day {topDonor.dayNumber}</span>
            </p>
            <h3 className="text-sm sm:text-base font-semibold text-[#F5F4F0] truncate">
              {topDonor.donorName}
            </h3>
          </div>
          <span className="font-mono text-base sm:text-lg font-semibold text-[#4ADE80] tabular-nums whitespace-nowrap">
            + {formatInr(topDonor.amount)}
          </span>
        </article>
      )}

      {podiumTop3.length >= 2 && (
        <div
          aria-label="Top Supporters Podium"
          data-testid="top-supporter-card"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 items-end"
        >
          {[
            podiumTop3[1] ? { donor: podiumTop3[1], rank: 2 } : null,
            { donor: podiumTop3[0], rank: 1 },
            podiumTop3[2] ? { donor: podiumTop3[2], rank: 3 } : null,
          ]
            .filter((x): x is { donor: DonationRecord; rank: number } => Boolean(x))
            .map(({ donor, rank }) => {
              const isGold = rank === 1;
              return (
                <div
                  key={donor.id}
                  className={`relative overflow-hidden rounded-2xl border p-3.5 sm:p-4 text-center flex flex-col items-center gap-1.5 transition-transform hover:-translate-y-0.5 ${
                    isGold
                      ? 'liquid-glass-card border-[#E5A93C]/50 order-1 sm:order-2 sm:py-5 shadow-[0_14px_40px_-18px_rgba(229,169,60,0.45)]'
                      : rank === 2
                        ? 'bg-[#131317]/95 border-white/[0.12] order-2 sm:order-1'
                        : 'bg-[#131317]/95 border-[#CD9B73]/30 order-3'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-bold ${getRankBadgeClass(rank)}`}>
                    {rank}
                  </span>
                  <div
                    aria-hidden="true"
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold mt-0.5 ${
                      donor.isFirstDonor
                        ? 'bg-[#C2185B] text-white'
                        : isGold
                          ? 'bg-[#E5A93C]/24 text-[#F2CA79] ring-1 ring-[#E5A93C]/60'
                          : 'bg-white/[0.08] text-[#F4F3EF]'
                    }`}
                  >
                    {donor.donorName.trim().charAt(0).toUpperCase() || 'S'}
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-[#F5F4F0] truncate max-w-full">
                    {donor.donorName}
                  </p>
                  <p className="font-mono text-sm sm:text-base font-semibold text-[#4ADE80] tabular-nums">
                    + {formatInr(donor.amount)}
                  </p>
                  <span className="text-[10.5px] text-[#9E9DA6] inline-flex items-center gap-1">
                    {isGold ? <TrophyRayIcon size={11} className="text-[#E5A93C]" /> : <Medal className="w-3 h-3 text-[#9E9DA6]" />}
                    <span>{isGold ? '#1 Champion' : `Rank #${rank}`} · Day {donor.dayNumber}</span>
                  </span>
                </div>
              );
            })}
        </div>
      )}

      {/* Main Ranked Honor Wall */}
      <div className="liquid-glass-card rounded-3xl overflow-hidden">
        {/* Controls Toolbar */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/35 border border-white/[0.08] self-start">
            {([
              { id: 'top', label: 'Top Ranked' },
              { id: 'latest', label: 'Recent' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSortMode(item.id)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                  sortMode === item.id
                    ? 'bg-white/[0.14] text-[#F5F4F0]'
                    : 'text-[#8E8D96] hover:text-[#E4E3DD]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {leaderboard.length > 2 && (
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#7A7983] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="leaderboard-search" className="sr-only">
                Supporter search karo
              </label>
              <input
                id="leaderboard-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Naam se dhundo..."
                className="w-full h-8 pl-8 pr-3 rounded-full bg-black/35 border border-white/[0.1] text-xs text-[#F5F4F0] placeholder:text-[#6E6D77] focus:outline-none focus:border-[#E5A93C]/70 transition-colors"
              />
            </div>
          )}
        </div>

        {/* Column Header */}
        <div className="hidden sm:grid grid-cols-[52px_1fr_140px_115px] gap-4 px-5 py-2.5 border-b border-white/[0.06] text-[11px] font-medium text-[#8C8B94]">
          <span>Rank</span>
          <span>Supporter & Share</span>
          <span>Day</span>
          <span className="text-right">Support</span>
        </div>

        <ul className="divide-y divide-white/[0.06]" data-testid="leaderboard-list">
          {displayedItems.length === 0 ? (
            <li className="px-6 py-8 text-center text-sm text-[#A2A1AA]">
              Is naam ka koi supporter nahi mila.
            </li>
          ) : (
            displayedItems.map(({ donor, rank }) => {
              const isVikrant = donor.isFirstDonor;
              const isTopLeader = rank === 1 && hasNewTopDonor;
              const initial = donor.donorName.trim().charAt(0).toUpperCase() || 'S';
              const sharePct = Math.max(5, Math.round((donor.amount / maxAmount) * 100));
              const totalSharePct = totalConfirmedAmount > 0
                ? Math.max(1, Math.round((donor.amount / totalConfirmedAmount) * 100))
                : 0;

              return (
                <li
                  key={donor.id}
                  className={`px-4 sm:px-5 py-3.5 grid grid-cols-[auto_1fr_auto] sm:grid-cols-[52px_1fr_140px_115px] items-center gap-3 sm:gap-4 transition-colors ${
                    isTopLeader
                      ? 'bg-[#E5A93C]/[0.055] hover:bg-[#E5A93C]/[0.09]'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-mono text-xs font-semibold tabular-nums ${getRankBadgeClass(rank)}`}
                  >
                    {rank}
                  </span>

                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-medium shrink-0 ${
                        isVikrant
                          ? 'bg-[#C2185B] text-white ring-1 ring-[#E5A93C]/45'
                          : rank === 1
                            ? 'bg-[#E5A93C]/22 text-[#F2CA79] ring-1 ring-[#E5A93C]/45'
                            : 'bg-white/[0.08] text-[#E4E3DD]'
                      }`}
                    >
                      {initial}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-medium text-[#F5F4F0] truncate">
                          {donor.donorName}
                        </span>
                        {isTopLeader && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#F2CA79]">
                            <TrophyRayIcon size={11} />
                            <span>#1 Leader</span>
                          </span>
                        )}
                        {isVikrant && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#F2CA79]">
                            <CrownFirstIcon size={11} />
                            <span>First Donor</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#94939D] truncate">
                        {donor.message ? `“${donor.message}”` : donor.dateLabel || `Day ${donor.dayNumber}`}
                        <span className="sm:hidden"> · Day {donor.dayNumber}</span>
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 max-w-[200px]" aria-hidden="true">
                        <div className="flex-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isVikrant ? 'bg-gradient-to-r from-[#C2185B] to-[#E5A93C]' : rank === 1 ? 'bg-gradient-to-r from-[#C88B22] to-[#F2CA79]' : 'bg-[#4ADE80]/80'
                            }`}
                            style={{ width: `${sharePct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-[#7E7D87] tabular-nums">
                          {totalSharePct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block text-xs text-[#A2A1AA] tabular-nums whitespace-nowrap">
                    <p>Day {donor.dayNumber}</p>
                    {donor.dateLabel && (
                      <p className="text-[11px] text-[#7A7983]">{donor.dateLabel}</p>
                    )}
                  </div>

                  <div className="text-right font-mono text-sm sm:text-base font-semibold text-[#4ADE80] tabular-nums whitespace-nowrap">
                    + {formatInr(donor.amount)}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        {leaderboard.length === 1 && (
          <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#E5A93C]/[0.07] via-transparent to-[#C2185B]/[0.06] border-t border-white/[0.08] text-xs text-[#C7C6CE] text-center">
            <p className="inline-flex items-center justify-center gap-1.5 flex-wrap">
              <TrophyRayIcon size={13} className="text-[#E5A93C] shrink-0 inline" />
              <span>
                <strong className="text-[#F2CA79] font-mono">{formatInr(firstDonor.amount + 1)}+</strong> support karke aap seedha <strong className="text-[#F2CA79]">#1 Champion</strong> aur podium par aa sakte ho!
              </span>
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
