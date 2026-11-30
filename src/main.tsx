import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[Generative Memory UI Error]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-8 bg-[#E6E3DA] text-[#141414]">
          <div className="max-w-md space-y-4">
            <h1 className="font-sans text-2xl font-normal text-[#141414]">Generative Memory</h1>
            <p className="text-sm leading-relaxed text-[#3A3832]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="border border-[#141414] bg-[#141414] px-4 py-2 text-xs font-bold text-[#E6E3DA] hover:bg-[#E6E3DA] hover:text-[#141414]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>,
  );
}
