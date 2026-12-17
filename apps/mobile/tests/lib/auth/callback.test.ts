import { completeAuthCallback } from '@/lib/auth/callback';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { auth: {
    exchangeCodeForSession: jest.fn(async () => ({ error: null })),
    verifyOtp: jest.fn(async () => ({ error: null })),
    setSession: jest.fn(async () => ({ error: null })),
} } }));

beforeEach(() => jest.clearAllMocks());

it('exchanges a code once even when Expo and the callback screen use different URL prefixes', async () => {
    const first = completeAuthCallback('exp://localhost/--/auth/callback?flow=login&code=google-code');
    const second = completeAuthCallback('pieradio://auth/callback?code=google-code&flow=login');
    expect(await first).toBe('/(tabs)');
    expect(await second).toBe('/(tabs)');
    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
});

it('routes password recovery to the reset screen', async () => {
    expect(await completeAuthCallback('pieradio://auth/callback?flow=recovery&code=reset-code')).toBe('/auth/reset-password');
});

it('supports legacy password recovery codes', async () => {
    expect(await completeAuthCallback('pieradio://auth/callback?code=legacy-code')).toBe('/auth/reset-password');
});

it('supports tokens in the OAuth fragment', async () => {
    expect(await completeAuthCallback('pieradio://auth/callback#access_token=access&refresh_token=refresh')).toBe('/(tabs)');
    expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
});

it('ignores unrelated links', async () => {
    expect(await completeAuthCallback('pieradio://news/story')).toBeNull();
    expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
});
