"use client";

import { toast } from "sonner";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { INTEREST_CHIPS } from "@/lib/mock-news";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedChips: string[];
  onSave: (chips: string[]) => void;
}

export function PreferencesModal({
  isOpen,
  onClose,
  selectedChips,
  onSave,
}: PreferencesModalProps) {
  const [localSelected, setLocalSelected] = useState<string[]>(selectedChips);

  const toggleChip = (chip: string) => {
    setLocalSelected((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip],
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px] rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold font-display">
            Manage Interests
          </DialogTitle>
          <DialogDescription className="text-zinc-500">
            Tailor your Pie Radio feed. Select topics that matter to you.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 py-6">
          {INTEREST_CHIPS.map((chip) => {
            const isSelected = localSelected.includes(chip);
            return (
              <button
                key={chip}
                onClick={() => toggleChip(chip)}
                className={cn(
                  "flex items-center justify-between px-4 py-3 rounded-2xl border text-sm font-bold transition-all",
                  isSelected
                    ? "bg-primary/5 border-primary text-primary"
                    : "bg-zinc-50 border-zinc-100 text-zinc-600 hover:border-zinc-200",
                )}
              >
                {chip}
                {isSelected && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={onClose} className="rounded-full">
            Cancel
          </Button>
          <Button
            onClick={() => onSave(localSelected)}
            className="rounded-full px-8"
          >
            Save Preferences
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShareModal({
  isOpen,
  onClose,
  articleTitle,
  url,
}: {
  isOpen: boolean;
  onClose: () => void;
  articleTitle: string;
  url: string;
}) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[400px] rounded-3xl">
        <DialogHeader>
          <DialogTitle>Share story</DialogTitle>
          <DialogDescription>{articleTitle}</DialogDescription>
        </DialogHeader>
        <input
          aria-label="Article link"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="w-full rounded border p-3"
        />
        <Button onClick={() => copyArticleLink(url)}>Copy link</Button>
      </DialogContent>
    </Dialog>
  );
}

async function copyArticleLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  } catch {
    toast.error("Unable to copy. Select the link to copy it manually.");
  }
}
