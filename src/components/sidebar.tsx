'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Car, BarChart3, Bot, FileText, Settings, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';

const navItems = [
  { href: '/', label: 'Mes Véhicules', icon: Car },
  { href: '/reports', label: 'Rapports', icon: BarChart3 },
  { href: '/ai-assistant', label: 'Assistant IA', icon: Bot },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/settings', label: 'Paramètres', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!user) return null;

  const isAnonymous = user.isAnonymous;
  const displayName = user.email ?? (isAnonymous ? 'Compte invité' : 'Adresse e-mail indisponible');
  const avatarLetter = user.email?.[0]?.toUpperCase();

  return (
    <aside className="flex h-full min-h-0 max-h-screen flex-col bg-gradient-to-b from-slate-50 via-[#F8FAFC] to-emerald-50/40 text-slate-700">
      <div className="flex h-[76px] shrink-0 items-center border-b border-slate-200/80 px-5">
        <Link href="/" aria-label="CarCare Pro — accueil" className="group flex min-w-0 items-center gap-3.5 rounded-xl outline-none transition-transform duration-200 hover:scale-[1.01] focus-visible:ring-2 focus-visible:ring-emerald-500">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm transition-transform duration-200 group-hover:scale-105">
            <Image
              src="/car-care-logo.jpg"
              alt=""
              width={44}
              height={44}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-lg font-bold tracking-tight text-slate-900">CarCare Pro</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">Gestion automobile</span>
          </span>
        </Link>
      </div>

      <nav aria-label="Navigation principale" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6">
        <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Menu principal</p>
        <div className="space-y-1.5">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-200 ease-out active:scale-[0.98]',
                  isActive
                    ? 'border-emerald-400/30 bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/20 hover:shadow-lg hover:shadow-emerald-500/25 hover:brightness-[1.03]'
                    : 'border-transparent text-slate-600 hover:translate-x-1 hover:border-slate-200/80 hover:bg-white hover:text-slate-900 hover:shadow-sm'
                )}
              >
                <span className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ease-out group-hover:scale-105',
                  isActive
                    ? 'bg-white/20'
                    : 'border border-slate-200/60 bg-slate-100/80 group-hover:border-emerald-200/80 group-hover:bg-emerald-50'
                )}>
                  <item.icon className={cn(
                    'h-[19px] w-[19px] transition-transform duration-200 ease-out group-hover:scale-110',
                    isActive ? 'text-white' : 'text-slate-500 group-hover:text-emerald-600'
                  )} />
                </span>
                <span className="truncate">{item.label}</span>
                {isActive && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-white/90" />}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 border-t border-slate-200/80 p-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-sm">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-sm font-bold text-white shadow-sm shadow-emerald-500/25">
              {avatarLetter ?? <UserRound className="h-5 w-5" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-600">
                {isAnonymous ? 'Compte invité' : 'Compte connecté'}
              </span>
              <span className="mt-1 block truncate text-xs font-medium text-slate-800" title={displayName}>
                {displayName}
              </span>
            </span>
          </div>
          {isAnonymous && (
            <Link href="/settings" className="mt-3 block rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700 transition-all duration-200 hover:bg-emerald-100 hover:text-emerald-800 active:scale-[0.98]">
              Sécuriser mes données
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
