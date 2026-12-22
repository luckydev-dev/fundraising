import React, { useEffect, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import {
  subscribeVoice,
  toggleVoiceTrack,
  type VoiceState,
  type VoiceTrack,
} from '../utils/voiceNarrator';

interface VoiceButtonProps {
  track: VoiceTrack;
  label?: string;
  compact?: boolean;
  className?: string;
}

export const VoiceButton: React.FC<VoiceButtonProps> = ({
  track,
  label = 'Suno',
  compact = false,
  className = '',
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>({
    activeId: null,
    status: 'idle',
    error: null,
  });

  useEffect(() => subscribeVoice(setVoiceState), []);

  const isThis = voiceState.activeId === track.id;
  const isLoading = isThis && voiceState.status === 'loading';
  const isPlaying = isThis && voiceState.status === 'playing';
  const isError = isThis && voiceState.status === 'error';

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void toggleVoiceTrack(track)}
        aria-label={isPlaying ? `Stop ${track.label}` : `Listen to ${track.label}`}
        aria-pressed={isPlaying}
        className={`inline-flex items-center gap-1.5 rounded-full transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } font-medium ${
          isPlaying
            ? 'bg-[#E5A93C]/20 border-[#E5A93C]/65 text-[#F7D794]'
            : isError
              ? 'bg-[#F87171]/12 border-[#F87171]/40 text-[#FCA5A5]'
              : 'bg-[#17171C]/90 border-[#282832] text-[#CFCED6] hover:border-[#E5A93C]/55 hover:text-[#F5F4F0]'
        } ${className}`}
      >
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A93C]" />
        ) : isPlaying ? (
          <>
            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
              <span className="w-[2px] bg-[#E5A93C] rounded-full svg-eq-bar-1" />
              <span className="w-[2px] bg-[#E5A93C] rounded-full svg-eq-bar-2" />
              <span className="w-[2px] bg-[#E5A93C] rounded-full svg-eq-bar-3" />
            </span>
            <Square className="w-2.5 h-2.5 fill-current opacity-80" />
          </>
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-[#E5A93C]" />
        )}
        <span>{isLoading ? 'Loading…' : isPlaying ? 'Stop' : label}</span>
      </button>
      {isError && voiceState.error && (
        <span role="status" className="text-[11px] text-[#FCA5A5] max-w-[260px] leading-snug">
          {voiceState.error}
        </span>
      )}
    </span>
  );
};
