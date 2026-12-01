"use server";

import { createClient } from "@/lib/supabase/server";
import { getPartnershipBySlug } from "@/lib/partnerships/queries";
import { getPartnershipOptions } from "@/lib/partnerships/options";
import { recordWaitlistEntry, type WaitlistState } from "@/lib/waitlist";

export type PartnershipWaitlistState = WaitlistState & { submittedEmail?: string };

export async function joinPartnershipWaitlist(
    slug: string,
    _previousState: PartnershipWaitlistState,
    formData: FormData,
): Promise<PartnershipWaitlistState> {
    const supabase = await createClient();
    const page = await getPartnershipBySlug(supabase, slug);
    if (!page) return { message: "This partnership waitlist is not available." };
    const { waitlist } = getPartnershipOptions(page.content);
    if (waitlist === "off") return { message: "This partnership waitlist is not available." };
    if (waitlist === "closed") return { message: "Sign-ups are closed." };

    const submittedEmail = formData.get("email")?.toString().trim() ?? "";
    const safeFormData = new FormData();
    safeFormData.set("fullName", formData.get("fullName")?.toString() ?? "");
    safeFormData.set("email", submittedEmail);
    safeFormData.set("marketingConsent", formData.get("marketingConsent") === "true" ? "true" : "false");
    const source = page.slug === "popeyesuk" ? "partnership_page" : `partnership:${page.slug}`;
    const result = await recordWaitlistEntry(safeFormData, source);
    return { ...result, submittedEmail: result.success ? submittedEmail : undefined };
}
