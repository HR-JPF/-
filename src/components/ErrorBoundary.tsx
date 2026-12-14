import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'حدث خطأ غير متوقع أثناء الاتصال بقاعدة البيانات أو عرض الصفحة.';
    if (error?.message?.includes('permission-denied') || error?.message?.includes('PERMISSION_DENIED')) {
      friendly = 'لا تملك الصلاحية الكافية لتنفيذ هذا الإجراء في قاعدة البيانات السحابية.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-background text-on-surface flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-surface-container-lowest border border-border-subtle rounded-lg p-6 shadow-md text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-lg bg-vacant-surface text-on-vacant-surface flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                error_outline
              </span>
            </div>
            <h2 className="font-headline text-headline-md text-on-surface">
              تعذر إكمال العملية
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-secondary transition-colors cursor-pointer"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
