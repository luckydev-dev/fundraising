import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Compass: Outer ring stays still; only the inner needle smoothly sways.
 */
export const JourneyCompassIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" opacity="0.85" />
    <path d="M12 2.5v1.8M12 19.7v1.8M2.5 12h1.8M19.7 12h1.8" opacity="0.45" />
    <g className="svg-compass-needle">
      <polygon points="12,5.6 14.1,12 12,18.4 9.9,12" fill="none" />
      <polygon points="12,5.6 14.1,12 9.9,12" fill="currentColor" opacity="0.9" />
    </g>
  </svg>
);

/**
 * Diya Flame: Clay lamp rests grounded; inner flame tongue flickers & core breathes.
 */
export const DiyaFlameIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4.5 15.2C5.2 18.8 8.3 21 12 21s6.8-2.2 7.5-5.8c-2.3.9-4.9 1.3-7.5 1.3s-5.2-.4-7.5-1.3Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path
      className="svg-diya-flame"
      d="M12 3.2c1.8 2.4 3.4 4.7 3.4 7a3.4 3.4 0 0 1-6.8 0c0-2.3 1.6-4.6 3.4-7Z"
      stroke="currentColor"
      strokeWidth="1.5"
      fill="currentColor"
      fillOpacity="0.28"
    />
    <circle className="svg-diya-core" cx="12" cy="10.4" r="1.4" fill="currentColor" />
  </svg>
);

/**
 * Calendar Day Flip: Frame sits firm; inner top strip subtly peels/ticks forward.
 */
export const CalendarFlipIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M8 3.2v3.3M16 3.2v3.3" />
    <path d="M3.5 9.5h17" opacity="0.6" />
    <rect
      className="svg-calendar-page"
      x="7.2"
      y="12.2"
      width="9.6"
      height="5.2"
      rx="1"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="none"
    />
    <circle className="svg-calendar-page" cx="12" cy="14.8" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

/**
 * Rupee Coin Shimmer: Coin stays steady; clipped glint sweeps across the ₹ mark.
 */
export const RupeeSparkIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <clipPath id="coin-clip-mask">
        <circle cx="12" cy="12" r="8.8" />
      </clipPath>
    </defs>
    <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.65" />
    <g clipPath="url(#coin-clip-mask)">
      <path
        className="svg-coin-glint"
        d="M6 2L11 2L5 22L0 22Z"
        fill="currentColor"
        fillOpacity="0.28"
      />
    </g>
    <path
      d="M8.8 7.8h6.4M8.8 10.6h6.4M10.4 7.8c2.2 0 3.2 1.1 3.2 2.8s-1.2 2.8-3.8 2.8l3.7 3.8"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * QR Scan: Corner brackets stay locked; only the horizontal laser beam glides up & down.
 */
export const QrScanIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5" />
    <rect x="7.5" y="7.5" width="3" height="3" rx="0.5" opacity="0.55" />
    <rect x="13.5" y="7.5" width="3" height="3" rx="0.5" opacity="0.55" />
    <rect x="7.5" y="13.5" width="3" height="3" rx="0.5" opacity="0.55" />
    <path d="M13.5 14.5h3M15 16.5h1.5" opacity="0.55" />
    <line className="svg-qr-beam" x1="5.5" y1="12" x2="18.5" y2="12" strokeWidth="1.8" />
  </svg>
);

/**
 * Crown First Supporter: Crown frame rests solid; three gems twinkle sequentially.
 */
export const CrownFirstIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4.2 17.2 3 8.2l4.8 3.6L12 6.2l4.2 5.6L21 8.2l-1.2 9Z"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <path d="M5 19.6h14" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    <circle className="svg-crown-gem-1" cx="3" cy="7.2" r="1.3" fill="currentColor" />
    <circle className="svg-crown-gem-2" cx="12" cy="4.8" r="1.5" fill="currentColor" />
    <circle className="svg-crown-gem-3" cx="21" cy="7.2" r="1.3" fill="currentColor" />
  </svg>
);

/**
 * Verified Check Seal: Outer badge holds still; inner checkmark stroke draws in cleanly.
 */
export const CheckSealIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.2" fill="currentColor" fillOpacity="0.12" />
    <path className="svg-check-path" d="M8.2 12.2l2.6 2.6 5.2-5.4" strokeWidth="2.1" />
  </svg>
);

/**
 * Share Ripple: Core nodes stay anchored; outer ripple arcs radiate softly outward.
 */
export const ShareRippleIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    <circle className="svg-share-wave-1" cx="12" cy="12" r="5.6" opacity="0.7" />
    <circle className="svg-share-wave-2" cx="12" cy="12" r="8.8" opacity="0.45" />
  </svg>
);

/**
 * Shield Admin: Outer shield stays rigid; inner keyhole gently shifts/pulses.
 */
export const ShieldAdminIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3.2 19.5 6.4v5.3c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6.4L12 3.2Z" />
    <g className="svg-shield-core">
      <circle cx="12" cy="10.8" r="1.5" fill="currentColor" stroke="none" />
      <path d="M12 12.2v3.1" strokeWidth="1.8" />
    </g>
  </svg>
);

/**
 * Heart Pulse Line: Heart outline stays steady; inner pulse line flows smoothly across.
 */
export const HeartPulseIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 20s-7.4-4.6-8.9-9.1C2 7.5 4.2 4.5 7.5 4.5c2 0 3.6 1 4.5 2.4.9-1.4 2.5-2.4 4.5-2.4 3.3 0 5.5 3 4.4 6.4C19.4 15.4 12 20 12 20Z"
      fill="currentColor"
      fillOpacity="0.1"
    />
    <path
      className="svg-heart-line"
      d="M4.8 11.8h3.4l1.6-2.8 2.2 5.4 1.8-2.6h5.4"
      strokeWidth="1.7"
    />
  </svg>
);

/**
 * Trend Pace: Baseline chart stays flat; only the upward arrow tip gently nudges up.
 */
export const TrendPaceIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 19h16" opacity="0.45" />
    <path d="M5 15.5l4.2-4 3.2 2.5 5.6-6.2" />
    <path className="svg-trend-arrow" d="M14.5 7.8H18v3.5" strokeWidth="1.9" />
  </svg>
);

/**
 * Trophy Spotlight: Cup sits grounded; radiating top rays breathe subtly.
 */
export const TrophyRayIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M7.5 6h9v4.5a4.5 4.5 0 0 1-9 0V6Z" fill="currentColor" fillOpacity="0.12" />
    <path d="M7.5 7.8H5.2a2 2 0 0 0 2.3 3.2M16.5 7.8h2.3a2 2 0 0 1-2.3 3.2" />
    <path d="M12 15v3.5M8.8 19.5h6.4" />
    <path className="svg-trophy-ray" d="M12 2.4v1.4M6.8 3.6l.9 1M17.2 3.6l-.9 1" strokeWidth="1.6" />
  </svg>
);

/**
 * Gateway Pulse: Outer node ring stays steady; inner payment arc glides around continuously.
 */
export const GatewayPulseIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.5" opacity="0.28" />
    <circle className="svg-gateway-arc" cx="12" cy="12" r="8.5" />
    <path d="M9.5 12h5M12 9.5l2.5 2.5-2.5 2.5" strokeWidth="1.6" />
  </svg>
);

