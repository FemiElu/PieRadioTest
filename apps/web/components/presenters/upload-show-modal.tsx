"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Calendar, FileText, Image as ImageIcon, Loader2, Music, Type } from "lucide-react";
import { toast } from "sonner";
import { createPresenterEpisode, updatePresenterEpisode } from "@/actions/presenter-episodes";
import { Button } from "@/components/ui/button";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { FileUploader } from "@/components/ui/file-uploader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { episodeDescriptionLimit, episodeTitleLimit, type PresenterEpisode } from "@/lib/presenters/episodes";
import { createClient } from "@/lib/supabase/client";

interface UploadShowModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
    category?: string;
    episode?: PresenterEpisode;
}

export function UploadShowModal({ open, ...props }: UploadShowModalProps) {
    return open ? <ShowDialog key={props.episode?.id ?? "new"} {...props} /> : null;
}

function ShowDialog({ onOpenChange, onSuccess, category, episode }: Omit<UploadShowModalProps, "open">) {
    const fieldId = useId();
    const isEditing = Boolean(episode);
    const originalDate = episode?.aired_at?.slice(0, 10) ?? "";
    const [form, setForm] = useState({
        title: episode?.title ?? "",
        description: episode?.description ?? "",
        airedAt: isEditing ? originalDate : new Date().toISOString().slice(0, 10),
    });
    const [audioPath, setAudioPath] = useState<string | null>(null);
    const [imagePath, setImagePath] = useState<string | null>(null);
    const [uploadingAudio, setUploadingAudio] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const submitting = useRef(false);
    const uploadId = useRef<string | null>(null);
    const pending = saving || uploadingAudio || uploadingImage;
    const unchanged = episode && form.title === episode.title
        && form.description === (episode.description ?? "") && form.airedAt === originalDate;

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending || submitting.current || unchanged || (!episode && !audioPath)) return;
        submitting.current = true;
        setSaving(true);
        setError("");

        try {
            if (episode) {
                const result = await updatePresenterEpisode({
                    id: episode.id, updatedAt: episode.updated_at,
                    title: form.title === episode.title ? undefined : form.title,
                    description: form.description === (episode.description ?? "") ? undefined : form.description,
                    airedAt: form.airedAt === originalDate ? undefined : form.airedAt,
                });
                if (!result.success) {
                    setError(result.error);
                    return;
                }
            } else if (category) {
                const supabase = createClient();
                const coverUrl = imagePath ? supabase.storage.from("images").getPublicUrl(imagePath).data.publicUrl : null;
                const { error: uploadError } = await supabase.from("episodes").insert({
                    presenter_id: null, title: form.title, description: form.description,
                    aired_at: new Date(form.airedAt).toISOString(),
                    file_key: audioPath, cover_image_url: coverUrl,
                    published_at: new Date().toISOString(), category,
                });
                if (uploadError) throw uploadError;
            } else {
                uploadId.current ??= crypto.randomUUID();
                const result = await createPresenterEpisode({ ...form, id: uploadId.current, audioPath, imagePath });
                if (!result.success) {
                    setError(result.error);
                    return;
                }
            }

            toast.success(isEditing ? "Show updated." : "Show uploaded successfully!");
            onOpenChange(false);
            onSuccess?.();
        } catch (cause) {
            console.error("Could not save show", cause);
            setError("Could not save this show. Please try again.");
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    }

    return (
        <Dialog open onOpenChange={nextOpen => { if (!pending) onOpenChange(nextOpen); }}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[550px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-2xl font-bold">
                        <Music className="h-6 w-6 text-primary" />
                        {isEditing ? "Edit Uploaded Show" : "Upload Recent Show"}
                    </DialogTitle>
                    <DialogDescription>
                        {isEditing
                            ? "Update the title, air date, and description shown to listeners."
                            : "Share your recently aired show with your listeners. Max audio file size is 150 MB."}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-6 py-4">
                    <fieldset disabled={saving} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor={fieldId + "-title"} className="flex items-center gap-2">
                                <Type className="h-4 w-4" /> Show Title
                            </Label>
                            <Input
                                id={fieldId + "-title"}
                                value={form.title}
                                onChange={event => setForm({ ...form, title: event.target.value })}
                                placeholder="e.g. Monday Morning Mix - Week 18"
                                maxLength={category ? undefined : episodeTitleLimit}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor={fieldId + "-aired"} className="flex items-center gap-2">
                                <Calendar className="h-4 w-4" /> Date Aired
                            </Label>
                            <Input
                                id={fieldId + "-aired"}
                                type="date"
                                value={form.airedAt}
                                onChange={event => setForm({ ...form, airedAt: event.target.value })}
                                required={!isEditing}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor={fieldId + "-description"} className="flex items-center gap-2">
                                <FileText className="h-4 w-4" /> Description (Optional)
                            </Label>
                            <Textarea
                                id={fieldId + "-description"}
                                value={form.description}
                                onChange={event => setForm({ ...form, description: event.target.value })}
                                placeholder="What happened in this show? Tracklist, guests, etc."
                                maxLength={category ? undefined : episodeDescriptionLimit}
                                className="min-h-[100px]"
                            />
                        </div>
                        {!isEditing && (
                            <>
                                <div className="space-y-2">
                                    <Label htmlFor="file-upload-pie-episodes" className="flex items-center gap-2">
                                        <Music className="h-4 w-4" /> Audio File (MP3)
                                    </Label>
                                    <FileUploader
                                        bucket="pie-episodes"
                                        acceptedFileTypes={["audio/mpeg", "audio/mp3", ".mp3"]}
                                        maxSizeMB={150}
                                        onUploadComplete={setAudioPath}
                                        onUploadingChange={setUploadingAudio}
                                        disabled={saving}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="file-upload-images" className="flex items-center gap-2">
                                        <ImageIcon className="h-4 w-4" /> Cover Art (Optional)
                                    </Label>
                                    <FileUploader
                                        bucket="images"
                                        folderPath="presenter-episodes"
                                        acceptedFileTypes={["image/jpeg", "image/png", "image/webp"]}
                                        maxSizeMB={10}
                                        onUploadComplete={setImagePath}
                                        onUploadingChange={setUploadingImage}
                                        disabled={saving}
                                    />
                                </div>
                            </>
                        )}
                    </fieldset>

                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={pending || unchanged || (!isEditing && !audioPath)} className="min-w-32">
                            {saving && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />}
                            {saving ? "Saving…" : isEditing ? "Save Changes" : "Upload Show"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
