import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@packages/types";
import type { PartnershipPage } from "./queries";

export async function hasPublishedPartnershipMixes(
    supabase: SupabaseClient<Database>,
    page: PartnershipPage,
): Promise<boolean> {
    if (!page.content.options?.radioShow) return false;
    const { data, error } = await supabase
        .from("episodes")
        .select("id")
        .eq("partnership_page_id", page.id)
        .not("published_at", "is", null)
        .limit(1);
    if (error) {
        console.error("[partnerships] mix availability lookup failed:", error.message);
        return false;
    }
    return Boolean(data?.length);
}
