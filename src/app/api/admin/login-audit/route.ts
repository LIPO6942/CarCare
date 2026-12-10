import { NextResponse } from 'next/server';
import { adminAuth, adminDb, adminFieldValue, adminTimestamp } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_EMAIL = 'moslem.gouia@gmail.com';

async function verifyRequest(request: Request) {
    const authorization = request.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';

    if (!token) return null;

    try {
        return await adminAuth.verifyIdToken(token);
    } catch {
        return null;
    }
}

function isAdmin(email?: string) {
    return email?.trim().toLowerCase() === ADMIN_EMAIL;
}

export async function POST(request: Request) {
    const decoded = await verifyRequest(request);
    if (!decoded) {
        return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(sessionId)) {
        return NextResponse.json({ error: 'Identifiant de session invalide.' }, { status: 400 });
    }

    const entryId = `${decoded.uid}_${sessionId}`;
    const entry = {
        uid: decoded.uid,
        email: decoded.email ?? null,
        isAnonymous: decoded.firebase?.sign_in_provider === 'anonymous',
        createdAt: adminFieldValue.serverTimestamp(),
    };

    try {
        await adminDb.collection('loginAudit').doc(entryId).create(entry);
        return NextResponse.json({ success: true });
    } catch (error: any) {
        const code = String(error?.code ?? '');
        if (code === '6' || code.includes('already-exists')) {
            return NextResponse.json({ success: true, duplicate: true });
        }
        console.error('Erreur journal de connexion :', error);
        return NextResponse.json({ error: 'Impossible d’enregistrer la session.' }, { status: 500 });
    }
}

export async function GET(request: Request) {
    const decoded = await verifyRequest(request);
    if (!decoded) {
        return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
    }
    if (!isAdmin(decoded.email)) {
        return NextResponse.json({ error: 'Accès réservé à l’administrateur.' }, { status: 403 });
    }

    const requestedDays = new URL(request.url).searchParams.get('days');
    const days = requestedDays === '30' ? 30 : 7;
    const cutoff = adminTimestamp.fromMillis(Date.now() - days * 24 * 60 * 60 * 1000);

    try {
        const [snapshot, firebaseUsers] = await Promise.all([
            adminDb.collection('loginAudit')
                .where('createdAt', '>=', cutoff)
                .orderBy('createdAt', 'desc')
                .limit(200)
                .get(),
            adminAuth.listUsers(1000),
        ]);

        const sessionEntries = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                uid: data.uid as string,
                email: (data.email as string | null) ?? null,
                isAnonymous: Boolean(data.isAnonymous),
                source: 'app' as const,
                createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
            };
        });

        // Firebase Auth retains the most recent sign-in time per account, which
        // lets the dashboard include a useful baseline before this journal existed.
        const lastSignInEntries = firebaseUsers.users.flatMap(user => {
            const lastSignIn = user.metadata.lastSignInTime;
            if (!lastSignIn) return [];
            const lastSignInMs = Date.parse(lastSignIn);
            if (!Number.isFinite(lastSignInMs) || lastSignInMs < cutoff.toMillis()) return [];

            const duplicateSession = sessionEntries.some(entry =>
                entry.uid === user.uid &&
                entry.createdAt !== null &&
                Math.abs(Date.parse(entry.createdAt) - lastSignInMs) < 2 * 60 * 1000
            );
            if (duplicateSession) return [];

            return [{
                id: `firebase_${user.uid}_${lastSignInMs}`,
                uid: user.uid,
                email: user.email ?? null,
                isAnonymous: user.providerData.length === 0 && !user.email,
                source: 'firebase' as const,
                createdAt: new Date(lastSignInMs).toISOString(),
            }];
        });

        const entries = [...sessionEntries, ...lastSignInEntries]
            .filter(entry => entry.createdAt !== null)
            .sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!))
            .slice(0, 200);

        return NextResponse.json({ entries, days });
    } catch (error) {
        console.error('Erreur lecture du journal de connexion :', error);
        return NextResponse.json({ error: 'Impossible de charger le journal.' }, { status: 500 });
    }
}
