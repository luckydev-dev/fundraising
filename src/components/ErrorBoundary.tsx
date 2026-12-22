import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Kuch galat ho gaya.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0D0F] text-[#F4F3EF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#151518] border border-[#27272E] rounded-2xl p-6 text-center">
            <h2 className="text-xl font-semibold mb-2">Arre, kuch ruk gaya</h2>
            <p className="text-sm text-[#A1A0A8] mb-5">
              Page load karte waqt ek error aa gaya. Ek baar refresh karke try karo.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#E5A93C] text-[#0D0D0F] text-sm font-semibold hover:bg-[#F0C26B] transition-colors cursor-pointer"
            >
              Page Refresh Karo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
