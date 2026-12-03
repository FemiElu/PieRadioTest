"use client";

import { useState, useCallback } from "react";
import { Upload, X, FileAudio, FileImage, CheckCircle, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface FileUploaderProps {
    bucket: "music" | "images" | "track-submissions" | "pie-episodes" | "news-images";
    folderPath?: string; // e.g. 'avatars/userId'
    acceptedFileTypes?: string[]; // e.g. ['image/*', 'audio/mpeg']
    maxSizeMB?: number;
    onUploadComplete: (path: string) => void;
    onUploadError?: (error: string) => void;
    onUploadingChange?: (uploading: boolean) => void;
    disabled?: boolean;
    className?: string;
}

export function FileUploader({
    bucket,
    folderPath,
    acceptedFileTypes = [],
    maxSizeMB = 50,
    onUploadComplete,
    onUploadError,
    onUploadingChange,
    disabled = false,
    className,
}: FileUploaderProps) {
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState<"idle" | "uploading" | "success" | "error">("idle");
    const [errorMessage, setErrorMessage] = useState("");

    const supabase = createClient();

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const selectedFile = e.target.files[0];

            // Validate Size
            if (selectedFile.size > maxSizeMB * 1024 * 1024) {
                setErrorMessage(`File size exceeds ${maxSizeMB}MB`);
                setStatus("error");
                return;
            }

            // Validate Type (Simple check)
            // Note: acceptedFileTypes prop is primarily for the input attribute

            setFile(selectedFile);
            setStatus("idle");
            setErrorMessage("");
            setProgress(0);
        }
    };

    const uploadFile = async () => {
        if (!file || uploading || disabled) return;

        setUploading(true);
        onUploadingChange?.(true);
        setStatus("uploading");

        try {
            const fileExt = file.name.split(".").pop();
            const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
            const filePath = folderPath ? `${folderPath}/${fileName}` : `${fileName}`;

            const { data, error } = await supabase.storage
                .from(bucket)
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false,
                });

            if (error) {
                throw error;
            }

            setStatus("success");
            onUploadComplete(data.path);

        } catch (error: any) {
            console.error("Upload error:", error);
            setErrorMessage(error.message || "Upload failed");
            setStatus("error");
            if (onUploadError) onUploadError(error.message);
        } finally {
            setUploading(false);
            onUploadingChange?.(false);
        }
    };

    const removeFile = () => {
        setFile(null);
        setStatus("idle");
        setProgress(0);
        setErrorMessage("");
    };

    return (
        <div className={cn("w-full", className)}>
            {!file ? (
                <div className="border-2 border-dashed border-border rounded-lg p-8 text-center bg-muted/50 hover:bg-muted transition-colors">
                    <input
                        type="file"
                        id={`file-upload-${bucket}`}
                        className="hidden"
                        accept={acceptedFileTypes.join(",")}
                        onChange={handleFileSelect}
                        disabled={uploading || disabled}
                    />
                    <label
                        htmlFor={`file-upload-${bucket}`}
                        className="cursor-pointer flex flex-col items-center justify-center"
                    >
                        <Upload className="w-10 h-10 text-muted-foreground mb-4" />
                        <span className="text-foreground font-medium text-lg">Click to Upload</span>
                        <span className="text-muted-foreground text-sm mt-2">
                            (Max {maxSizeMB}MB)
                        </span>
                    </label>
                </div>
            ) : (
                <div className="bg-background border border-border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-3 overflow-hidden">
                            {bucket === 'music' || bucket === 'track-submissions' || bucket === 'pie-episodes' ? (
                                <FileAudio className="w-8 h-8 text-primary shrink-0" />
                            ) : (
                                <FileImage className="w-8 h-8 text-blue-500 shrink-0" />
                            )}
                            <div className="truncate">
                                <p className="text-foreground font-medium truncate">{file.name}</p>
                                <p className="text-muted-foreground text-xs">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                            </div>
                        </div>

                        {status !== 'success' && !uploading && (
                            <button type="button" onClick={removeFile} disabled={disabled} className="text-muted-foreground hover:text-foreground">
                                <X className="w-5 h-5" />
                            </button>
                        )}

                        {status === 'success' && (
                            <CheckCircle className="w-6 h-6 text-green-500" />
                        )}
                    </div>

                    {status === 'error' && (
                        <div className="flex items-center text-red-500 text-sm mb-4">
                            <AlertCircle className="w-4 h-4 mr-2" />
                            {errorMessage}
                        </div>
                    )}

                    {status === 'idle' && (
                        <Button type="button" onClick={uploadFile} disabled={disabled} className="w-full" size="sm">
                            Start Upload
                        </Button>
                    )}

                    {status === 'uploading' && (
                        <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden relative">
                            <div className="bg-primary h-2.5 rounded-full animate-pulse w-full"></div>
                            {/* Note: Supabase JS client generic upload doesn't give granular progress easily without using TUS directly or XHR. 
                      For MVP, we show an indeterminate pulse or "Uploading state". 
                      If resizing happens, it might take a while. */}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
