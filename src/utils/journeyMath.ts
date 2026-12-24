import type {
  CampaignSettings,
  DonationRecord,
  JourneyProgress,
  MilestoneItem,
  PendingQrSession,
} from '../types/donation';

export const PENDING_QR_STORAGE_KEY = 'safar_pending_upi_qr_v1';
export const FIRST_DONOR_PROOF_IMAGE = '/assets/aistudio/Screenshot_20261222-073715_3cf86a51.jpg';
export const FIRST_DONOR_DOC_ID = 'first-donor-vikrant';
export const QR_SESSION_TTL_MS = 10 * 60 * 1000; // 10-minute checkout window

export const DEFAULT_UPI_PATTERN = /^[a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-]+$/;
export const ISO_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const HTTPS_URL_PATTERN = /^https:\/\/[^\s/$.?#].[^\s]*$/i;

/**
 * Formats a Date in local calendar YYYY-MM-DD so day rollover matches the user's wall clock.
 */
export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the ISO date N days before `referenceDate`. Used so today starts on Day 4 (3 days prior).
 */
export function getIsoDateDaysAgo(daysAgo: number, referenceDate: Date = new Date()): string {
  const copy = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  copy.setDate(copy.getDate() - daysAgo);
  return toLocalIsoDate(copy);
}

/**
 * Generates a compact, unique YouPI-PG style transaction reference ID (tr= / order_id).
 */
export function generateOrderId(currentDay: number, nowMs: number = Date.now()): string {
  const tail = String(nowMs).slice(-5);
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `SAFAR-D${Math.max(1, Math.round(currentDay))}-${tail}${rand}`;
}

/**
 * Formats remaining countdown milliseconds cleanly as MM:SS.
 */
export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Default campaign settings — automatically places today at Day 4 of 60 on initial setup.
 */
export function createDefaultSettings(referenceDate: Date = new Date()): CampaignSettings {
  return {
    upiId: '60daysafar@upi',
    payeeName: '60 Din Ka Safar',
    upiNote: 'Support 60 Day Journey',
    creatorName: 'Journey Creator',
    heroTitle: '60 din mein ₹25,000 ka safar',
    heroSubtitle:
      'Maine ek real 60-day challenge start kiya hai. Har chhota ya bada support mujhe mere goal ke ek kadam aur kareeb laata hai — dil se shukriya saath dene ke liye.',
    storyText:
      'Log aksar bolte hain ki akele shuru karna mushkil hota hai, par mujhe vishwas hai ki agar niyat saaf ho aur community saath ho toh ₹25,000 ka goal 60 din mein bilkul possible hai. Aap chahe ₹1 do ya ₹500 — aapka naam hamesha is safar ki wall par rahega. Admin dashboard se har transaction verify karke hi leaderboard aur total mein add hota hai taaki sab kuch 100% transparent rahe.',
    targetAmount: 25000,
    totalDays: 60,
    startDate: getIsoDateDaysAgo(3, referenceDate), // Day 4 today!
    quickAmounts: [21, 51, 101, 251, 501],
    shareTemplate:
      'Main ek 60-day ₹25,000 journey ko support kar raha/rahi hoon! Aaj Day {day}/{totalDays} hai aur ab tak ₹{raised} jama ho chuke hain. Aap bhi chhota sa support de sakte ho:',
    thankYouNote:
      'Aapka reference ID save ho gaya hai! Jaise hi main payment verify karunga, aapka naam seedha leaderboard par aur live total mein chamkega.',
    firstDonorTitle: 'Pehla Supporter · Day 4 Pioneer',
    firstDonorNote:
      'Har bade safar ki shuruat ek pehle kadam se hoti hai. Vikrant bhai ne sabse pehle ₹1 bhej kar bharosa dikhaya — ye jagah hamesha unke naam rahegi.',
    showFirstDonorProof: true,
    offlineOffsetAmount: 0,
    paymentMode: 'direct_upi',
    youpiBaseUrl: '',
    youpiMerchantKey: '',
  };
}

/**
 * Built-in permanent seed record for the user's attached screenshot proof.
 * Shown seamlessly unless overridden by a Firestore document with id `first-donor-vikrant`.
 */
export function createFirstDonorRecord(): DonationRecord {
  return {
    id: FIRST_DONOR_DOC_ID,
    donorName: 'Vikrant Rajendra Sonawane',
    amount: 1,
    referenceId: 'FIRST-SUPPORTER-21DEC',
    orderId: 'SAFAR-D4-FIRST',
    message: 'Shuruat ke liye chhota sa support — keep going!',
    status: 'confirmed',
    dayNumber: 4,
    isFirstDonor: true,
    proofImageUrl: FIRST_DONOR_PROOF_IMAGE,
    dateLabel: '21 December',
    isLocalSeed: true,
  };
}

/**
 * Computes current day number (1-based) strictly from calendar dates (midnight-safe).
 */
export function calculateCurrentDay(
  startDateIso: string,
  totalDays: number,
  now: Date = new Date()
): number {
  if (!ISO_DATE_PATTERN.test(startDateIso)) {
    return 1;
  }
  const [sy, sm, sd] = startDateIso.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((nowUtc - startUtc) / (24 * 60 * 60 * 1000));
  const rawDay = diffDays + 1;
  const clampedTotal = Math.max(1, Math.floor(totalDays));
  if (rawDay < 1) return 1;
  if (rawDay > clampedTotal) return clampedTotal;
  return rawDay;
}

/**
 * Computes full progress metrics used across Hero, Progress Strip, and Share copy.
 */
export function calculateJourneyProgress(
  settings: CampaignSettings,
  donations: DonationRecord[],
  now: Date = new Date()
): JourneyProgress {
  const totalDays = Math.max(1, Math.floor(settings.totalDays || 60));
  const currentDay = calculateCurrentDay(settings.startDate, totalDays, now);
  const daysLeft = Math.max(0, totalDays - currentDay);
  const dayProgressPct = Math.min(100, Math.round((currentDay / totalDays) * 100));

  const confirmed = donations.filter((d) => d.status === 'confirmed');
  const confirmedSum =
    Math.round(
      confirmed.reduce((sum, d) => sum + (Number.isFinite(d.amount) ? d.amount : 0), 0) * 100
    ) / 100;
  const offset = Number.isFinite(settings.offlineOffsetAmount) ? Math.max(0, settings.offlineOffsetAmount) : 0;
  const raisedAmount = Math.round((confirmedSum + offset) * 100) / 100;
  const targetAmount = Math.max(100, Number(settings.targetAmount) || 25000);
  const remainingAmount = Math.max(0, Math.round((targetAmount - raisedAmount) * 100) / 100);
  const raisedPct = Math.min(100, Number(((raisedAmount / targetAmount) * 100).toFixed(1)));
  const dailyRequiredPace =
    remainingAmount === 0 ? 0 : Math.ceil(remainingAmount / Math.max(1, daysLeft + 1));

  const uniqueSupporterKeys = new Set(
    confirmed.map((d) => normalizeDonorKey(d.donorName))
  );

  return {
    currentDay,
    totalDays,
    daysLeft,
    dayProgressPct,
    raisedAmount,
    targetAmount,
    remainingAmount,
    raisedPct,
    dailyRequiredPace,
    supporterCount: uniqueSupporterKeys.size,
  };
}

/**
 * Builds 4 clean journey milestones scaled automatically to any targetAmount.
 */
export function buildMilestones(raisedAmount: number, targetAmount: number): MilestoneItem[] {
  const safeTarget = Math.max(100, targetAmount);
  const ratios = [
    { label: 'First Spark', pct: 0.04 },
    { label: 'Quarter Mark', pct: 0.2 },
    { label: 'Halfway There', pct: 0.5 },
    { label: 'Full Goal', pct: 1 },
  ];
  let foundNext = false;
  return ratios.map((r) => {
    const amount = r.pct === 1 ? safeTarget : Math.max(100, Math.round((safeTarget * r.pct) / 100) * 100);
    const reached = raisedAmount >= amount;
    const isNext = !reached && !foundNext;
    if (isNext) foundNext = true;
    return {
      label: r.label,
      amount,
      reached,
      isNext,
    };
  });
}

/**
 * Formats INR currency cleanly — keeps whole rupees crisp (₹2, ₹25,000)
 * while preserving paise when present (₹2.01, ₹1.99).
 */
export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 0.001;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats a human-friendly short date label like "21 December".
 */
export function formatHumanDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
  });
}

