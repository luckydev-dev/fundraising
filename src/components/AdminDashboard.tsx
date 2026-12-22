import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { CampaignSettings, DonationRecord, DonationStatus } from '../types/donation';
import {
  DEFAULT_UPI_PATTERN,
  FIRST_DONOR_DOC_ID,
  calculateCurrentDay,
  formatInr,
  parseQuickAmounts,
} from '../utils/journeyMath';
import { validateNewAdminPassword } from '../utils/routeUtils';
import {
  addManualDonation,
  ensureFirstDonorInDb,
  removeDonation,
  saveCampaignSettings,
  setDonationStatus,
  updateDonationDetails,
} from '../lib/firebase';
import { CheckSealIcon, ShieldAdminIcon } from './AnimatedIcons';
import { VOICE_OPTIONS, getSavedVoice, setSavedVoice, type VoiceName } from '../utils/voiceNarrator';
import { VoiceButton } from './VoiceButton';

interface AdminDashboardProps {
  settings: CampaignSettings;
  donations: DonationRecord[];
  currentDay: number;
  adminToken: string;
  authMode: 'env' | 'db';
  onTokenRefresh: (nextToken: string) => void;
  onLock: () => void;
  onBack: () => void;
}

type AdminTab = 'pending' | 'donations' | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  settings,
  donations,
  currentDay,
  adminToken,
  authMode,
  onTokenRefresh,
  onLock,
  onBack,
}) => {
  const [tab, setTab] = useState<AdminTab>('pending');
  const [statusFilter, setStatusFilter] = useState<'all' | DonationStatus>('all');
  const [copiedId, setCopiedId] = useState<string>('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Settings form state
  const [draft, setDraft] = useState<CampaignSettings>(settings);
  const [quickAmountsText, setQuickAmountsText] = useState<string>(settings.quickAmounts.join(', '));
  const [savingSettings, setSavingSettings] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<VoiceName>(() => getSavedVoice());

  // Admin password change state
  const [currentPass, setCurrentPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Manual add form
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualRef, setManualRef] = useState('');
  const [manualMessage, setManualMessage] = useState('');
  const [manualStatus, setManualStatus] = useState<'confirmed' | 'pending'>('confirmed');

  // Edit donor modal
  const [editing, setEditing] = useState<DonationRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
    setQuickAmountsText(settings.quickAmounts.join(', '));
  }, [settings]);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3200);
  };

  const pendingDonations = donations.filter((d) => d.status === 'pending');
  const confirmedDonations = donations.filter((d) => d.status === 'confirmed');
  const confirmedTotal = confirmedDonations.reduce((s, d) => s + d.amount, 0) + (settings.offlineOffsetAmount || 0);
  const pendingTotal = pendingDonations.reduce((s, d) => s + d.amount, 0);

  const filteredDonations = donations.filter((d) =>
    statusFilter === 'all' ? true : d.status === statusFilter
  );

  const hasLocalOnlyVikrant = donations.some((d) => d.id === FIRST_DONOR_DOC_ID && d.isLocalSeed);

  const handleCopyRef = async (id: string, ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1500);
    } catch {
      setCopiedId('');
    }
  };

  const handleStatusChange = async (donor: DonationRecord, next: DonationStatus) => {
    setBusyId(donor.id);
    try {
      await setDonationStatus(donor.id, next);
      showToast(
        'ok',
        next === 'confirmed'
          ? `${donor.donorName} (${formatInr(donor.amount)}) confirm ho gaya!`
          : next === 'rejected'
            ? `${donor.donorName} ko reject mark kiya.`
            : `${donor.donorName} wapas pending mein daala.`
      );
    } catch {
      showToast('err', 'Status update nahi ho paaya. Firebase connection check karo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await removeDonation(id);
      setConfirmDeleteId(null);
      showToast('ok', 'Record delete ho gaya.');
    } catch {
      showToast('err', 'Delete nahi ho paaya.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePinVikrantToDb = async () => {
    setBusyId(FIRST_DONOR_DOC_ID);
    try {
      await ensureFirstDonorInDb();
      showToast('ok', 'Vikrant Rajendra Sonawane Firebase DB mein save ho gaye.');
    } catch {
      showToast('err', 'First donor save karne mein error aaya.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(manualAmount);
    if (manualName.trim().length < 2) {
      showToast('err', 'Supporter ka naam likho.');
      return;
    }
    if (!Number.isFinite(amt) || amt < 1) {
      showToast('err', 'Sahi amount (₹) daalo.');
      return;
    }
    setBusyId('manual');
    try {
      await addManualDonation({
        donorName: manualName,
        amount: amt,
        referenceId: manualRef,
        message: manualMessage,
        dayNumber: currentDay,
        status: manualStatus,
      });
      setManualName('');
      setManualAmount('');
      setManualRef('');
      setManualMessage('');
      setShowManualForm(false);
      showToast('ok', 'Manual donor add ho gaya!');
    } catch {
      showToast('err', 'Manual donor add nahi ho paaya.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.isLocalSeed) {
      await ensureFirstDonorInDb();
    }
    setBusyId(editing.id);
    try {
      await updateDonationDetails(editing.id, {
        donorName: editing.donorName,
        amount: Number(editing.amount) || 1,
        referenceId: editing.referenceId || 'MANUAL',
        message: editing.message,
        dayNumber: Number(editing.dayNumber) || 1,
        isFirstDonor: editing.isFirstDonor,
        proofImageUrl: editing.proofImageUrl,
        dateLabel: editing.dateLabel,
      });
      setEditing(null);
      showToast('ok', 'Donor details update ho gayi.');
    } catch {
      showToast('err', 'Details save nahi hui.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!DEFAULT_UPI_PATTERN.test(draft.upiId.trim())) {
      showToast('err', 'Valid UPI ID enter karo (jaise name@okicici).');
      return;
    }
    setSavingSettings(true);
    try {
      const next: CampaignSettings = {
        ...draft,
        upiId: draft.upiId.trim(),
        targetAmount: Math.max(100, Math.round(Number(draft.targetAmount) || 25000)),
        totalDays: Math.min(365, Math.max(1, Math.round(Number(draft.totalDays) || 60))),
        offlineOffsetAmount: Math.max(0, Math.round(Number(draft.offlineOffsetAmount) || 0)),
        quickAmounts: parseQuickAmounts(quickAmountsText),
        paymentMode: 'direct_upi',
        youpiBaseUrl: '',
        youpiMerchantKey: '',
      };
      await saveCampaignSettings(next);
      showToast('ok', 'Saari settings live update ho gayi!');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Settings save nahi hui. Dubara try karo.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const previewDay = calculateCurrentDay(draft.startDate, draft.totalDays || 60);

  return (
    <main className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 flex flex-col gap-6 sm:gap-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-[#23232A]">
        <div className="flex flex-col gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="self-start inline-flex items-center gap-1.5 text-xs text-[#A1A0A8] hover:text-[#E5A93C] mb-1 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Journey page par wapas jao</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF] tracking-tight flex items-center gap-2.5">
            <ShieldAdminIcon className="text-[#E5A93C] shrink-0" size={24} />
            <span>Admin Dashboard</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#A1A0A8]">
            Payments verify karo, UPI ID badlo, ya journey ki poori copy yahin se control karo.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onLock}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1A1A20] border border-[#2C2C34] hover:border-[#E5A93C]/50 text-[#D4D3CE] hover:text-[#F4F3EF] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Lock</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('donations');
              setShowManualForm(true);
            }}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#E5A93C] hover:bg-[#F0C26B] text-[#0D0D0F] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Manual Donor</span>
          </button>
        </div>
      </div>

      {/* Inline Notification */}
      {toast && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl text-sm border flex items-center justify-between gap-3 animate-reveal ${
            toast.kind === 'ok'
              ? 'bg-[#4ADE80]/10 border-[#4ADE80]/35 text-[#BBF7D0]'
              : 'bg-[#F87171]/10 border-[#F87171]/35 text-[#FECACA]'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="min-w-0 bg-[#151518] border border-[#27272E] rounded-xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#8C8B94] truncate">Pending Confirm</p>
          <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-[#E5A93C] tabular-nums">
            {pendingDonations.length}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[#A1A0A8] font-mono tabular-nums truncate">
            {formatInr(pendingTotal)} waiting
          </p>
        </div>

        <div className="min-w-0 bg-[#151518] border border-[#27272E] rounded-xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#8C8B94] truncate">Confirmed Total</p>
          <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-[#4ADE80] tabular-nums truncate">
            {formatInr(confirmedTotal)}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[#A1A0A8] font-mono tabular-nums truncate">
            Goal {formatInr(settings.targetAmount)}
          </p>
        </div>

        <div className="min-w-0 bg-[#151518] border border-[#27272E] rounded-xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#8C8B94] truncate">Active Day</p>
          <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold text-[#F4F3EF] tabular-nums truncate">
            Day {currentDay}/{settings.totalDays}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[#A1A0A8] font-mono tabular-nums truncate">
            Start {settings.startDate}
          </p>
        </div>

        <div className="min-w-0 bg-[#151518] border border-[#27272E] rounded-xl p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs text-[#8C8B94] truncate">Active UPI ID</p>
          <p className="mt-1 sm:mt-1.5 font-mono text-xs sm:text-sm font-medium text-[#F4F3EF] truncate" title={settings.upiId}>
            {settings.upiId}
          </p>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="mt-1.5 sm:mt-2 text-[11px] sm:text-xs text-[#E5A93C] hover:text-[#F0C26B] cursor-pointer"
          >
            UPI ID badlo
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="w-full sm:w-auto flex sm:inline-flex self-start overflow-x-auto no-scrollbar p-1 rounded-xl bg-[#151518] border border-[#27272E] gap-1"
      >
        {(
          [
            { id: 'pending', label: `Pending (${pendingDonations.length})` },
            { id: 'donations', label: `All (${donations.length})` },
            { id: 'settings', label: 'UPI & Settings' },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-[#26262F] text-[#F4F3EF]'
                : 'text-[#9B9AA3] hover:text-[#F4F3EF]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Pending Queue */}
      {tab === 'pending' && (
        <section aria-label="Pending payment confirmations" className="bg-[#151518] border border-[#27272E] rounded-2xl overflow-hidden">
          {pendingDonations.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-3">
              <CheckSealIcon className="text-[#4ADE80]" size={36} />
              <h2 className="text-lg font-semibold text-[#F4F3EF]">Sab clear hai!</h2>
              <p className="text-sm text-[#A1A0A8] max-w-md">
                Abhi koi pending reference ID confirmation ke liye nahi bachi hai. Jaise hi koi donate karke ref ID submit karega, woh turant yahan dikhega.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#222229]">
              {pendingDonations.map((donor) => (
                <li
                  key={donor.id}
                  className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-base font-semibold text-[#F4F3EF] break-words">{donor.donorName}</span>
                      <span className="font-mono text-base font-semibold text-[#E5A93C] tabular-nums">
                        {formatInr(donor.amount)}
                      </span>
                      <span className="text-xs text-[#8C8B94]">
                        Day {donor.dayNumber} · {donor.dateLabel || 'Today'}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#A2A1AA]">
                      <span className="break-all">
                        Ref ID:{' '}
                        <span className="font-mono text-[#F5F4F0]">{donor.referenceId}</span>
                      </span>
                      {donor.orderId && (
                        <span className="break-all">
                          Order:{' '}
                          <span className="font-mono text-[#C8C7CF]">{donor.orderId}</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyRef(donor.id, donor.referenceId)}
                        className="inline-flex items-center gap-1 text-[#E5A93C] hover:text-[#F2CA79] cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === donor.id ? (
                          <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === donor.id ? 'Copied' : 'Copy Ref'}</span>
                      </button>
                    </div>

                    {donor.message && (
                      <p className="mt-1.5 text-xs text-[#B8B7BF] break-words">“{donor.message}”</p>
                    )}
                  </div>

                  <div className="w-full lg:w-auto grid grid-cols-[1fr_1fr_auto] sm:flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === donor.id}
                      onClick={() => handleStatusChange(donor, 'confirmed')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-[#4ADE80] hover:bg-[#62E593] disabled:opacity-60 text-[#0D0D0F] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Confirm</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === donor.id}
                      onClick={() => handleStatusChange(donor, 'rejected')}
                      className="inline-flex items-center justify-center px-3.5 py-2.5 sm:py-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] hover:border-[#F87171]/60 text-xs text-[#E4E3DD] hover:text-[#F87171] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(donor.id)}
                      aria-label={`Delete ${donor.donorName}`}
                      className="p-2.5 sm:p-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-[#9B9AA3] hover:text-[#F87171] hover:border-[#F87171]/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Tab 2: All Donations + Manual Add */}
      {tab === 'donations' && (
        <section aria-label="All donations" className="flex flex-col gap-5">
          {hasLocalOnlyVikrant && (
            <div className="bg-[#151518] border border-[#E5A93C]/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#D4D3CE]">
                First donor <strong className="text-[#F4F3EF]">Vikrant Rajendra Sonawane (₹1)</strong> abhi built-in pinned record se dikh raha hai. Agar aap unhe Firebase DB mein permanently save/edit karna chahte ho toh yahan click karo.
              </p>
              <button
                type="button"
                disabled={busyId === FIRST_DONOR_DOC_ID}
                onClick={handlePinVikrantToDb}
                className="px-3.5 py-2 rounded-lg bg-[#E5A93C]/18 border border-[#E5A93C]/50 text-xs font-medium text-[#F0C26B] hover:bg-[#E5A93C]/28 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save First Donor to DB
              </button>
            </div>
          )}

          {showManualForm && (
            <form
              onSubmit={handleAddManual}
              className="bg-[#151518] border border-[#E5A93C]/35 rounded-2xl p-5 sm:p-6 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F4F3EF]">Offline / Manual Donor Add Karo</h2>
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  aria-label="Close manual donor form"
                  className="text-[#8C8B94] hover:text-[#F4F3EF] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label htmlFor="manual-name" className="block text-xs text-[#A1A0A8] mb-1">Naam</label>
                  <input
                    id="manual-name"
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Supporter name"
                    className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                  />
                </div>
                <div>
                  <label htmlFor="manual-amount" className="block text-xs text-[#A1A0A8] mb-1">Amount (₹)</label>
                  <input
                    id="manual-amount"
                    type="number"
                    min={1}
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    placeholder="101"
                    className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                  />
                </div>
                <div>
                  <label htmlFor="manual-ref" className="block text-xs text-[#A1A0A8] mb-1">Ref ID (optional)</label>
                  <input
                    id="manual-ref"
                    type="text"
                    value={manualRef}
                    onChange={(e) => setManualRef(e.target.value)}
                    placeholder="Cash / UTR"
                    className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                  />
                </div>
                <div>
                  <label htmlFor="manual-status" className="block text-xs text-[#A1A0A8] mb-1">Status</label>
                  <select
                    id="manual-status"
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as 'confirmed' | 'pending')}
                    className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="manual-msg" className="block text-xs text-[#A1A0A8] mb-1">Message (optional)</label>
                <input
                  id="manual-msg"
                  type="text"
                  value={manualMessage}
                  onChange={(e) => setManualMessage(e.target.value)}
                  placeholder="Short note..."
                  className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyId === 'manual'}
                  className="px-5 py-2.5 rounded-lg bg-[#E5A93C] hover:bg-[#F0C26B] text-[#0D0D0F] text-xs font-semibold cursor-pointer"
                >
                  Save Donor
                </button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-auto flex overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-lg bg-[#151518] border border-[#27272E]">
              {(['all', 'confirmed', 'pending', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 sm:flex-none text-center px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#26262F] text-[#F4F3EF]'
                      : 'text-[#8C8B94] hover:text-[#F4F3EF]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#151518] border border-[#27272E] rounded-2xl overflow-hidden">
            <ul className="divide-y divide-[#222229]">
              {filteredDonations.length === 0 ? (
                <li className="p-8 text-center text-sm text-[#A1A0A8]">
                  Is filter mein koi donation record nahi hai.
                </li>
              ) : (
                filteredDonations.map((donor) => (
                  <li
                    key={donor.id}
                    className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#19191E] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-[#F4F3EF] break-words">{donor.donorName}</span>
                        <span className="font-mono text-sm font-semibold text-[#4ADE80] tabular-nums">
                          {formatInr(donor.amount)}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            donor.status === 'confirmed'
                              ? 'text-[#4ADE80]'
                              : donor.status === 'rejected'
                                ? 'text-[#F87171]'
                                : 'text-[#E5A93C]'
                          }`}
                        >
                          · {donor.status}
                        </span>
                        {donor.isFirstDonor && (
                          <span className="text-xs text-[#F0C26B]">· First Donor</span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-[#8C8B94] flex flex-wrap gap-x-2 gap-y-0.5">
                        <span className="font-mono break-all">{donor.referenceId}</span>
                        <span>· Day {donor.dayNumber}</span>
                        {donor.dateLabel && <span>· {donor.dateLabel}</span>}
                      </div>
                    </div>

                    <div className="w-full md:w-auto flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {donor.status !== 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === donor.id}
                          onClick={() => handleStatusChange(donor, 'confirmed')}
                          className="px-3 py-1.5 rounded-lg bg-[#4ADE80]/16 border border-[#4ADE80]/40 text-xs font-medium text-[#4ADE80] hover:bg-[#4ADE80]/26 cursor-pointer"
                        >
                          Confirm
                        </button>
                      )}
                      {donor.status === 'confirmed' && !donor.isFirstDonor && (
                        <button
                          type="button"
                          disabled={busyId === donor.id}
                          onClick={() => handleStatusChange(donor, 'pending')}
                          aria-label={`Move ${donor.donorName} back to pending`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-xs text-[#A1A0A8] hover:text-[#F4F3EF] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Pending</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing({ ...donor })}
                        aria-label={`Edit ${donor.donorName}`}
                        className="p-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-[#A1A0A8] hover:text-[#E5A93C] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {!donor.isLocalSeed && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(donor.id)}
                          aria-label={`Delete ${donor.donorName}`}
                          className="p-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-[#A1A0A8] hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {/* Tab 3: Settings (UPI ID + Everything Customizable) */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-[#151518] border border-[#27272E] rounded-2xl p-4 sm:p-6 lg:p-7 flex flex-col gap-6 sm:gap-7">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#F5F4F0] mb-1">Direct UPI & Narrator Voice</h2>
            <p className="text-xs text-[#8C8B94] mb-4">
              Zero-fee manual UPI QR seedha aapke bank account se connect hai. Neeche se UPI ID aur website ki studio narrator voice choose karo.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="set-upi-id" className="block text-xs text-[#A2A1AA] mb-1.5">UPI ID (VPA)</label>
                <input
                  id="set-upi-id"
                  type="text"
                  value={draft.upiId}
                  onChange={(e) => setDraft({ ...draft, upiId: e.target.value })}
                  placeholder="yourname@okaxis"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-sm font-mono text-[#F5F4F0] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-payee-name" className="block text-xs text-[#A2A1AA] mb-1.5">Payee Display Name</label>
                <input
                  id="set-payee-name"
                  type="text"
                  value={draft.payeeName}
                  onChange={(e) => setDraft({ ...draft, payeeName: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-sm text-[#F5F4F0] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-upi-note" className="block text-xs text-[#A2A1AA] mb-1.5">Payment Note Prefix</label>
                <input
                  id="set-upi-note"
                  type="text"
                  value={draft.upiNote}
                  onChange={(e) => setDraft({ ...draft, upiNote: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-sm text-[#F5F4F0] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-[#22222A] flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 max-w-sm">
                <label htmlFor="set-voice" className="block text-xs text-[#A2A1AA] mb-1.5">
                  Narrator Voice (Saved on this device)
                </label>
                <select
                  id="set-voice"
                  value={selectedVoice}
                  onChange={(e) => {
                    const nextVoice = e.target.value as VoiceName;
                    setSelectedVoice(nextVoice);
                    setSavedVoice(nextVoice);
                  }}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0B0E] border border-[#2C2C36] text-sm text-[#F5F4F0] focus:outline-none focus:border-[#E5A93C]"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.vibe}
                    </option>
                  ))}
                </select>
              </div>
              <VoiceButton
                label="Voice Preview"
                track={{
                  id: `preview-${selectedVoice}`,
                  label: `${selectedVoice} voice preview`,
                  voice: selectedVoice,
                  text: 'Namaste dost. 60 Din Ka Safar mein aapka dil se swagat hai. Aapka har chhota sa saath maayne rakhta hai.',
                }}
              />
            </div>
          </div>

          <div className="pt-6 border-t border-[#23232A]">
            <h2 className="text-lg font-semibold text-[#F4F3EF] mb-1">Goal & Daily Counter</h2>
            <p className="text-xs text-[#8C8B94] mb-4">
              Selected start date ke hisaab se aaj automatically{' '}
              <span className="text-[#E5A93C] font-mono">Day {previewDay} of {draft.totalDays}</span> dikhega aur har roz +1 badhega.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="set-target" className="block text-xs text-[#A1A0A8] mb-1.5">Target Goal (₹)</label>
                <input
                  id="set-target"
                  type="number"
                  min={100}
                  value={draft.targetAmount}
                  onChange={(e) => setDraft({ ...draft, targetAmount: Number(e.target.value) })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-days" className="block text-xs text-[#A1A0A8] mb-1.5">Total Days</label>
                <input
                  id="set-days"
                  type="number"
                  min={1}
                  max={365}
                  value={draft.totalDays}
                  onChange={(e) => setDraft({ ...draft, totalDays: Number(e.target.value) })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-start-date" className="block text-xs text-[#A1A0A8] mb-1.5">Start Date (Day 1)</label>
                <input
                  id="set-start-date"
                  type="date"
                  value={draft.startDate}
                  onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-offset" className="block text-xs text-[#A1A0A8] mb-1.5">Offline Extra Amount (₹)</label>
                <input
                  id="set-offset"
                  type="number"
                  min={0}
                  value={draft.offlineOffsetAmount}
                  onChange={(e) => setDraft({ ...draft, offlineOffsetAmount: Number(e.target.value) })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>
            <div className="mt-4 max-w-md">
              <label htmlFor="set-quick-amounts" className="block text-xs text-[#A1A0A8] mb-1.5">
                Quick Amount Buttons (comma separated ₹)
              </label>
              <input
                id="set-quick-amounts"
                type="text"
                value={quickAmountsText}
                onChange={(e) => setQuickAmountsText(e.target.value)}
                placeholder="21, 51, 101, 251, 501"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>
          </div>

          <div className="pt-6 border-t border-[#23232A] flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-[#F4F3EF]">Website Copy & First Donor Tribute</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-hero-title" className="block text-xs text-[#A1A0A8] mb-1.5">Hero Headline</label>
                <input
                  id="set-hero-title"
                  type="text"
                  maxLength={120}
                  value={draft.heroTitle}
                  onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-creator" className="block text-xs text-[#A1A0A8] mb-1.5">Creator Name</label>
                <input
                  id="set-creator"
                  type="text"
                  maxLength={80}
                  value={draft.creatorName}
                  onChange={(e) => setDraft({ ...draft, creatorName: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="set-hero-sub" className="block text-xs text-[#A1A0A8] mb-1.5">Hero Subtitle</label>
              <textarea
                id="set-hero-sub"
                rows={2}
                maxLength={320}
                value={draft.heroSubtitle}
                onChange={(e) => setDraft({ ...draft, heroSubtitle: e.target.value })}
                className="w-full p-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>
            <div>
              <label htmlFor="set-story" className="block text-xs text-[#A1A0A8] mb-1.5">Meri Kahani (About Section)</label>
              <textarea
                id="set-story"
                rows={3}
                maxLength={1200}
                value={draft.storyText}
                onChange={(e) => setDraft({ ...draft, storyText: e.target.value })}
                className="w-full p-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-thankyou" className="block text-xs text-[#A1A0A8] mb-1.5">Thank You Popup Note</label>
                <textarea
                  id="set-thankyou"
                  rows={2}
                  maxLength={300}
                  value={draft.thankYouNote}
                  onChange={(e) => setDraft({ ...draft, thankYouNote: e.target.value })}
                  className="w-full p-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="set-share-tpl" className="block text-xs text-[#A1A0A8] mb-1.5">
                  Share Template ({'{day}'}, {'{totalDays}'}, {'{raised}'})
                </label>
                <textarea
                  id="set-share-tpl"
                  rows={2}
                  maxLength={400}
                  value={draft.shareTemplate}
                  onChange={(e) => setDraft({ ...draft, shareTemplate: e.target.value })}
                  className="w-full p-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-first-title" className="block text-xs text-[#A1A0A8] mb-1.5">First Donor Special Title</label>
                <input
                  id="set-first-title"
                  type="text"
                  maxLength={80}
                  value={draft.firstDonorTitle}
                  onChange={(e) => setDraft({ ...draft, firstDonorTitle: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#E4E3DD] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showFirstDonorProof}
                    onChange={(e) => setDraft({ ...draft, showFirstDonorProof: e.target.checked })}
                    className="w-4 h-4 accent-[#E5A93C]"
                  />
                  <span>First donor transaction screenshot button dikhao</span>
                </label>
              </div>
            </div>
            <div>
              <label htmlFor="set-first-note" className="block text-xs text-[#A1A0A8] mb-1.5">First Donor Tribute Note</label>
              <textarea
                id="set-first-note"
                rows={2}
                maxLength={300}
                value={draft.firstDonorNote}
                onChange={(e) => setDraft({ ...draft, firstDonorNote: e.target.value })}
                className="w-full p-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#23232A] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setDraft(settings);
                setQuickAmountsText(settings.quickAmounts.join(', '));
              }}
              className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-xs font-medium text-[#C7C6CE] hover:text-[#F4F3EF] cursor-pointer"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5A93C] hover:bg-[#F0C26B] disabled:opacity-60 text-[#0D0D0F] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving...' : 'Save Settings Live'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Admin Security / Change Password Card (visible in Settings tab) */}
      {tab === 'settings' && (
        <section
          aria-label="Admin Password Security"
          className="bg-[#151518] border border-[#27272E] rounded-2xl p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-base sm:text-lg font-semibold text-[#F4F3EF] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#E5A93C]" />
              <span>Admin Password Security</span>
            </h2>
            <p className="text-xs text-[#A1A0A8]">
              {authMode === 'env'
                ? 'Passcode server environment variable (ADMIN_PASSCODE) se managed hai.'
                : 'Aapka password database mein salted PBKDF2-SHA256 hash ke roop mein save hai — plain text kabhi store nahi hota.'}
            </p>
          </div>

          {authMode !== 'env' && (
            <form
              className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!currentPass.trim()) {
                  showToast('err', 'Pehle current password enter karo.');
                  return;
                }
                const check = validateNewAdminPassword(nextPass, confirmPass);
                if (!check.valid) {
                  showToast('err', check.error || 'Valid naya password enter karo.');
                  return;
                }
                setChangingPass(true);
                try {
                  const resp = await fetch('/api/admin/password', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${adminToken}`,
                    },
                    body: JSON.stringify({
                      currentPassword: currentPass.trim(),
                      newPassword: nextPass.trim(),
                    }),
                  });
                  const data = (await resp.json().catch(() => ({}))) as {
                    ok?: boolean;
                    token?: string;
                    error?: string;
                  };
                  if (!resp.ok || !data.token) {
                    showToast('err', data.error || 'Password update nahi ho paaya.');
                    return;
                  }
                  onTokenRefresh(data.token);
                  setCurrentPass('');
                  setNextPass('');
                  setConfirmPass('');
                  showToast('ok', 'Admin password safely update ho gaya!');
                } catch {
                  showToast('err', 'Network error — password update fail ho gaya.');
                } finally {
                  setChangingPass(false);
                }
              }}
            >
              <div>
                <label htmlFor="sec-cur-pass" className="block text-xs text-[#A1A0A8] mb-1.5">Current Password</label>
                <input
                  id="sec-cur-pass"
                  type="password"
                  autoComplete="current-password"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="••••"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="sec-new-pass" className="block text-xs text-[#A1A0A8] mb-1.5">New Password</label>
                <input
                  id="sec-new-pass"
                  type="password"
                  autoComplete="new-password"
                  value={nextPass}
                  onChange={(e) => setNextPass(e.target.value)}
                  placeholder="4–64 chars"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label htmlFor="sec-conf-pass" className="block text-xs text-[#A1A0A8] mb-1.5">Confirm New</label>
                <input
                  id="sec-conf-pass"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder="Dobara likho"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={changingPass}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#1C1C21] border border-[#E5A93C]/45 hover:bg-[#E5A93C]/15 text-xs font-semibold text-[#F2CA79] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {changingPass ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Edit Donor Modal */}
      {editing && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="max-w-md w-full max-h-[90vh] overflow-y-auto bg-[#151518] border border-[#2C2C34] rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#F4F3EF]">Edit Donor</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close edit modal"
                className="text-[#8C8B94] hover:text-[#F4F3EF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label htmlFor="edit-name" className="block text-xs text-[#A1A0A8] mb-1">Naam</label>
              <input
                id="edit-name"
                type="text"
                value={editing.donorName}
                onChange={(e) => setEditing({ ...editing, donorName: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-amount" className="block text-xs text-[#A1A0A8] mb-1">Amount (₹)</label>
                <input
                  id="edit-amount"
                  type="number"
                  min={1}
                  value={editing.amount}
                  onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF]"
                />
              </div>
              <div>
                <label htmlFor="edit-day" className="block text-xs text-[#A1A0A8] mb-1">Day #</label>
                <input
                  id="edit-day"
                  type="number"
                  min={1}
                  max={365}
                  value={editing.dayNumber}
                  onChange={(e) => setEditing({ ...editing, dayNumber: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-ref" className="block text-xs text-[#A1A0A8] mb-1">Ref ID</label>
              <input
                id="edit-ref"
                type="text"
                value={editing.referenceId}
                onChange={(e) => setEditing({ ...editing, referenceId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm font-mono text-[#F4F3EF]"
              />
            </div>
            <div>
              <label htmlFor="edit-date" className="block text-xs text-[#A1A0A8] mb-1">Date Label</label>
              <input
                id="edit-date"
                type="text"
                value={editing.dateLabel}
                onChange={(e) => setEditing({ ...editing, dateLabel: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF]"
              />
            </div>
            <div>
              <label htmlFor="edit-msg" className="block text-xs text-[#A1A0A8] mb-1">Message</label>
              <input
                id="edit-msg"
                type="text"
                value={editing.message}
                onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                className="w-full h-10 px-3 rounded-lg bg-[#0D0D0F] border border-[#2F2F38] text-sm text-[#F4F3EF]"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#E4E3DD] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isFirstDonor}
                onChange={(e) => setEditing({ ...editing, isFirstDonor: e.target.checked })}
                className="w-4 h-4 accent-[#E5A93C]"
              />
              <span>Special First Donor mark dikhao</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-xs text-[#E4E3DD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editing.id}
                className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0D0D0F] text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Dialog */}
      {confirmDeleteId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-sm w-full bg-[#151518] border border-[#2C2C34] rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-[#F4F3EF]">Record delete karein?</h2>
            <p className="text-sm text-[#A1A0A8]">
              Ye donation entry permanently remove ho jaayegi.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 rounded-lg bg-[#1C1C21] border border-[#2C2C34] text-xs text-[#E4E3DD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#F87171] text-white text-xs font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
