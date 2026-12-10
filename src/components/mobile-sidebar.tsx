'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Car, BarChart3, Bot, FileText, Settings } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useAuth } from '@/context/auth-context';

const navItems = [
  { href: '/', label: 'Mes Véhicules', icon: Car },
  { href: '/reports', label: 'Rapports', icon: BarChart3 },
  { href: '/ai-assistant', label: 'Assistant IA', icon: Bot },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/settings', label: 'Paramètres', icon: Settings },
];

export function MobileSidebarTrigger() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();

  if (!user) return null;

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button size="icon" variant="outline" className="h-8 w-8 shrink-0 sm:h-10 sm:w-10 lg:hidden">
          <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
          <span className="sr-only">Ouvrir le menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex flex-col border-slate-200/80 bg-gradient-to-b from-slate-50 via-[#F8FAFC] to-emerald-50/40 p-0 text-slate-700 sm:max-w-xs">
        <SheetTitle className="sr-only">Menu CarCare Pro</SheetTitle>
        <SheetDescription className="sr-only">Menu de navigation principal</SheetDescription>

        <div className="shrink-0 border-b border-slate-200/80 p-4">
          <Link href="/" onClick={() => setIsOpen(false)} aria-label="CarCare Pro — accueil" className="group flex items-center gap-3">
            <Image src="/car-care-logo.jpg" alt="" width={44} height={44} className="h-11 w-11 rounded-xl border border-slate-200/80 object-cover shadow-sm transition-transform duration-200 group-hover:scale-105" />
            <span>
              <span className="block text-lg font-bold text-slate-900">CarCare Pro</span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">Gestion automobile</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Navigation principale" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-4">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Menu principal</p>
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-200 ease-out active:scale-[0.98]',
                  isActive
                    ? 'border-emerald-400/30 bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/20'
                    : 'border-transparent text-slate-600 hover:translate-x-1 hover:border-slate-200/80 hover:bg-white hover:text-slate-900 hover:shadow-sm'
                )}
              >
                <span className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ease-out group-hover:scale-105',
                  isActive ? 'bg-white/20' : 'border border-slate-200/60 bg-slate-100/80 group-hover:border-emerald-200/80 group-hover:bg-emerald-50'
                )}>
                  <item.icon className={cn('h-5 w-5 transition-transform duration-200 ease-out group-hover:scale-110', isActive ? 'text-white' : 'text-slate-500 group-hover:text-emerald-600')} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-200/80 p-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-600">
              {user.isAnonymous ? 'Compte invité' : 'Compte connecté'}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-slate-800" title={user.email ?? undefined}>
              {user.email ?? 'Compte invité'}
            </p>
            {user.isAnonymous && (
              <Link href="/settings" onClick={() => setIsOpen(false)} className="mt-3 block rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700 transition-all duration-200 hover:bg-emerald-100 hover:text-emerald-800 active:scale-[0.98]">
                Sécuriser mes données
              </Link>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export { MobileSidebarTrigger as MobileSidebar };