/**
 * Builds a valid NPCI UPI deep link URI with transaction reference (`tr=`) for YouPI-PG compatibility.
 */
export function buildUpiDeepLink(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
  orderId?: string;
}): string {
  const upiId = params.upiId.trim();
  const payeeName = params.payeeName.trim().slice(0, 60) || 'Support';
  const note = params.note.trim().slice(0, 60) || 'Donation';
  const safeAmount = Math.max(1, Math.round(Number(params.amount) * 100) / 100);
  const formattedAmount = Number.isInteger(safeAmount) ? String(safeAmount) : safeAmount.toFixed(2);

  const pairs = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${encodeURIComponent(formattedAmount)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(note)}`,
  ];
  if (params.orderId?.trim()) {
    pairs.push(`tr=${encodeURIComponent(params.orderId.trim().slice(0, 35))}`);
  }

  return `upi://pay?${pairs.join('&')}`;
}

/**
 * Builds app-specific UPI deep-link intents from a standard NPCI upi://pay query string.
 */
export function buildUpiAppLinks(upiUri: string): {
  gpay: string;
  phonepe: string;
  paytm: string;
  bhim: string;
} {
  const query = upiUri.replace(/^upi:\/\/pay\?/i, '');
  return {
    gpay: `tez://upi/pay?${query}`,
    phonepe: `phonepe://pay?${query}`,
    paytm: `paytmmp://pay?${query}`,
    bhim: `upi://pay?${query}`,
  };
}

