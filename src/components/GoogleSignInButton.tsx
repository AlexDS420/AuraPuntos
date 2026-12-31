import React, { useEffect, useState } from 'react';

export function useGoogleAuthEnabled() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/config', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return false;
        const config = await response.json() as { googleEnabled?: unknown };
        return config.googleEnabled === true;
      })
      .catch(() => false)
      .then((isEnabled) => { if (active) setEnabled(isEnabled); });
    return () => { active = false; };
  }, []);

  return enabled;
}

interface GoogleSignInButtonProps {
  label: string;
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  enabled?: boolean;
  className?: string;
}

export function GoogleSignInButton({
  label,
  onClick,
  loading = false,
  disabled = false,
  enabled = false,
  className = '',
}: GoogleSignInButtonProps) {
  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border border-black/14 bg-white px-4 text-[14px] font-semibold text-[#1f1f1f] shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-all hover:bg-[#f8f9fa] hover:shadow-[0_2px_6px_rgba(0,0,0,0.08)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
        />
      </svg>
      <span>{loading ? 'Conectando con Gmail…' : label}</span>
    </button>
  );
}
