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
      <SheetContent side="left" className="flex flex-col border-slate-800 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-0 text-slate-100 sm:max-w-xs">
        <SheetTitle className="sr-only">Menu CarCare Pro</SheetTitle>
        <SheetDescription className="sr-only">Menu de navigation principal</SheetDescription>

        <div className="shrink-0 border-b border-white/10 p-4">
          <Link href="/" onClick={() => setIsOpen(false)} aria-label="CarCare Pro — accueil" className="flex items-center gap-3">
            <Image src="/car-care-logo.jpg" alt="" width={44} height={44} className="h-11 w-11 rounded-xl border border-white/15 object-cover shadow-lg" />
            <span>
              <span className="block text-lg font-bold text-white">CarCare Pro</span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-300">Gestion automobile</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Navigation principale" className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Menu principal</p>
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3 rounded-xl border px-3 py-3 text-sm font-semibold transition-colors',
                  isActive
                    ? 'border-emerald-300/20 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950'
                    : 'border-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.07] hover:text-white'
                )}
              >
                <span className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                  isActive ? 'bg-slate-950/10' : 'bg-white/[0.06]'
                )}>
                  <item.icon className={cn('h-5 w-5', isActive ? 'text-slate-950' : 'text-teal-300')} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-teal-300">
              {user.isAnonymous ? 'Compte invité' : 'Compte connecté'}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-slate-100" title={user.email ?? undefined}>
              {user.email ?? 'Compte invité'}
            </p>
            {user.isAnonymous && (
              <Link href="/settings" onClick={() => setIsOpen(false)} className="mt-3 block rounded-lg bg-white/[0.06] px-3 py-2 text-center text-xs font-semibold text-teal-200 hover:bg-white/10 hover:text-white">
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
