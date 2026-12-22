import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CampaignSettings,
  DonationRecord,
  DonationStatus,
  PaymentGatewayMode,
} from '../types/donation';
import {
  DEFAULT_UPI_PATTERN,
  FIRST_DONOR_DOC_ID,
  HTTPS_URL_PATTERN,
  ISO_DATE_PATTERN,
  createDefaultSettings,
  createFirstDonorRecord,
  formatHumanDate,
  generateOrderId,
  normalizeYoupiBaseUrl,
} from '../utils/journeyMath';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

const SETTINGS_COLLECTION = 'settings';
const SETTINGS_DOC_ID = 'campaign';
const DONATIONS_COLLECTION = 'donations';

/**
 * Sanitizes settings before writing to Firestore so payload strictly adheres to firebase-blueprint.json.
 */
function sanitizeSettingsPayload(raw: CampaignSettings): Omit<CampaignSettings, 'updatedAt'> {
  const defaults = createDefaultSettings();
  const upiId = raw.upiId.trim().slice(0, 100);
  if (!DEFAULT_UPI_PATTERN.test(upiId)) {
    throw new Error('Valid UPI ID daalo (jaise yourname@okaxis ya number@paytm).');
  }
  const startDate = raw.startDate.trim().slice(0, 10);
  if (!ISO_DATE_PATTERN.test(startDate)) {
    throw new Error('Valid start date chuno (YYYY-MM-DD).');
  }

  const youpiBaseUrl = normalizeYoupiBaseUrl(raw.youpiBaseUrl || '').slice(0, 240);
  if (youpiBaseUrl && !HTTPS_URL_PATTERN.test(youpiBaseUrl)) {
    throw new Error('YouPI-PG URL https:// se start hona chahiye.');
  }

  const paymentMode: PaymentGatewayMode = raw.paymentMode === 'youpi_pg' ? 'youpi_pg' : 'direct_upi';
  const targetAmount = Math.min(100000000, Math.max(100, Math.round(Number(raw.targetAmount) || 25000)));
  const totalDays = Math.min(365, Math.max(1, Math.round(Number(raw.totalDays) || 60)));
  const offlineOffsetAmount = Math.min(
    100000000,
    Math.max(0, Math.round(Number(raw.offlineOffsetAmount) || 0))
  );
  const quickAmounts = (Array.isArray(raw.quickAmounts) ? raw.quickAmounts : defaults.quickAmounts)
    .map((n) => Math.min(1000000, Math.max(1, Math.round(Number(n)))))
    .filter((n) => Number.isFinite(n))
    .slice(0, 8);

  return {
    upiId,
    payeeName: (raw.payeeName.trim() || defaults.payeeName).slice(0, 80),
    upiNote: (raw.upiNote.trim() || defaults.upiNote).slice(0, 80),
    creatorName: (raw.creatorName.trim() || defaults.creatorName).slice(0, 80),
    heroTitle: (raw.heroTitle.trim() || defaults.heroTitle).slice(0, 120),
    heroSubtitle: (raw.heroSubtitle.trim() || defaults.heroSubtitle).slice(0, 320),
    storyText: raw.storyText.trim().slice(0, 1200),
    targetAmount,
    totalDays,
    startDate,
    quickAmounts: quickAmounts.length > 0 ? quickAmounts : defaults.quickAmounts,
    shareTemplate: (raw.shareTemplate.trim() || defaults.shareTemplate).slice(0, 400),
    thankYouNote: (raw.thankYouNote.trim() || defaults.thankYouNote).slice(0, 300),
    firstDonorTitle: (raw.firstDonorTitle.trim() || defaults.firstDonorTitle).slice(0, 80),
    firstDonorNote: raw.firstDonorNote.trim().slice(0, 300),
    showFirstDonorProof: Boolean(raw.showFirstDonorProof),
    offlineOffsetAmount,
    paymentMode,
    youpiBaseUrl,
    youpiMerchantKey: (raw.youpiMerchantKey || '').trim().slice(0, 160),
  };
}

/**
 * Real-time subscription to /settings/campaign. Never writes inside onSnapshot.
 */
