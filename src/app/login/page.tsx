'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { Loader2, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { auth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type LoginMode = 'login' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [mode, setMode] = useState<LoginMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && user) {
      // A visitor with existing app data must secure that same account in Settings.
      router.replace(user.isAnonymous ? '/settings' : '/');
    }
  }, [isAuthLoading, router, user]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      if (mode === 'register') {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      router.replace('/');
    } catch (error: any) {
      let message = "Une erreur est survenue. Réessayez.";
      if (error.code === 'auth/email-already-in-use') message = "Cette adresse e-mail possède déjà un compte. Connectez-vous plutôt.";
      if (error.code === 'auth/invalid-credential') message = "Adresse e-mail ou mot de passe incorrect.";
      if (error.code === 'auth/weak-password') message = "Le mot de passe doit contenir au moins 6 caractères.";
      if (error.code === 'auth/invalid-email') message = "L'adresse e-mail n'est pas valide.";
      if (error.code === 'auth/too-many-requests') message = "Trop de tentatives. Réessayez plus tard.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle>{mode === 'register' ? 'Créer votre compte CarCare' : 'Se connecter à CarCare'}</CardTitle>
          <CardDescription>
            {mode === 'register'
              ? 'Créez un compte pour enregistrer vos prochaines données.'
              : 'Connectez-vous pour retrouver les données de votre compte.'}
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Adresse e-mail</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={6}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : mode === 'register' ? <UserPlus className="mr-2 h-4 w-4" /> : <LogIn className="mr-2 h-4 w-4" />}
              {mode === 'register' ? 'Créer le compte' : 'Se connecter'}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {mode === 'register' ? 'Vous avez déjà un compte ?' : 'Vous débutez sur CarCare ?'}{' '}
              <button
                type="button"
                className="font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setErrorMessage('');
                  setMode(mode === 'register' ? 'login' : 'register');
                }}
              >
                {mode === 'register' ? 'Se connecter' : 'Créer un compte'}
              </button>
            </p>
            <p className="text-center text-xs text-muted-foreground">
              Vous aviez déjà des données sur cet appareil ? Reprenez la session existante et sécurisez-la dans Paramètres pour garder le même compte.
            </p>
          </CardContent>
        </form>
      </Card>
    </main>
  );
}
