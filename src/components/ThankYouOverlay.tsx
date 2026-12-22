import React, { useEffect, useRef, useState } from 'react';
import { PartyPopper, Volume2, VolumeX, X } from 'lucide-react';
import { formatInr } from '../utils/journeyMath';
import { VOICE_SCRIPTS } from '../utils/voiceNarrator';
import {
  isCelebrationSoundMuted,
  playDonationCongoSound,
  setCelebrationSoundMuted,
} from '../utils/celebrationSound';
import { CheckSealIcon, DiyaFlameIcon, HeartPulseIcon } from './AnimatedIcons';
import { ShareBar } from './ShareBar';
import { VoiceButton } from './VoiceButton';

interface ThankYouOverlayProps {
  donorName: string;
  amount: number;
  referenceId: string;
  note: string;
  shareMessage: string;
  onClose: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
}

const PALETTE = ['#E5A93C', '#F0C26B', '#4ADE80', '#C2185B', '#F4F3EF', '#FDE68A'];

export const ThankYouOverlay: React.FC<ThankYouOverlayProps> = ({
  donorName,
  amount,
  referenceId,
  note,
  shareMessage,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isCelebrationSoundMuted());

  useEffect(() => {
    playDonationCongoSound();
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const burst = (originX: number, originY: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.6 + Math.random() * 6.5;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          size: 4 + Math.random() * 5,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.2,
          life: 0,
          maxLife: 100 + Math.random() * 55,
        });
      }
    };

    burst(canvas.width * 0.5, canvas.height * 0.36, 70);
    const secondBurst = window.setTimeout(() => {
      burst(canvas.width * 0.28, canvas.height * 0.42, 36);
      burst(canvas.width * 0.72, canvas.height * 0.42, 36);
    }, 300);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.vx *= 0.985;
        p.rot += p.vrot;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.58);
        ctx.restore();
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
        }
      }
      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(secondBurst);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const firstName = donorName.trim().split(' ')[0] || 'dost';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="thank-you-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/78 backdrop-blur-sm"
    >
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 w-full h-full" />

      <div className="relative z-10 max-w-md w-full max-h-[92vh] overflow-y-auto bg-[#131317] border border-[#E5A93C]/45 rounded-2xl p-6 text-center animate-modal-pop">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close thank you modal"
          className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-[#1A1A20] border border-[#2A2A33] flex items-center justify-center text-[#A1A0A8] hover:text-[#F4F3EF] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center justify-center gap-3 mb-3">
          <DiyaFlameIcon className="text-[#E5A93C]" size={26} />
          <CheckSealIcon className="text-[#4ADE80]" size={36} />
          <HeartPulseIcon className="text-[#F472B6]" size={26} />
        </div>

        <h2 id="thank-you-title" className="text-2xl sm:text-3xl font-semibold text-[#F4F3EF] tracking-tight">
          Dil se shukriya, {firstName}!
        </h2>

        <p className="mt-1.5 font-mono text-2xl font-semibold text-[#4ADE80] tabular-nums">
          + {formatInr(amount)}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <VoiceButton
            label="Sun lo dil se shukriya"
            track={{
              id: `thankyou-${referenceId}`,
              label: 'thank you message',
              text: VOICE_SCRIPTS.thankYou(donorName, amount),
              style: 'Warm, genuinely grateful Indian voice speaking natural Hinglish, joyful and heartfelt studio clarity',
            }}
          />

          <button
            type="button"
            onClick={() => playDonationCongoSound({ force: true })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#4ADE80]/12 hover:bg-[#4ADE80]/20 border border-[#4ADE80]/35 text-[11.5px] font-medium text-[#86EFAC] transition-colors cursor-pointer"
            title="Play celebration chime again"
          >
            <PartyPopper className="w-3.5 h-3.5" />
            <span>Congo!</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !soundMuted;
              setSoundMuted(next);
              setCelebrationSoundMuted(next);
              if (!next) {
                playDonationCongoSound({ force: true });
              }
            }}
            aria-label={soundMuted ? 'Unmute celebration sound' : 'Mute celebration sound'}
            className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] inline-flex items-center justify-center text-[#A2A1AA] hover:text-[#F4F3EF] transition-colors cursor-pointer"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        <p className="mt-3 text-xs sm:text-sm text-[#B8B7BF] leading-relaxed">{note}</p>

        <p className="mt-3 text-xs text-[#A1A0A8]">
          Saved Ref ID:{' '}
          <span className="font-mono text-[#F4F3EF] select-all break-all">{referenceId}</span>
        </p>

        <div className="mt-5 pt-4 border-t border-[#23232A] text-left">
          <p className="text-[11px] text-[#A1A0A8] mb-2 text-center">
            Apne support ko share karo:
          </p>
          <div className="flex justify-center">
            <ShareBar message={shareMessage} compact />
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full h-11 rounded-xl bg-[#E5A93C] hover:bg-[#F2CA79] text-[#0B0B0E] text-sm font-semibold transition-colors cursor-pointer"
        >
          Safar par wapas chalo
        </button>
      </div>
    </div>
  );
};