/**
 * Validates donor amount input before generating QR.
 */
export function validateAmount(raw: string): { ok: boolean; value: number; error?: string } {
  const cleaned = raw.trim().replace(/[₹,\s]/g, '');
  if (!cleaned) {
    return { ok: false, value: 0, error: 'Pehle donation amount daalo (jaise ₹51 ya ₹101).' };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return { ok: false, value: 0, error: 'Valid positive amount enter karo.' };
  }
  if (num < 1) {
    return { ok: false, value: 0, error: 'Kam se kam ₹1 ka support daal sakte ho.' };
  }
  if (num > 10000000) {
    return { ok: false, value: 0, error: 'Amount bahut bada lag raha hai — please check karo.' };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

/**
 * Validates post-payment Reference ID and Donor Name before Firestore submission.
 */
export function validateSubmission(input: {
  donorName: string;
  referenceId: string;
  message: string;
  amount: number;
}): { ok: boolean; error?: string } {
  const name = input.donorName.trim();
  const ref = input.referenceId.trim();
  const msg = input.message.trim();

  if (input.amount < 1 || !Number.isFinite(input.amount)) {
    return { ok: false, error: 'Amount valid nahi hai. Dobara QR generate karo.' };
  }
  if (name.length < 2) {
    return { ok: false, error: 'Apna naam likho taaki leaderboard par dikha sakein.' };
  }
  if (name.length > 80) {
    return { ok: false, error: 'Naam 80 characters se chhota rakho.' };
  }
  if (ref.length < 4) {
    return { ok: false, error: 'Sahi UPI Reference ID / UTR daalo (kam se kam 4 characters).' };
  }
  if (ref.length > 64) {
    return { ok: false, error: 'Reference ID 64 characters se chhota hona chahiye.' };
  }
  if (msg.length > 280) {
    return { ok: false, error: 'Message 280 characters se chhota rakho.' };
  }
  return { ok: true };
}

/**
 * Merges Firestore donations with the pinned First Donor record (avoiding duplicates if saved in DB).
 */
export function mergeDonationsWithFirstDonor(firestoreDonations: DonationRecord[]): DonationRecord[] {
  const hasDbFirstDonor = firestoreDonations.some(
    (d) => d.id === FIRST_DONOR_DOC_ID || d.isFirstDonor
  );
  if (hasDbFirstDonor) {
    return firestoreDonations;
  }
  return [createFirstDonorRecord(), ...firestoreDonations];
}

function normalizeDonorKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Sorts confirmed donations for the Leaderboard, merging multiple confirmed donations
 * from the same donor name into a single entry with their combined total.
 */
export function sortLeaderboard(donations: DonationRecord[]): DonationRecord[] {
  const byDonor = new Map<string, DonationRecord>();

  for (const d of donations) {
    if (d.status !== 'confirmed') continue;
    const key = normalizeDonorKey(d.donorName);
    const existing = byDonor.get(key);
    if (!existing) {
      byDonor.set(key, {
        ...d,
        amount: Math.round((Number.isFinite(d.amount) ? d.amount : 0) * 100) / 100,
      });
      continue;
    }

    const nextAmount =
      Math.round((existing.amount + (Number.isFinite(d.amount) ? d.amount : 0)) * 100) / 100;
    const dIsNewer =
      d.dayNumber > existing.dayNumber ||
      (d.dayNumber === existing.dayNumber &&
        ((d.createdAt as { seconds?: number } | null)?.seconds ?? 0) >=
          ((existing.createdAt as { seconds?: number } | null)?.seconds ?? 0));

    byDonor.set(key, {
      ...existing,
      id: existing.isFirstDonor ? existing.id : dIsNewer ? d.id : existing.id,
      amount: nextAmount,
      dayNumber: Math.max(existing.dayNumber, d.dayNumber),
      dateLabel: dIsNewer ? d.dateLabel || existing.dateLabel : existing.dateLabel || d.dateLabel,
      message: dIsNewer ? d.message || existing.message : existing.message || d.message,
      isFirstDonor: existing.isFirstDonor || d.isFirstDonor,
      proofImageUrl: existing.proofImageUrl || d.proofImageUrl,
      createdAt: dIsNewer ? d.createdAt ?? existing.createdAt : existing.createdAt ?? d.createdAt,
    });
  }

  return Array.from(byDonor.values()).sort((a, b) => {
    if (b.amount !== a.amount) return b.amount - a.amount;
    if (a.isFirstDonor !== b.isFirstDonor) return a.isFirstDonor ? -1 : 1;
    return a.dayNumber - b.dayNumber;
  });
}

/**
 * Finds the pinned First Donor record for the special honor card.
 */
export function getFirstDonor(donations: DonationRecord[]): DonationRecord {
  const explicit = donations.find((d) => d.isFirstDonor || d.id === FIRST_DONOR_DOC_ID);
  return explicit ?? createFirstDonorRecord();
}

/**
 * Computes leaderboard spotlight state so the #1 Leader updates automatically
 * whenever any confirmed supporter donates more than the pinned First Donor.
 */
export function getLeaderboardHighlights(donations: DonationRecord[]): {
  sorted: DonationRecord[];
  firstDonor: DonationRecord;
  topDonor: DonationRecord | null;
  hasNewTopDonor: boolean;
} {
  const sorted = sortLeaderboard(donations);
  const firstDonor = getFirstDonor(donations);
  const topDonor = sorted[0] ?? null;
  const hasNewTopDonor = Boolean(
    topDonor &&
      topDonor.id !== firstDonor.id &&
      !topDonor.isFirstDonor &&
      topDonor.amount > firstDonor.amount
  );
  return { sorted, firstDonor, topDonor, hasNewTopDonor };
}

/**
 * Formats share text replacing template tokens cleanly.
 */
export function buildShareMessage(
  template: string,
  progress: JourneyProgress,
  donorOverride?: { name: string; amount: number }
): string {
  if (donorOverride) {
    return `Maine abhi "${progress.currentDay}/${progress.totalDays}" 60-day ₹${progress.targetAmount.toLocaleString('en-IN')} journey mein ${formatInr(donorOverride.amount)} ka support diya hai! Ab tak ${formatInr(progress.raisedAmount)} jama ho gaye. Tum bhi saath do:`;
  }
  return template
    .replaceAll('{day}', String(progress.currentDay))
    .replaceAll('{totalDays}', String(progress.totalDays))
    .replaceAll('{raised}', progress.raisedAmount.toLocaleString('en-IN'))
    .replaceAll('{target}', progress.targetAmount.toLocaleString('en-IN'));
}

/**
 * Parses comma-separated preset amounts string from Admin Panel safely.
 */
export function parseQuickAmounts(raw: string): number[] {
  const nums = raw
    .split(',')
    .map((part) => Math.round(Number(part.trim())))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 1000000);
  const unique = Array.from(new Set(nums)).slice(0, 8);
  return unique.length > 0 ? unique : [51, 101, 251, 501];
}

/**
 * Validates optional external self-hosted YouPI-PG HTTPS URL.
 */
export function normalizeYoupiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed;
}

