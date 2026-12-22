import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowRight, Check, Copy, ExternalLink, RotateCcw, X } from 'lucide-react';
import type { CampaignSettings, PendingQrSession } from '../types/donation';
import {
  QR_SESSION_TTL_MS,
  buildUpiAppLinks,
  buildUpiDeepLink,
  clearPendingQrFromStorage,
  formatCountdown,
  formatInr,
  generateOrderId,
  loadPendingQrFromStorage,
  savePendingQrToStorage,
  validateAmount,
  validateSubmission,
} from '../utils/journeyMath';
import { submitDonation } from '../lib/firebase';
import { VOICE_SCRIPTS } from '../utils/voiceNarrator';
import { unlockCelebrationAudio } from '../utils/celebrationSound';
import { CheckSealIcon, QrScanIcon, RupeeSparkIcon } from './AnimatedIcons';
import { VoiceButton } from './VoiceButton';

interface DonateCardProps {
  settings: CampaignSettings;
  currentDay: number;
  onDonationSubmitted: (payload: { donorName: string; amount: number; referenceId: string }) => void;
}

export const DonateCard: React.FC<DonateCardProps> = ({
  settings,
  currentDay,
  onDonationSubmitted,
}) => {
  const [amountInput, setAmountInput] = useState<string>('101');
  const [amountError, setAmountError] = useState<string>('');
  const [session, setSession] = useState<PendingQrSession | null>(() => loadPendingQrFromStorage());
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'' | 'upi' | 'order'>('');
  const [submitError, setSubmitError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Tick countdown clock once per second only when QR session is active
  useEffect(() => {
    if (!session) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session?.orderId]);

  // Generate crisp pure vector SVG QR whenever session URI changes
  useEffect(() => {
    let active = true;
    if (!session?.upiUri) {
      setQrSvg('');
      return;
    }
    QRCode.toString(session.upiUri, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B0B0E',
        light: '#FFFFFF',
      },
    })
      .then((svgString) => {
        if (active) setQrSvg(svgString);
      })
      .catch(() => {
        if (active) setQrSvg('');
      });
    return () => {
      active = false;
    };
  }, [session?.upiUri]);

  const remainingMs = session ? Math.max(0, session.expiresAtMs - nowMs) : 0;
  const isExpired = Boolean(session && remainingMs === 0);
  const timerPct = session ? Math.min(100, Math.max(0, (remainingMs / QR_SESSION_TTL_MS) * 100)) : 0;
  const appLinks = useMemo(
    () => (session ? buildUpiAppLinks(session.upiUri) : null),
    [session?.upiUri]
  );

  // Persist typed Ref ID, Name, and Message to localStorage so refresh loses nothing
  const updateSessionDraft = (patch: Partial<PendingQrSession>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      savePendingQrToStorage(next);
      return next;
    });
  };

  const createFreshSession = (amount: number) => {
    const orderId = generateOrderId(currentDay);
    const note = `${settings.upiNote} ${orderId}`.slice(0, 60);
    const upiUri = buildUpiDeepLink({
      upiId: settings.upiId,
      payeeName: settings.payeeName,
      amount,
      note,
      orderId,
    });
    const nextSession: PendingQrSession = {
      orderId,
      amount,
      upiId: settings.upiId,
      payeeName: settings.payeeName,
      note,
      upiUri,
      createdAtIso: new Date().toISOString(),
      expiresAtMs: Date.now() + QR_SESSION_TTL_MS,
      referenceId: session?.referenceId ?? '',
      donorName: session?.donorName ?? '',
      message: session?.message ?? '',
    };
    savePendingQrToStorage(nextSession);
    setSession(nextSession);
    setNowMs(Date.now());
  };

  const handleGenerateQr = (e?: React.FormEvent) => {
    e?.preventDefault();
    setAmountError('');
    setSubmitError('');

    const check = validateAmount(amountInput);
    if (!check.ok) {
      setAmountError(check.error ?? 'Amount check karo.');
      return;
    }
    createFreshSession(check.value);
  };

  const handleCancelQr = () => {
    clearPendingQrFromStorage();
    setSession(null);
    setQrSvg('');
    setSubmitError('');
  };

  const handleCopy = async (kind: 'upi' | 'order', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setCopiedKey('');
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSubmitError('');

    const check = validateSubmission({
      donorName: session.donorName,
      referenceId: session.referenceId,
      message: session.message,
      amount: session.amount,
    });
    if (!check.ok) {
      setSubmitError(check.error ?? 'Details check karke dubara submit karo.');
      return;
    }

    unlockCelebrationAudio();
    setIsSubmitting(true);
    try {
      await submitDonation({
        donorName: session.donorName,
        amount: session.amount,
        referenceId: session.referenceId,
        orderId: session.orderId,
        message: session.message,
        dayNumber: currentDay,
      });

      const submittedPayload = {
        donorName: session.donorName.trim(),
        amount: session.amount,
        referenceId: session.referenceId.trim(),
      };

      clearPendingQrFromStorage();
      setSession(null);
      setQrSvg('');
      onDonationSubmitted(submittedPayload);
    } catch (err) {
      setSubmitError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Save karne mein dikkat aayi. Ek baar internet check karke dubara try karo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const qrSvgDataUri = useMemo(() => {
    if (!qrSvg) return '';
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`;
  }, [qrSvg]);

  const circumference = 2 * Math.PI * 9;
  const strokeDashoffset = circumference * (1 - timerPct / 100);

  return (
    <section
      id="donate"
      aria-labelledby="donate-heading"
      className="bg-[#131317] border border-[#25252D] surface-sheen rounded-2xl overflow-hidden flex flex-col"
    >
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-[#E5A93C]/60 to-transparent"
      />

      <div className="p-5 sm:p-6">
        {!session ? (
          <form onSubmit={handleGenerateQr} className="flex flex-col gap-4" noValidate>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#E5A93C] mb-0.5">
                  Direct UPI · 0% platform fee
                </p>
                <h2 id="donate-heading" className="text-xl font-semibold text-[#F5F4F0] tracking-tight">
                  Apna support bhejo
                </h2>
              </div>
              <RupeeSparkIcon className="text-[#E5A93C] shrink-0 mt-0.5" size={24} />
            </div>

            <div>
              <label htmlFor="donate-amount-input" className="block text-xs text-[#B4B3BC] mb-1.5">
                Kitna support dena chahte ho? (₹)
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-mono text-[#E5A93C]"
                >
                  ₹
                </span>
                <input
                  id="donate-amount-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step="1"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (amountError) setAmountError('');
                  }}
                  placeholder="101"
                  className="w-full h-12 pl-9 pr-4 rounded-xl bg-[#0B0B0E] border border-[#2C2C36] text-[#F5F4F0] font-mono text-xl font-semibold tabular-nums placeholder:text-[#56555E] focus:outline-none focus:border-[#E5A93C] focus:ring-2 focus:ring-[#E5A93C]/20 transition-colors"
                />
              </div>
              {amountError && (
                <p role="alert" className="mt-1.5 text-xs text-[#F87171]">
                  {amountError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Quick donation amounts">
              {settings.quickAmounts.slice(0, 5).map((amt) => {
                const active = Number(amountInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountInput(String(amt));
                      setAmountError('');
                    }}
                    className={`h-9 rounded-lg text-xs font-mono tabular-nums transition-all whitespace-nowrap cursor-pointer border active:scale-[0.97] ${
                      active
                        ? 'bg-[#E5A93C]/18 border-[#E5A93C]/75 text-[#F7D794]'
                        : 'bg-[#1A1A20] border-[#292932] text-[#C8C7CF] hover:border-[#494855] hover:text-[#F5F4F0]'
                    }`}
                  >
                    ₹{amt}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#E5A93C] hover:bg-[#F2CA79] active:scale-[0.99] text-[#0B0B0E] font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Donate via UPI</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-3 border-t border-[#212129] flex items-center justify-between gap-2 text-xs text-[#9B9AA3]">
              <span className="min-w-0 truncate">
                UPI: <span className="font-mono text-[#E4E3DD]">{settings.upiId}</span>
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <VoiceButton
                  compact
                  label="Guide"
                  track={{
                    id: 'donate-guide',
                    label: 'payment guide',
                    text: VOICE_SCRIPTS.donateGuide(amountInput || '101'),
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleCopy('upi', settings.upiId)}
                  className="inline-flex items-center gap-1 text-[#E5A93C] hover:text-[#F2CA79] transition-colors whitespace-nowrap cursor-pointer"
                  aria-label="Copy UPI ID"
                >
                  {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'upi' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4 animate-reveal" data-testid="active-qr-panel">
            {/* Compact Active QR Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#E5A93C]">Step 1 · Scan & Pay</p>
                <h2 id="donate-heading" className="text-lg font-semibold text-[#F5F4F0] tracking-tight tabular-nums">
                  {formatInr(session.amount)} pay karo
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  className="inline-flex items-center gap-1 text-xs font-mono tabular-nums"
                  title="QR session timer"
                >
                  <svg width="22" height="22" viewBox="0 0 22 22" className="-rotate-90" aria-hidden="true">
                    <circle cx="11" cy="11" r="9" fill="none" stroke="#25252D" strokeWidth="2" />
                    <circle
                      cx="11"
                      cy="11"
                      r="9"
                      fill="none"
                      stroke={isExpired ? '#F87171' : '#E5A93C'}
                      strokeWidth="2"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className={isExpired ? 'text-[#F87171]' : 'text-[#F2CA79]'}>
                    {isExpired ? 'Expired' : formatCountdown(remainingMs)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCancelQr}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A1A20] border border-[#2A2A33] text-xs text-[#C7C6CE] hover:text-[#F5F4F0] hover:border-[#494855] transition-colors whitespace-nowrap cursor-pointer"
                  aria-label="Cancel QR code"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>

            {/* Clean Side-by-Side QR & Quick Pay (compact, no nested boxes) */}
            <div className="flex flex-col sm:flex-row items-center gap-4 py-3 border-y border-[#212129]">
              <div className="relative p-2 rounded-xl bg-white shrink-0 shadow-md">
                <div className="relative w-[132px] h-[132px] sm:w-[124px] sm:h-[124px] overflow-hidden rounded-md flex items-center justify-center youpi-svg-qr">
                  {qrSvgDataUri ? (
                    <img
                      src={qrSvgDataUri}
                      alt={`UPI QR code for ${formatInr(session.amount)} to ${session.upiId}`}
                      className={`w-full h-full object-contain transition-opacity ${isExpired ? 'opacity-25' : 'opacity-100'}`}
                    />
                  ) : (
                    <QrScanIcon className="text-[#0B0B0E]" size={40} />
                  )}

                  {!isExpired && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-1 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#E5A93C] to-transparent qr-live-sweep"
                    />
                  )}

                  {isExpired && (
                    <button
                      type="button"
                      onClick={() => createFreshSession(session.amount)}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/90 text-[#0B0B0E] text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Naya QR</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0 w-full flex flex-col items-center sm:items-start gap-2.5 text-center sm:text-left">
                <div className="min-w-0 w-full">
                  <p className="text-sm font-medium text-[#F5F4F0] truncate">{session.payeeName}</p>
                  <div className="mt-0.5 flex items-center justify-center sm:justify-start gap-2 text-xs text-[#A2A1AA]">
                    <span className="font-mono truncate">{session.upiId}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('upi', session.upiId)}
                      className="text-[#E5A93C] hover:text-[#F2CA79] shrink-0 cursor-pointer"
                      aria-label="Copy UPI ID"
                    >
                      {copiedKey === 'upi' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="mt-0.5 flex items-center justify-center sm:justify-start gap-2 text-[11px] text-[#7F7E88]">
                    <span className="font-mono truncate">Ref: {session.orderId}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('order', session.orderId)}
                      className="text-[#A2A1AA] hover:text-[#E5A93C] shrink-0 cursor-pointer"
                      aria-label="Copy order ID"
                    >
                      {copiedKey === 'order' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <a
                  href={session.upiUri}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#F2CA79] text-[#0B0B0E] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open UPI App</span>
                </a>

                {appLinks && (
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-1 text-[10.5px] text-[#A2A1AA] whitespace-nowrap">
                    {[
                      { label: 'GPay', href: appLinks.gpay },
                      { label: 'PhonePe', href: appLinks.phonepe },
                      { label: 'Paytm', href: appLinks.paytm },
                      { label: 'BHIM', href: appLinks.bhim },
                    ].map((app, i) => (
                      <React.Fragment key={app.label}>
                        {i > 0 && <span className="text-[#45444E]" aria-hidden="true">·</span>}
                        <a
                          href={app.href}
                          className="hover:text-[#F2CA79] transition-colors whitespace-nowrap"
                        >
                          {app.label}
                        </a>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Compact Step 2: Reference ID + Name Form */}
            <form onSubmit={handleSubmitProof} className="flex flex-col gap-3" noValidate>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#E4E3DD]">
                <CheckSealIcon className="text-[#4ADE80] shrink-0" size={16} />
                <span>Step 2 · Pay ho gaya? Details daal do</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="ref-id-input" className="block text-[11px] text-[#A2A1AA] mb-1">
                    UTR / Reference ID
                  </label>
                  <input
                    id="ref-id-input"
                    type="text"
                    maxLength={64}
                    value={session.referenceId}
                    onChange={(e) => {
                      updateSessionDraft({ referenceId: e.target.value });
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="435678901234"
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-[#F5F4F0] font-mono text-xs sm:text-sm placeholder:text-[#56555E] focus:outline-none focus:border-[#E5A93C] focus:ring-2 focus:ring-[#E5A93C]/20 transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="donor-name-input" className="block text-[11px] text-[#A2A1AA] mb-1">
                    Aapka Naam
                  </label>
                  <input
                    id="donor-name-input"
                    type="text"
                    maxLength={80}
                    value={session.donorName}
                    onChange={(e) => {
                      updateSessionDraft({ donorName: e.target.value });
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="Apna naam likho"
                    className="w-full h-10 px-3 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-[#F5F4F0] text-xs sm:text-sm placeholder:text-[#56555E] focus:outline-none focus:border-[#E5A93C] focus:ring-2 focus:ring-[#E5A93C]/20 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="donor-message-input" className="block text-[11px] text-[#A2A1AA] mb-1">
                  Message (optional)
                </label>
                <input
                  id="donor-message-input"
                  type="text"
                  maxLength={280}
                  value={session.message}
                  onChange={(e) => updateSessionDraft({ message: e.target.value })}
                  placeholder="All the best bhai, lage raho!"
                  className="w-full h-10 px-3 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-[#F5F4F0] text-xs sm:text-sm placeholder:text-[#56555E] focus:outline-none focus:border-[#E5A93C] focus:ring-2 focus:ring-[#E5A93C]/20 transition-colors"
                />
              </div>

              {submitError && (
                <p role="alert" className="text-xs text-[#F87171]">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 rounded-xl bg-[#4ADE80] hover:bg-[#62E593] active:scale-[0.99] disabled:opacity-60 text-[#0B0B0E] font-semibold text-sm transition-all cursor-pointer whitespace-nowrap"
              >
                {isSubmitting ? 'Save ho raha hai...' : 'Maine Pay Kar Diya — Submit'}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
