export type YouTubeMedia = { kind: "video" | "playlist"; id: string };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{6,128}$/;
const YOUTUBE_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
]);
const EMBED_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

function cleanId(value: string | null): string {
    // A copied link can include punctuation from the end of a sentence.
    return (value ?? "").trim().replace(/[.,)\]]+$/, "");
}

export function getYouTubeMedia(value: string): YouTubeMedia | null {
    let url: URL;
    try {
        url = new URL(value.trim());
    } catch {
        return null;
    }

    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

    const host = url.hostname.toLowerCase();
    const isYouTube = YOUTUBE_HOSTS.has(host);
    const isEmbed = EMBED_HOSTS.has(host);
    if (!isYouTube && !isEmbed && host !== "youtu.be" && host !== "www.youtu.be") return null;

    const path = url.pathname.replace(/\/$/, "");
    const playlist = cleanId(url.searchParams.get("list"));
    const hasPlaylist = url.searchParams.has("list");
    const playlistMedia = (): YouTubeMedia | null => PLAYLIST_ID.test(playlist)
        ? { kind: "playlist", id: playlist }
        : null;

    if (isYouTube && path === "/playlist") return playlistMedia();
    if ((isYouTube || isEmbed) && (path === "/embed/videoseries" || path === "/embed")) {
        const listType = url.searchParams.get("listType");
        if (listType && listType !== "playlist") return null;
        return playlistMedia();
    }

    let video: string | null = null;
    if (host === "youtu.be" || host === "www.youtu.be") {
        video = /^\/([^/]+)$/.exec(path)?.[1] ?? null;
    } else if (isYouTube && path === "/watch") {
        video = url.searchParams.get("v");
    } else if (isYouTube || isEmbed) {
        video = /^\/(?:shorts|live|embed)\/([^/]+)$/.exec(path)?.[1] ?? null;
    }

    const videoId = cleanId(video);
    if (videoId && !VIDEO_ID.test(videoId)) return null;
    if (hasPlaylist && (videoId || (isYouTube && path === "/watch"))) return playlistMedia();
    return videoId ? { kind: "video", id: videoId } : null;
}

export function getYouTubeEmbedUrl(media: YouTubeMedia): string {
    return media.kind === "playlist"
        ? `https://www.youtube-nocookie.com/embed?listType=playlist&list=${media.id}&autoplay=1`
        : `https://www.youtube-nocookie.com/embed/${media.id}?autoplay=1`;
}

export function getYouTubePageUrl(media: YouTubeMedia): string {
    return media.kind === "playlist"
        ? `https://www.youtube.com/playlist?list=${media.id}`
        : `https://www.youtube.com/watch?v=${media.id}`;
}
