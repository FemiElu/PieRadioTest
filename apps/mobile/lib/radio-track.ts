export interface StreamTrack {
    title: string;
    artist: string;
}

const STATION_LABELS = new Set([
    "live stream",
    "non stop music",
    "on air now",
    "pie radio",
    "pie radio live",
    "the number one station",
    "unknown",
    "unknown artist",
]);

export function parseStreamTitle(value: unknown): StreamTrack | null {
    if (typeof value !== "string") return null;

    const text = value.trim();
    const separator = /\s+(?:-|–|—|\|)\s+/.exec(text);
    if (!separator) return null;

    const artist = text.slice(0, separator.index).trim();
    const title = text.slice(separator.index + separator[0].length).trim();
    if (!artist || !title || STATION_LABELS.has(artist.toLowerCase()) || STATION_LABELS.has(title.toLowerCase())) {
        return null;
    }

    return { title, artist };
}

export const STREAM_PREVIEW_MAX_AGE_MS = 30_000;

export function readStreamPreview(value: unknown, now: number) {
    if (!value || typeof value !== "object" || !("sampledAt" in value) || !("streamTitle" in value)) return null;
    const sampledAt = typeof value.sampledAt === "string" ? Date.parse(value.sampledAt) : NaN;
    // Allow small clock differences between the device and the server.
    const age = now - sampledAt;
    if (!Number.isFinite(age) || age < -5_000 || age >= STREAM_PREVIEW_MAX_AGE_MS) return null;

    const track = parseStreamTitle(value.streamTitle);
    return track ? { track, expiresAt: now + STREAM_PREVIEW_MAX_AGE_MS - Math.max(age, 0) } : null;
}
