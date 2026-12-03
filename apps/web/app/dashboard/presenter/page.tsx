export const dynamic = "force-dynamic";

import { getPresenterMessages } from "@/actions/presenter-messages";
import { listPresenterEpisodes } from "@/actions/presenter-episodes";
import { DashboardClient } from "./client";

/**
 * Presenter Dashboard Page (Server Component)
 */
export default async function PresenterDashboard({ searchParams }: { searchParams: Promise<{ uploadsPage?: string | string[] }> }) {
    const { uploadsPage } = await searchParams;
    const requestedPage = typeof uploadsPage === "string" ? Number(uploadsPage) : 1;
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage < 1_000_000 ? requestedPage : 1;
    const [messages, uploads] = await Promise.all([getPresenterMessages(), listPresenterEpisodes(page)]);
    return (
        <DashboardClient
            initialMessages={messages.success ? messages.data ?? [] : []}
            episodes={uploads.success ? uploads.episodes : []}
            episodesError={uploads.success ? undefined : uploads.error}
            episodesPage={page}
            hasMoreEpisodes={uploads.success && uploads.hasNext}
        />
    );
}
