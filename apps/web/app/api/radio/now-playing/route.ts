import { readIcyTitle } from "@/lib/radio/read-icy-title";

export const runtime = "nodejs";

const STREAM_URL = "https://stream.aiir.com/dnjp99nozxavv";
const SAMPLE_TIMEOUT_MS = 6_000;

export async function GET() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SAMPLE_TIMEOUT_MS);

  try {
    const response = await fetch(STREAM_URL, {
      cache: "no-store",
      headers: { "Icy-MetaData": "1" },
      signal: controller.signal,
    });
    const streamTitle = await readIcyTitle(response);
    return Response.json({ streamTitle, sampledAt: new Date().toISOString() }, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Vercel-CDN-Cache-Control": "public, max-age=10",
      },
    });
  } catch (error) {
    console.warn("[NowPlaying] Could not sample AIIR metadata:", error instanceof Error ? error.message : error);
    return Response.json({ streamTitle: null, sampledAt: null }, {
      status: 503,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      },
    });
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}
