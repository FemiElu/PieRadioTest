"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { getYouTubeEmbedUrl, type YouTubeMedia } from "@/lib/partnerships/youtube";

export function PartnershipYouTubePlayer({ media, title }: { media: YouTubeMedia; title: string }) {
    const [playing, setPlaying] = useState(false);
    const mediaTitle = title.trim() || (media.kind === "playlist" ? "Partnership playlist" : "Partnership video");

    return (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#141827] shadow-xl">
            {playing ? (
                <iframe
                    className="absolute inset-0 h-full w-full border-0"
                    src={getYouTubeEmbedUrl(media)}
                    title={mediaTitle}
                    allow="autoplay; encrypted-media; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                />
            ) : (
                <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    className="absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#141827] via-[#252b3d] to-[#351d32] px-6 text-center text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
                    aria-label={`Play ${mediaTitle}`}
                >
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#141827] shadow-lg sm:h-20 sm:w-20">
                        <Play aria-hidden="true" className="ml-1 h-7 w-7 fill-current sm:h-8 sm:w-8" />
                    </span>
                    <span className="text-sm font-bold sm:text-lg">Play {media.kind}</span>
                </button>
            )}
        </div>
    );
}