export function subscribeCampaignSettings(
  onData: (settings: CampaignSettings) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `${SETTINGS_COLLECTION}/${SETTINGS_DOC_ID}`;
  const ref = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(createDefaultSettings());
        return;
      }
      const data = snapshot.data() as Partial<CampaignSettings>;
      const defaults = createDefaultSettings();
      onData({
        upiId: typeof data.upiId === 'string' ? data.upiId : defaults.upiId,
        payeeName: typeof data.payeeName === 'string' ? data.payeeName : defaults.payeeName,
        upiNote: typeof data.upiNote === 'string' ? data.upiNote : defaults.upiNote,
        creatorName: typeof data.creatorName === 'string' ? data.creatorName : defaults.creatorName,
        heroTitle: typeof data.heroTitle === 'string' ? data.heroTitle : defaults.heroTitle,
        heroSubtitle: typeof data.heroSubtitle === 'string' ? data.heroSubtitle : defaults.heroSubtitle,
        storyText: typeof data.storyText === 'string' ? data.storyText : defaults.storyText,
        targetAmount: typeof data.targetAmount === 'number' ? data.targetAmount : defaults.targetAmount,
        totalDays: typeof data.totalDays === 'number' ? data.totalDays : defaults.totalDays,
        startDate: typeof data.startDate === 'string' ? data.startDate : defaults.startDate,
        quickAmounts:
          Array.isArray(data.quickAmounts) && data.quickAmounts.length > 0
            ? data.quickAmounts.map(Number)
            : defaults.quickAmounts,
        shareTemplate: typeof data.shareTemplate === 'string' ? data.shareTemplate : defaults.shareTemplate,
        thankYouNote: typeof data.thankYouNote === 'string' ? data.thankYouNote : defaults.thankYouNote,
        firstDonorTitle:
          typeof data.firstDonorTitle === 'string' ? data.firstDonorTitle : defaults.firstDonorTitle,
        firstDonorNote:
          typeof data.firstDonorNote === 'string' ? data.firstDonorNote : defaults.firstDonorNote,
        showFirstDonorProof:
          typeof data.showFirstDonorProof === 'boolean'
            ? data.showFirstDonorProof
            : defaults.showFirstDonorProof,
        offlineOffsetAmount:
          typeof data.offlineOffsetAmount === 'number'
            ? data.offlineOffsetAmount
            : defaults.offlineOffsetAmount,
        paymentMode: data.paymentMode === 'youpi_pg' ? 'youpi_pg' : 'direct_upi',
        youpiBaseUrl: typeof data.youpiBaseUrl === 'string' ? data.youpiBaseUrl : '',
        youpiMerchantKey: typeof data.youpiMerchantKey === 'string' ? data.youpiMerchantKey : '',
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      onError?.(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged via handleFirestoreError; caller handles UI fallback
      }
    }
  );
}

/**
 * Real-time subscription to /donations (bounded to 150 newest records).
 */
