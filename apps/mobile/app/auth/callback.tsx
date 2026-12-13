import { useEffect } from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { completeAuthCallback } from '@/lib/auth/callback';
import { router } from 'expo-router';

/**
 * Handles auth deep links (password recovery, OAuth) when the app opens
 * directly on pieradio://auth/callback?code=... or ?token_hash=...&type=recovery
 */
export default function AuthCallbackScreen() {
    const params = useLocalSearchParams<{
        code?: string;
        token_hash?: string;
        type?: string;
        flow?: string;
    }>();

    useEffect(() => {
        let cancelled = false;

        const processCallback = async () => {
            const code = typeof params.code === 'string' ? params.code : undefined;
            const token_hash = typeof params.token_hash === 'string' ? params.token_hash : undefined;
            const type = typeof params.type === 'string' ? params.type : undefined;

            try {
                const query = new URLSearchParams();
                for (const [key, value] of Object.entries({ code, token_hash, type, flow: params.flow })) {
                    if (typeof value === 'string') query.set(key, value);
                }
                const destination = await completeAuthCallback('pieradio://auth/callback?' + query.toString());
                if (!cancelled && destination) router.replace(destination);
            } catch (error) {
                console.error('Auth callback error:', error);
                if (!cancelled) {
                    router.replace('/auth/forgot-password');
                }
            }
        };

        processCallback();

        return () => {
            cancelled = true;
        };
    }, [params.code, params.token_hash, params.type, params.flow]);

    return (
        <View style={styles.container}>
            <ActivityIndicator size="large" color="#dc2626" />
            <Text style={styles.text}>Verifying your link...</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0a0a0a',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
    },
    text: {
        color: '#71717a',
        fontSize: 16,
    },
});
