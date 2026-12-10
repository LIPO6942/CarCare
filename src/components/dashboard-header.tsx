import type { ReactNode } from 'react';
import { Gauge } from 'lucide-react';
import { MobileSidebarTrigger } from './mobile-sidebar';

type DashboardHeaderProps = {
  title: string;
  description?: string;
  children?: ReactNode;
  showLogo?: boolean;
};

export function DashboardHeader({ title, description, children, showLogo = false }: DashboardHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 bg-gradient-to-r from-white via-white to-emerald-50/40 px-2.5 py-2.5 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
        <MobileSidebarTrigger />
        {showLogo && (
          <div
            aria-hidden="true"
            className="flex items-center justify-center h-8 w-8 sm:h-11 sm:w-11 rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 shadow-sm shrink-0"
          >
            <Gauge className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        )}
        <div className="grid gap-0 sm:gap-0.5 min-w-0">
          <h1 className="text-sm xs:text-base sm:text-2xl lg:text-3xl font-bold tracking-tight whitespace-nowrap overflow-visible">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-muted-foreground truncate hidden sm:block">
              {description}
            </p>
          )}
        </div>
      </div>
      {children && (
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {children}
        </div>
      )}
    </header>
  );
}
