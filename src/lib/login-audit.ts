'use client';

import type { User } from 'firebase/auth';

export async function recordLoginSession(user: User, sessionId: string): Promise<boolean> {
    try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/admin/login-audit', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${idToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ sessionId }),
            cache: 'no-store',
        });
        return response.ok;
    } catch {
        return false;
    }
}
