import type { EmailOtpType } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

type Destination = '/auth/reset-password' | '/(tabs)';
let lastCallback: { key: string; result: Promise<Destination | null> } | undefined;

/** Share one exchange between the browser, deep-link listener and callback screen. */
export function completeAuthCallback(url: string): Promise<Destination | null> {
    const parsed = new URL(url);
    const values = new URLSearchParams(parsed.hash.slice(1));
    parsed.searchParams.forEach((value, key) => values.set(key, value));
    const key = JSON.stringify(["code", "token_hash", "type", "access_token", "refresh_token"].map(name => values.get(name)));
    if (lastCallback?.key === key) return lastCallback.result;
    const result = exchangeCallback(url);
    lastCallback = { key, result };
    return result;
}

async function exchangeCallback(url: string): Promise<Destination | null> {
    const parsed = new URL(url);
    const values = new URLSearchParams(parsed.hash.slice(1));
    parsed.searchParams.forEach((value, key) => values.set(key, value));
    const code = values.get('code');
    const tokenHash = values.get('token_hash');
    const type = values.get('type');
    const accessToken = values.get('access_token');
    const refreshToken = values.get('refresh_token');
    const flow = values.get('flow');
    let error;

    if (code) {
        ({ error } = await supabase.auth.exchangeCodeForSession(code));
    } else if (tokenHash && type) {
        const supportedTypes = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];
        if (!supportedTypes.includes(type)) throw new Error('Unsupported authentication link.');
        ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType }));
    } else if (accessToken && refreshToken) {
        ({ error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }));
    } else {
        if (values.has('error') || values.has('error_description')) throw new Error('Authentication link was declined or expired.');
        return null;
    }
    if (error) throw error;
    // Older password-reset links did not carry the flow marker.
    const recovery = flow === 'recovery' || type === 'recovery' || (Boolean(code) && !flow);
    return recovery ? '/auth/reset-password' : '/(tabs)';
}
