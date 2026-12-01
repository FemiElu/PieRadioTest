import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPartnershipById } from "@/lib/partnerships/queries";
import { hasPublishedPartnershipMixes } from "@/lib/partnerships/audio";
import { PartnershipPageView } from "@/components/partnerships/partnership-page";

export default async function PreviewPartnershipPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const supabase = await createClient();
    const page = await getPartnershipById(supabase, id);
    if (!page) notFound();
    return <PartnershipPageView page={page} hasPublishedMixes={await hasPublishedPartnershipMixes(supabase, page)} preview />;
}
