import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { validateNewAdminPassword } from '../utils/routeUtils';

interface AdminGateProps {
  onUnlock: (token: string, mode: 'env' | 'db') => void;
  onBack: () => void;
}

export const AdminGate: React.FC<AdminGateProps> = ({ onUnlock, onBack }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean; mode?: string }) => {
        if (!active) return;
        setNeedsSetup(data.mode === 'unconfigured' || data.configured === false);
        setStatusLoading(false);
        window.setTimeout(() => inputRef.current?.focus(), 80);
      })
      .catch(() => {
        if (!active) return;
        setStatusLoading(false);
        setError('Server connection check fail ho gaya. Dubara try karo.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  const triggerShake = () => {
    setShake(true);
    window.setTimeout(() => setShake(false), 450);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setError(null);

    if (needsSetup) {
      const check = validateNewAdminPassword(password, confirmPassword);
      if (!check.valid) {
        setError(check.error || 'Valid password enter karo.');
        triggerShake();
        return;
      }
    } else if (!password.trim()) {
      setError('Password daalna zaroori hai.');
      triggerShake();
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        mode?: 'env' | 'db';
        error?: string;
        retryAfterSec?: number;
        needsSetup?: boolean;
      };

      if (payload.needsSetup) {
        setNeedsSetup(true);
      }

      if (!resp.ok || !payload.token) {
        setError(payload.error || 'Galat password. Dobara try karo.');
        if (typeof payload.retryAfterSec === 'number' && payload.retryAfterSec > 0) {
          setLockSeconds(payload.retryAfterSec);
        }
        triggerShake();
        setSubmitting(false);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onUnlock(payload.token, payload.mode === 'env' ? 'env' : 'db');
    } catch {
      setError('Network error — server se connect nahi ho paaya.');
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Subtle ambient glow behind liquid-glass lock card */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center -z-10"
      >
        <div className="w-[480px] h-[360px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(229,169,60,0.16),rgba(194,24,91,0.06)_50%,transparent_75%)] blur-3xl ambient-hero-glow" />
      </div>

      <div className={`w-full max-w-[380px] ${shake ? 'animate-shake-x' : ''}`}>
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 text-xs text-[#9E9DA6] hover:text-[#F4F3EF] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Safar par wapas jao</span>
        </button>

        <div className="liquid-glass-card rounded-3xl p-6 sm:p-7 flex flex-col gap-5">
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#E5A93C]/28 to-[#C2185B]/16 border border-white/15 flex items-center justify-center shadow-inner">
              {needsSetup ? (
                <KeyRound className="w-5 h-5 text-[#F2CA79]" />
              ) : (
                <Lock className="w-5 h-5 text-[#F2CA79]" />
              )}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-[#F5F4F0] tracking-tight">
                {needsSetup ? 'Admin Password Set Karo' : 'Admin Access'}
              </h1>
              <p className="text-xs text-[#A2A1AA] mt-1">
                {needsSetup
                  ? 'Pehli baar setup — password encrypted hash ke saath database mein save hoga.'
                  : 'Dashboard unlock karne ke liye apna private passcode enter karo.'}
              </p>
            </div>
          </div>

          {statusLoading ? (
            <div className="py-8 flex flex-col items-center gap-2 text-xs text-[#8E8D96]">
              <div className="w-5 h-5 rounded-full border-2 border-[#E5A93C]/30 border-t-[#E5A93C] animate-spin" />
              <span>Security check ho raha hai...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
              <div>
                <label htmlFor="admin-passcode-input" className="block text-xs text-[#B5B4BC] mb-1.5">
                  {needsSetup ? 'Naya Admin Password' : 'Passcode'}
                </label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    id="admin-passcode-input"
                    type={showPass ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={lockSeconds > 0 || submitting}
                    placeholder={needsSetup ? 'Kam se kam 4 chars' : '••••'}
                    className="w-full h-11 pl-4 pr-11 rounded-xl bg-black/40 border border-white/12 text-base font-mono tracking-widest text-[#F5F4F0] placeholder:text-[#5E5D66] placeholder:tracking-normal focus:outline-none focus:border-[#E5A93C]/80 focus:ring-2 focus:ring-[#E5A93C]/20 transition-all disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#8C8B94] hover:text-[#F4F3EF] transition-colors cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="admin-passcode-confirm" className="block text-xs text-[#B5B4BC] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="admin-passcode-confirm"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                    placeholder="Dobara enter karo"
                    className="w-full h-11 px-4 rounded-xl bg-black/40 border border-white/12 text-base font-mono tracking-widest text-[#F5F4F0] placeholder:text-[#5E5D66] placeholder:tracking-normal focus:outline-none focus:border-[#E5A93C]/80 focus:ring-2 focus:ring-[#E5A93C]/20 transition-all"
                  />
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-xs text-[#FCA5A5] bg-[#F87171]/10 border border-[#F87171]/30 rounded-xl px-3.5 py-2.5 text-center"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || lockSeconds > 0}
                className="mt-1 h-11 w-full rounded-xl bg-gradient-to-b from-[#F2CA79] to-[#E5A93C] hover:from-[#F6D792] hover:to-[#EBB34E] disabled:opacity-55 text-[#0B0B0E] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-[0_8px_24px_-8px_rgba(229,169,60,0.65)] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {lockSeconds > 0
                    ? `Locked (${lockSeconds}s)`
                    : submitting
                      ? 'Checking...'
                      : needsSetup
                        ? 'Save & Unlock'
                        : 'Unlock Admin'}
                </span>
              </button>
            </form>
          )}

          <p className="text-[11px] text-[#7F7E88] text-center leading-relaxed">
            Salted PBKDF2-SHA256 verification · 5 galat tries par 30s auto-lock
          </p>
        </div>
      </div>
    </div>
  );
};
