export type DonationStatus = 'pending' | 'confirmed' | 'rejected';

export type PaymentGatewayMode = 'direct_upi' | 'youpi_pg';

export interface CampaignSettings {
  upiId: string;
  payeeName: string;
  upiNote: string;
  creatorName: string;
  heroTitle: string;
  heroSubtitle: string;
  storyText: string;
  targetAmount: number;
  totalDays: number;
  startDate: string; // YYYY-MM-DD
  quickAmounts: number[];
  shareTemplate: string;
  thankYouNote: string;
  firstDonorTitle: string;
  firstDonorNote: string;
  showFirstDonorProof: boolean;
  offlineOffsetAmount: number;
  paymentMode: PaymentGatewayMode;
  youpiBaseUrl: string;
  youpiMerchantKey: string;
  updatedAt?: unknown;
}

export interface DonationRecord {
  id: string;
  donorName: string;
  amount: number;
  referenceId: string;
  orderId: string;
  message: string;
  status: DonationStatus;
  dayNumber: number;
  isFirstDonor: boolean;
  proofImageUrl: string;
  dateLabel: string;
  createdAt?: unknown;
  confirmedAt?: unknown;
  isLocalSeed?: boolean;
}

export interface PendingQrSession {
  orderId: string;
  amount: number;
  upiId: string;
  payeeName: string;
  note: string;
  upiUri: string;
  createdAtIso: string;
  expiresAtMs: number;
  referenceId: string;
  donorName: string;
  message: string;
}

export interface JourneyProgress {
  currentDay: number;
  totalDays: number;
  daysLeft: number;
  dayProgressPct: number;
  raisedAmount: number;
  targetAmount: number;
  remainingAmount: number;
  raisedPct: number;
  dailyRequiredPace: number;
  supporterCount: number;
}

export interface MilestoneItem {
  label: string;
  amount: number;
  reached: boolean;
  isNext: boolean;
}