/**
 * Safe localStorage serialization/deserialization for active QR sessions.
 */
export function serializePendingQr(session: PendingQrSession): string {
  return JSON.stringify(session);
}

export function deserializePendingQr(raw: string | null): PendingQrSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingQrSession>;
    if (
      typeof parsed.amount !== 'number' ||
      !Number.isFinite(parsed.amount) ||
      parsed.amount < 1 ||
      typeof parsed.upiUri !== 'string' ||
      !parsed.upiUri.startsWith('upi://pay?') ||
      typeof parsed.upiId !== 'string' ||
      typeof parsed.payeeName !== 'string'
    ) {
      return null;
    }
    const now = Date.now();
    return {
      orderId:
        typeof parsed.orderId === 'string' && parsed.orderId.trim()
          ? parsed.orderId
          : generateOrderId(4, now),
      amount: parsed.amount,
      upiId: parsed.upiId,
      payeeName: parsed.payeeName,
      note: typeof parsed.note === 'string' ? parsed.note : 'Support 60 Day Journey',
      upiUri: parsed.upiUri,
      createdAtIso:
        typeof parsed.createdAtIso === 'string' ? parsed.createdAtIso : new Date(now).toISOString(),
      expiresAtMs:
        typeof parsed.expiresAtMs === 'number' && Number.isFinite(parsed.expiresAtMs)
          ? parsed.expiresAtMs
          : now + QR_SESSION_TTL_MS,
      referenceId: typeof parsed.referenceId === 'string' ? parsed.referenceId : '',
      donorName: typeof parsed.donorName === 'string' ? parsed.donorName : '',
      message: typeof parsed.message === 'string' ? parsed.message : '',
    };
  } catch {
    return null;
  }
}

export function savePendingQrToStorage(session: PendingQrSession): void {
  try {
    window.localStorage.setItem(PENDING_QR_STORAGE_KEY, serializePendingQr(session));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function loadPendingQrFromStorage(): PendingQrSession | null {
  try {
    return deserializePendingQr(window.localStorage.getItem(PENDING_QR_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function clearPendingQrFromStorage(): void {
  try {
    window.localStorage.removeItem(PENDING_QR_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
