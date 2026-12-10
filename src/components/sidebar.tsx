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
    <aside className="flex h-full min-h-0 max-h-screen flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="flex h-[76px] shrink-0 items-center border-b border-white/10 px-5">
        <Link href="/" aria-label="CarCare Pro — accueil" className="flex min-w-0 items-center gap-3.5 rounded-xl outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-emerald-300">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-white/5 shadow-lg shadow-black/20">
            <Image
              src="/car-care-logo.jpg"
              alt=""
              width={44}
              height={44}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-lg font-bold tracking-tight text-white">CarCare Pro</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-300">Gestion automobile</span>
          </span>
        </Link>
      </div>

      <nav aria-label="Navigation principale" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6">
        <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Menu principal</p>
        <div className="space-y-2">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3.5 rounded-xl border px-3 py-3 text-sm font-semibold transition-all duration-200',
                  isActive
                    ? 'border-emerald-300/20 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-lg shadow-emerald-950/30'
                    : 'border-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.07] hover:text-white'
                )}
              >
                <span className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors',
                  isActive ? 'bg-slate-950/10' : 'bg-white/[0.06] group-hover:bg-white/10'
                )}>
                  <item.icon className={cn(
                    'h-[19px] w-[19px]',
                    isActive ? 'text-slate-950' : 'text-teal-300 group-hover:text-teal-200'
                  )} />
                </span>
                <span className="truncate">{item.label}</span>
                {isActive && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-slate-950/70" />}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="shrink-0 border-t border-white/10 p-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 shadow-inner shadow-black/10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-sm font-bold text-slate-950 shadow-md shadow-emerald-950/30">
              {avatarLetter ?? <UserRound className="h-5 w-5" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-teal-300">
                {isAnonymous ? 'Compte invité' : 'Compte connecté'}
              </span>
              <span className="mt-1 block truncate text-xs font-medium text-slate-100" title={displayName}>
                {displayName}
              </span>
            </span>
          </div>
          {isAnonymous && (
            <Link href="/settings" className="mt-3 block rounded-lg bg-white/[0.06] px-3 py-2 text-center text-xs font-semibold text-teal-200 transition-colors hover:bg-white/10 hover:text-white">
              Sécuriser mes données
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