export function subscribeDonations(
  onData: (donations: DonationRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = DONATIONS_COLLECTION;
  const q = query(
    collection(db, DONATIONS_COLLECTION),
    where('status', 'in', ['pending', 'confirmed', 'rejected']),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DonationRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          donorName: String(d.donorName ?? 'Supporter'),
          amount: Number(d.amount ?? 0),
          referenceId: String(d.referenceId ?? ''),
          orderId: String(d.orderId ?? ''),
          message: String(d.message ?? ''),
          status: (d.status === 'confirmed' || d.status === 'rejected' ? d.status : 'pending') as DonationStatus,
          dayNumber: Number(d.dayNumber ?? 1),
          isFirstDonor: Boolean(d.isFirstDonor),
          proofImageUrl: String(d.proofImageUrl ?? ''),
          dateLabel: String(d.dateLabel ?? ''),
          createdAt: d.createdAt,
          confirmedAt: d.confirmedAt ?? null,
          isLocalSeed: false,
        };
      });
      items.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | null)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | null)?.seconds ?? 0;
        return bSec - aSec;
      });
      onData(items);
    },
    (error) => {
      onError?.(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function saveCampaignSettings(next: CampaignSettings): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${SETTINGS_DOC_ID}`;
  const clean = sanitizeSettingsPayload(next);
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitDonation(input: {
  donorName: string;
  amount: number;
  referenceId: string;
  orderId?: string;
  message: string;
  dayNumber: number;
  status?: 'pending' | 'confirmed';
}): Promise<string> {
  const path = DONATIONS_COLLECTION;
  const status = input.status === 'confirmed' ? 'confirmed' : 'pending';
  const payload = {
    donorName: input.donorName.trim().slice(0, 80),
    amount: Math.min(10000000, Math.max(1, Math.round(input.amount * 100) / 100)),
    referenceId: input.referenceId.trim().slice(0, 64),
    orderId: (input.orderId?.trim() || generateOrderId(input.dayNumber)).slice(0, 64),
    message: input.message.trim().slice(0, 280),
    status,
    dayNumber: Math.min(365, Math.max(1, Math.round(input.dayNumber))),
    isFirstDonor: false,
    proofImageUrl: '',
    dateLabel: formatHumanDate(new Date()).slice(0, 40),
    createdAt: serverTimestamp(),
    confirmedAt: status === 'confirmed' ? serverTimestamp() : null,
  };
  try {
    const ref = await addDoc(collection(db, DONATIONS_COLLECTION), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addManualDonation(input: {
  donorName: string;
  amount: number;
  referenceId: string;
  message: string;
  dayNumber: number;
  status: 'pending' | 'confirmed';
  dateLabel?: string;
}): Promise<string> {
  const path = DONATIONS_COLLECTION;
  const payload = {
    donorName: input.donorName.trim().slice(0, 80),
    amount: Math.min(10000000, Math.max(1, Math.round(input.amount * 100) / 100)),
    referenceId: (input.referenceId.trim() || `MANUAL-${Date.now()}`).slice(0, 64),
    orderId: generateOrderId(input.dayNumber).slice(0, 64),
    message: input.message.trim().slice(0, 280),
    status: input.status,
    dayNumber: Math.min(365, Math.max(1, Math.round(input.dayNumber))),
    isFirstDonor: false,
    proofImageUrl: '',
    dateLabel: (input.dateLabel?.trim() || formatHumanDate(new Date())).slice(0, 40),
    createdAt: serverTimestamp(),
    confirmedAt: input.status === 'confirmed' ? serverTimestamp() : null,
  };
  try {
    const ref = await addDoc(collection(db, DONATIONS_COLLECTION), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setDonationStatus(id: string, status: DonationStatus): Promise<void> {
  const path = `${DONATIONS_COLLECTION}/${id}`;
  try {
    if (id === FIRST_DONOR_DOC_ID && status !== 'confirmed') {
      await ensureFirstDonorInDb();
    }
    await updateDoc(doc(db, DONATIONS_COLLECTION, id), {
      status,
      confirmedAt: status === 'confirmed' ? serverTimestamp() : null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDonationDetails(
  id: string,
  updates: {
    donorName: string;
    amount: number;
    referenceId: string;
    orderId?: string;
    message: string;
    dayNumber: number;
    isFirstDonor: boolean;
    proofImageUrl: string;
    dateLabel: string;
  }
): Promise<void> {
  const path = `${DONATIONS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, DONATIONS_COLLECTION, id), {
      donorName: updates.donorName.trim().slice(0, 80),
      amount: Math.min(10000000, Math.max(1, Math.round(updates.amount * 100) / 100)),
      referenceId: updates.referenceId.trim().slice(0, 64),
      orderId: (updates.orderId?.trim() || '').slice(0, 64),
      message: updates.message.trim().slice(0, 280),
      dayNumber: Math.min(365, Math.max(1, Math.round(updates.dayNumber))),
      isFirstDonor: Boolean(updates.isFirstDonor),
      proofImageUrl: updates.proofImageUrl.trim().slice(0, 300),
      dateLabel: updates.dateLabel.trim().slice(0, 40),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeDonation(id: string): Promise<void> {
  const path = `${DONATIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, DONATIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function ensureFirstDonorInDb(): Promise<void> {
  const seed = createFirstDonorRecord();
  const path = `${DONATIONS_COLLECTION}/${FIRST_DONOR_DOC_ID}`;
  try {
    await setDoc(doc(db, DONATIONS_COLLECTION, FIRST_DONOR_DOC_ID), {
      donorName: seed.donorName,
      amount: seed.amount,
      referenceId: seed.referenceId,
      orderId: seed.orderId,
      message: seed.message,
      status: 'confirmed',
      dayNumber: seed.dayNumber,
      isFirstDonor: true,
      proofImageUrl: seed.proofImageUrl,
      dateLabel: seed.dateLabel,
      createdAt: serverTimestamp(),
      confirmedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
