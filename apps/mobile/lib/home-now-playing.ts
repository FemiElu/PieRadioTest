import type { StreamTrack } from "./radio-track";

interface HomeNowPlayingInput {
    isLiveStream: boolean;
    liveRequested: boolean;
    hasError: boolean;
    currentTrack: (StreamTrack & { artwork?: string }) | null;
    broadcastTrack: StreamTrack | null;
    currentShow: { title: string; presenter_name: string | null; image_url: string | null } | null;
}

export function selectHomeNowPlaying({
    isLiveStream, liveRequested, hasError, currentTrack, broadcastTrack, currentShow,
}: HomeNowPlayingInput) {
    const listeningLive = isLiveStream && liveRequested && !hasError;
    const liveTrack = listeningLive ? broadcastTrack ?? currentTrack : null;
    const displayTrack = isLiveStream ? liveTrack : currentTrack;

    return {
        listeningLive,
        title: listeningLive && !liveTrack
            ? "Finding the current song…"
            : displayTrack?.title ?? currentShow?.title ?? "Pie Radio Live",
        artist: listeningLive && !liveTrack
            ? "Pie Radio Live"
            : displayTrack?.artist ?? currentShow?.presenter_name ?? "The Number One Station",
        artwork: !isLiveStream ? currentTrack?.artwork : liveTrack ? null : currentShow?.image_url,
        label: !isLiveStream ? "Recorded Clip" : listeningLive ? "Now Playing" : "On Air",
    };
}
