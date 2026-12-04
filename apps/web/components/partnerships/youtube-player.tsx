import { getYouTubeEmbedUrl, type YouTubeMedia } from "@/lib/partnerships/youtube";

export function PartnershipYouTubePlayer({ media, title }: { media: YouTubeMedia; title: string }) {
    const mediaTitle = title.trim() || (media.kind === "playlist" ? "Partnership playlist" : "Partnership video");

    return (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#141827] shadow-xl">
            <iframe
                className="absolute inset-0 h-full w-full border-0"
                src={getYouTubeEmbedUrl(media)}
                title={mediaTitle}
                loading="lazy"
                allow="encrypted-media; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
            />
        </div>
    );
}
