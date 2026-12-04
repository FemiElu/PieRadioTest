const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
]);

export function getYouTubeVideoId(value: string): string | null {
    let url: URL;
    try {
        url = new URL(value.trim());
    } catch {
        return null;
    }

    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

    const host = url.hostname.toLowerCase();
    let id: string | null = null;
    if (host === "youtu.be" || host === "www.youtu.be") {
        id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
    } else if (YOUTUBE_HOSTS.has(host)) {
        id = url.pathname === "/watch" || url.pathname === "/watch/"
            ? url.searchParams.get("v")
            : /^\/(?:shorts|live|embed)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
    } else if (host === "youtube-nocookie.com" || host === "www.youtube-nocookie.com") {
        id = /^\/embed\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
    }

    return id && VIDEO_ID.test(id) ? id : null;
}
