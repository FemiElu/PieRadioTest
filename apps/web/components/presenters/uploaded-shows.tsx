"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Calendar, Loader2, Music, Pause, Pencil, Play, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { deletePresenterEpisode } from "@/actions/presenter-episodes";
import { UploadShowModal } from "@/components/presenters/upload-show-modal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAudio } from "@/context/audio-context";
import type { PresenterEpisode } from "@/lib/presenters/episodes";
import { createClient } from "@/lib/supabase/client";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

interface UploadedShowsProps {
    episodes: PresenterEpisode[];
    error?: string;
    presenterName: string;
    refreshing: boolean;
    page: number;
    hasNext: boolean;
    onRefresh: () => void;
    onUpload: () => void;
}

export function UploadedShows({ episodes, error, presenterName, refreshing, page, hasNext, onRefresh, onUpload }: UploadedShowsProps) {
    const titleId = useId();
    const { clipUrl, isPlaying, playClip, togglePlay } = useAudio();
    const [editing, setEditing] = useState<PresenterEpisode | null>(null);
    const [deleting, setDeleting] = useState<PresenterEpisode | null>(null);
    const [removing, setRemoving] = useState(false);
    const [deleteError, setDeleteError] = useState("");
    const submittingDelete = useRef(false);

    async function removeShow() {
        if (!deleting || submittingDelete.current) return;
        submittingDelete.current = true;
        setRemoving(true);
        setDeleteError("");
        try {
            const result = await deletePresenterEpisode(deleting.id);
            if (!result.success) {
                setDeleteError(result.error);
                return;
            }
            setDeleting(null);
            onRefresh();
            if (result.cleanup === "pending") {
                toast.warning("Show removed from your profile. Audio cleanup is pending.");
            } else if (result.cleanup === "retained") {
                toast.warning("Show removed from your profile. The audio file was kept because it is shared or its ownership could not be verified.");
            } else {
                toast.success("Show deleted.");
            }
        } catch {
            setDeleteError("Could not delete this show. Please try again.");
        } finally {
            submittingDelete.current = false;
            setRemoving(false);
        }
    }

    return (
        <section aria-labelledby={titleId} aria-busy={refreshing} className="rounded-xl border border-border/50 bg-card p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id={titleId} className="text-xl font-semibold">My Uploaded Shows</h2>
                <Button type="button" variant="outline" size="sm" onClick={onUpload}>
                    <Upload className="mr-2 h-4 w-4" aria-hidden /> Upload Show
                </Button>
            </div>
            {error ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm text-destructive" role="alert">{error}</p>
                    <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={onRefresh}>
                        {refreshing ? "Retrying…" : "Retry"}
                    </Button>
                </div>
            ) : episodes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    {page === 1 ? "You haven’t uploaded any shows yet." : "There are no uploads on this page."}
                </p>
            ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                    {episodes.map(episode => {
                        const audioUrl = episode.file_key
                            ? createClient().storage.from("pie-episodes").getPublicUrl(episode.file_key).data.publicUrl
                            : null;
                        const playing = Boolean(audioUrl && clipUrl === audioUrl && isPlaying);
                        const date = episode.aired_at ?? episode.created_at;
                        return (
                            <li key={episode.id} className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
                                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                                    {episode.cover_image_url ? (
                                        <Image src={episode.cover_image_url} alt="" fill unoptimized className="object-cover" />
                                    ) : <Music className="h-5 w-5" aria-hidden />}
                                </div>
                                <div className="min-w-0 flex-[1_1_12rem]">
                                    <h3 className="break-words font-semibold">{episode.title}</h3>
                                    {date && (
                                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                            <Calendar className="h-3 w-3" aria-hidden />
                                            {episode.aired_at ? "Aired" : "Uploaded"} <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
                                        </p>
                                    )}
                                    {episode.description && <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{episode.description}</p>}
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {audioUrl && (
                                        <Button type="button" size="icon" variant="ghost" aria-label={(playing ? "Pause " : "Play ") + episode.title}
                                            onClick={() => {
                                                if (clipUrl === audioUrl) togglePlay();
                                                else playClip(audioUrl, episode.title, presenterName, episode.cover_image_url ?? undefined);
                                            }}>
                                            {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                                        </Button>
                                    )}
                                    <Button type="button" size="icon" variant="ghost" aria-label={"Edit " + episode.title}
                                        disabled={refreshing} onClick={() => setEditing(episode)}>
                                        <Pencil className="h-4 w-4" aria-hidden />
                                    </Button>
                                    <Button type="button" size="icon" variant="ghost" aria-label={"Delete " + episode.title}
                                        disabled={refreshing} onClick={() => { setDeleteError(""); setDeleting(episode); }}>
                                        <Trash2 className="h-4 w-4" aria-hidden />
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            {(page > 1 || hasNext) && (
                <nav aria-label="Uploaded shows pages" className="mt-4 flex items-center gap-3">
                    {page > 1 && (
                        <Button asChild variant="outline" size="sm">
                            <Link href={page === 2 ? "/dashboard/presenter" : "/dashboard/presenter?uploadsPage=" + (page - 1)} scroll={false}>Previous</Link>
                        </Button>
                    )}
                    {hasNext && (
                        <Button asChild variant="outline" size="sm">
                            <Link href={"/dashboard/presenter?uploadsPage=" + (page + 1)} scroll={false}>Next</Link>
                        </Button>
                    )}
                </nav>
            )}

            <UploadShowModal open={Boolean(editing)} episode={editing ?? undefined}
                onOpenChange={open => { if (!open) setEditing(null); }} onSuccess={onRefresh} />

            <Dialog open={Boolean(deleting)} onOpenChange={open => { if (!open && !removing) setDeleting(null); }}>
                {deleting && (
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Delete “{deleting.title}”?</DialogTitle>
                            <DialogDescription>
                                This permanently removes the episode from your dashboard and public presenter page. Its audio file is also removed when ownership is verified and no other episodes use it.
                            </DialogDescription>
                        </DialogHeader>
                        {deleteError && <p className="text-sm text-destructive" role="alert">{deleteError}</p>}
                        <DialogFooter>
                            <Button type="button" variant="outline" disabled={removing} onClick={() => setDeleting(null)}>Cancel</Button>
                            <Button type="button" variant="destructive" disabled={removing} onClick={removeShow}>
                                {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                                {removing ? "Deleting…" : "Delete Show"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                )}
            </Dialog>
        </section>
    );
}
