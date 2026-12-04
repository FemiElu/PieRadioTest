import { describe, expect, it } from "vitest";
import { getYouTubeEmbedUrl, getYouTubeMedia, getYouTubePageUrl } from "@/lib/partnerships/youtube";

const id = "dQw4w9WgXcQ";
const playlistId = "PLfErMy7vdJ6E";

describe("partnership YouTube links", () => {
    it.each([
        `https://www.youtube.com/watch?v=${id}&t=30`,
        `https://m.youtube.com/watch?v=${id}`,
        `https://youtu.be/${id}?si=shared`,
        `https://www.youtube.com/shorts/${id}`,
        `https://www.youtube.com/live/${id}`,
        `https://www.youtube-nocookie.com/embed/${id}`,
    ])("extracts the video ID from %s", (url) => {
        expect(getYouTubeMedia(url)).toEqual({ kind: "video", id });
    });

    it.each([
        `https://www.youtube.com/playlist?list=${playlistId}`,
        `https://www.youtube.com/playlist?list=${playlistId}.`,
        `https://music.youtube.com/playlist?list=${playlistId}`,
        `https://www.youtube.com/watch?v=${id}&list=${playlistId}`,
        `https://youtu.be/${id}?list=${playlistId}`,
        `https://www.youtube.com/embed?listType=playlist&list=${playlistId}`,
        `https://www.youtube-nocookie.com/embed/videoseries?list=${playlistId}`,
    ])("recognizes playlist links from %s", (url) => {
        expect(getYouTubeMedia(url)).toEqual({ kind: "playlist", id: playlistId });
    });

    it("builds safe player and fallback links for each type", () => {
        expect(getYouTubeEmbedUrl({ kind: "video", id })).toBe(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`);
        expect(getYouTubePageUrl({ kind: "video", id })).toBe(`https://www.youtube.com/watch?v=${id}`);
        expect(getYouTubeEmbedUrl({ kind: "playlist", id: playlistId })).toBe(`https://www.youtube-nocookie.com/embed?listType=playlist&list=${playlistId}&autoplay=1`);
        expect(getYouTubePageUrl({ kind: "playlist", id: playlistId })).toBe(`https://www.youtube.com/playlist?list=${playlistId}`);
    });

    it.each([
        "",
        "not a URL",
        "https://www.youtube.com/watch?v=too-short",
        "https://www.youtube.com/playlist?list=short",
        `https://www.youtube.com/playlist?list=${playlistId}/other`,
        `https://youtube.com.evil.example/playlist?list=${playlistId}`,
        `https://www.youtube.com/watch?v=${id}&list=bad`,
        `https://www.youtube.com/embed?listType=user_uploads&list=${playlistId}`,
        `https://youtube.com.evil.example/watch?v=${id}`,
        `https://www.youtube.com@evil.example/watch?v=${id}`,
        `http://www.youtube.com/watch?v=${id}`,
        `https://youtu.be/${id}/extra`,
        `javascript:alert(1)`,
    ])("rejects unsupported or unsafe links: %s", (url) => {
        expect(getYouTubeMedia(url)).toBeNull();
    });
});
