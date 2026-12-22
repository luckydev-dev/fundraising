import React, { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { ShareRippleIcon } from './AnimatedIcons';

interface ShareBarProps {
  message: string;
  compact?: boolean;
}

export const ShareBar: React.FC<ShareBarProps> = ({ message, compact = false }) => {
  const [copied, setCopied] = useState(false);

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const fullText = `${message} ${shareUrl}`.trim();

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(message)}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(shareUrl)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: '60 Din Ka Safar',
          text: message,
          url: shareUrl,
        });
      } catch {
        // User cancelled share sheet
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className={compact ? 'flex flex-col gap-2.5' : 'flex flex-col items-center text-center gap-3'}>
      {!compact && (
        <div className="flex items-center justify-center gap-2">
          <ShareRippleIcon className="text-[#E5A93C] shrink-0" size={18} />
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
            <h3 className="text-sm font-semibold text-[#F4F3EF]">Doston ke saath share karo</h3>
            <p className="text-xs text-[#9E9DA6]">Ek share naye supporter tak ye safar pahuncha sakta hai.</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-lg bg-[#1A1A20] border border-[#282832] hover:border-[#4ADE80]/55 text-xs font-medium text-[#E4E3DD] hover:text-[#4ADE80] transition-colors whitespace-nowrap"
        >
          WhatsApp
        </a>
        <a
          href={telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-lg bg-[#1A1A20] border border-[#282832] hover:border-[#60A5FA]/55 text-xs font-medium text-[#E4E3DD] hover:text-[#93C5FD] transition-colors whitespace-nowrap"
        >
          Telegram
        </a>
        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-lg bg-[#1A1A20] border border-[#282832] hover:border-[#E4E3DD]/45 text-xs font-medium text-[#E4E3DD] hover:text-white transition-colors whitespace-nowrap"
        >
          X
        </a>
        <a
          href={facebookUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-lg bg-[#1A1A20] border border-[#282832] hover:border-[#818CF8]/55 text-xs font-medium text-[#E4E3DD] hover:text-[#C7D2FE] transition-colors whitespace-nowrap"
        >
          Facebook
        </a>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A1A20] border border-[#282832] hover:border-[#E5A93C]/55 text-xs font-medium text-[#E4E3DD] hover:text-[#E5A93C] transition-colors whitespace-nowrap cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E5A93C]/14 border border-[#E5A93C]/45 text-xs font-medium text-[#F0C26B] hover:bg-[#E5A93C]/24 transition-colors whitespace-nowrap cursor-pointer"
          aria-label="Share journey"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </button>
      </div>
    </div>
  );
};
