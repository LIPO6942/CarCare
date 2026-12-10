'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { recordLoginSession } from '@/lib/login-audit';
import { auth } from '@/lib/firebase';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle } from 'lucide-react';
import { useLocalNotifications } from '@/hooks/use-local-notifications';
import { useNotifications } from '@/hooks/use-notifications';
import Image from 'next/image';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  // Synchronise automatiquement les tokens FCM et les rappels locaux dès que l'utilisateur est authentifié
  useLocalNotifications();
  useNotifications();

  useEffect(() => {
    // Observe sign-in, sign-out, and token refreshes. Linking an email/password
    // credential keeps the same Firebase UID, so existing Firestore records remain attached.
    const unsubscribe = onIdTokenChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
        setConfigError(null);
        setIsLoading(false);

        try {
          const sessionStorage = window.sessionStorage;
          const sessionKey = 'carcare:login-audit-session-id';

          if (!currentUser) {
            sessionStorage.removeItem(sessionKey);
            return;
          }

          let sessionId = sessionStorage.getItem(sessionKey);
          if (!sessionId) {
            sessionId = window.crypto.randomUUID();
            sessionStorage.setItem(sessionKey, sessionId);
          }

          const auditKey = `carcare:login-audit:${currentUser.uid}:${sessionId}`;
          if (sessionStorage.getItem(auditKey)) return;

          sessionStorage.setItem(auditKey, 'pending');
          void recordLoginSession(currentUser, sessionId).then((recorded) => {
            if (recorded) {
              sessionStorage.setItem(auditKey, 'recorded');
            } else {
              sessionStorage.removeItem(auditKey);
            }
          }).catch(() => {
            sessionStorage.removeItem(auditKey);
          });
        } catch (auditError) {
          // Audit logging must never block access to a user's existing account or data.
          console.warn('Impossible de démarrer le journal de connexion :', auditError);
        }
      },
      (error) => {
        console.error("Firebase Authentication Error:", error);
        if (error.code === 'auth/invalid-api-key' || error.code === 'auth/internal-error' || error.message?.includes('auth/invalid-api-key')) {
          setConfigError("Erreur de configuration Firebase. Veuillez vérifier que vos variables d'environnement (clés API) sont correctement configurées et que le projet est bien initialisé.");
        } else {
          setConfigError("Impossible de se connecter aux services de l'application. Veuillez vérifier votre connexion internet et réessayer.");
        }
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  if (configError) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-4">
        <div className="w-full max-w-lg rounded-lg border-2 border-destructive/50 bg-card p-8 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 mb-4">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <h1 className="text-2xl font-bold text-destructive">Erreur de Connexion</h1>
          <p className="mt-4 text-card-foreground">{configError}</p>
          <p className="mt-6 text-sm text-muted-foreground">
            Si le problème persiste, le service est peut-être temporairement indisponible.
          </p>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-white">
        <div className="flex flex-col items-center">
            <Image
                src="/android-chrome-512x512.png"
                alt="Logo CarCare Pro"
                width={192}
                height={192}
                priority
            />
            <h1 className="text-3xl font-bold tracking-tight text-primary mt-4">CarCare Pro</h1>
        </div>
      </div>
    )
  }

  const value = { user, isLoading: false }; // Since we handle loading above, it's false here.

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
