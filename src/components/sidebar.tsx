'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Car, BarChart3, Bot, FileText, Settings } from 'lucide-react';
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

  return (
    <aside className="flex h-full min-h-0 max-h-screen flex-col">
      <div className="flex h-[60px] shrink-0 items-center border-b px-5">
        <Link href="/" aria-label="CarCare Pro — accueil" className="flex min-w-0 items-center gap-3">
          <Image
            src="/favicon.ico"
            alt=""
            width={36}
            height={36}
            unoptimized
            className="h-9 w-9 shrink-0 object-contain"
          />
          <span className="truncate text-xl font-bold text-foreground">CarCare Pro</span>
        </Link>
      </div>

      <nav aria-label="Navigation principale" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-4">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary',
              (pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))) && 'bg-muted text-primary'
            )}
          >
            {item.href === '/' ? (
              <Image
                src="/car-care-logo.jpg"
                alt=""
                width={20}
                height={20}
                className="h-5 w-5 shrink-0 rounded-sm object-cover"
              />
            ) : (
              <item.icon className="h-4 w-4 shrink-0" />
            )}
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="shrink-0 border-t p-4">
        <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-3">
          {user.isAnonymous ? (
            <>
              <p className="text-sm font-medium">Compte invité</p>
              <Link href="/settings" className="mt-1 block text-xs font-medium text-primary hover:underline">
                Sécuriser mes données
              </Link>
            </>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">Compte connecté</p>
              <p className="truncate text-sm font-medium" title={user.email ?? undefined}>
                {user.email ?? 'Adresse e-mail indisponible'}
              </p>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
