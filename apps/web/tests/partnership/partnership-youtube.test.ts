import { describe, expect, it } from "vitest";
import { getYouTubeVideoId } from "@/lib/partnerships/youtube";

const id = "dQw4w9WgXcQ";

describe("partnership YouTube links", () => {
    it.each([
        `https://www.youtube.com/watch?v=${id}&t=30`,
        `https://m.youtube.com/watch?v=${id}`,
        `https://youtu.be/${id}?si=shared`,
        `https://www.youtube.com/shorts/${id}`,
        `https://www.youtube.com/live/${id}`,
        `https://www.youtube-nocookie.com/embed/${id}`,
    ])("extracts the video ID from %s", (url) => {
        expect(getYouTubeVideoId(url)).toBe(id);
    });

    it.each([
        "",
        "not a URL",
        "https://www.youtube.com/watch?v=too-short",
        `https://www.youtube.com/playlist?list=${id}`,
        `https://youtube.com.evil.example/watch?v=${id}`,
        `https://www.youtube.com@evil.example/watch?v=${id}`,
        `http://www.youtube.com/watch?v=${id}`,
        `https://youtu.be/${id}/extra`,
        `javascript:alert(1)`,
    ])("rejects unsupported or unsafe links: %s", (url) => {
        expect(getYouTubeVideoId(url)).toBeNull();
    });
});
