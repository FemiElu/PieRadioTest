"use server";

import { recordWaitlistEntry, type WaitlistState } from "@/lib/waitlist";

export async function joinWaitlist(_previousState: WaitlistState | null, formData: FormData): Promise<WaitlistState> {
    return recordWaitlistEntry(formData, "homepage_popup");
}
