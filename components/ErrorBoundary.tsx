import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare readonly props: { children: React.ReactNode };
  state: ErrorBoundaryState = { hasError: false, message: '' };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('AuraNav ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white dark:bg-navy-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl p-6 space-y-4 shadow-xl">
            <h1 className="text-base font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
              <i className="fas fa-exclamation-triangle"></i>
              <span>AuraNav Recovery Notice</span>
            </h1>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Something went wrong while updating your navigation session. Your saved Trips and
              settings remain safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
            >
              Reload AuraNav
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
