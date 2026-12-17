import { useEffect, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { AppState } from "react-native";
import { readStreamPreview, type StreamTrack } from "../lib/radio-track";

const NOW_PLAYING_URL = "https://www.pieradio.co.uk/api/radio/now-playing";
const REFRESH_MS = 15_000;
const REQUEST_TIMEOUT_MS = 8_000;

export function useBroadcastTrack(listening: boolean): StreamTrack | null {
    const isFocused = useIsFocused();
    const [isForeground, setIsForeground] = useState(AppState.currentState === "active");
    const [track, setTrack] = useState<StreamTrack | null>(null);
    const enabled = listening && isFocused && isForeground;

    useEffect(() => {
        const subscription = AppState.addEventListener("change", state => setIsForeground(state === "active"));
        setIsForeground(AppState.currentState === "active");
        return () => subscription.remove();
    }, []);

    useEffect(() => {
        setTrack(null);
        if (!enabled) return;

        let active = true;
        let request: AbortController | null = null;
        let expiration: ReturnType<typeof setTimeout> | undefined;

        const refresh = async () => {
            if (request) return;
            const controller = new AbortController();
            request = controller;
            const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

            try {
                const response = await fetch(NOW_PLAYING_URL, { credentials: "omit", signal: controller.signal });
                if (!response.ok) throw new Error("Broadcast metadata is unavailable");
                const data: unknown = await response.json();
                if (!active) return;
                if (controller.signal.aborted) throw new Error("Broadcast metadata request timed out");

                const now = Date.now();
                const snapshot = readStreamPreview(data, now);
                clearTimeout(expiration);
                setTrack(snapshot?.track ?? null);
                if (snapshot) expiration = setTimeout(() => setTrack(null), snapshot.expiresAt - now);
            } catch {
                if (active) {
                    clearTimeout(expiration);
                    setTrack(null);
                }
            } finally {
                clearTimeout(timeout);
                request = null;
            }
        };

        void refresh();
        const interval = setInterval(() => { void refresh(); }, REFRESH_MS);

        return () => {
            active = false;
            request?.abort();
            clearInterval(interval);
            clearTimeout(expiration);
        };
    }, [enabled]);

    return enabled ? track : null;
}
