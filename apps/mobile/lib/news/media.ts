const WEBSITE_ORIGIN = "https://www.pieradio.co.uk";

/** CMS image paths may be absolute or relative to the public website. */
export function resolveNewsLinkUrl(
  value: string | null | undefined,
): string | null {
  const input = value?.trim();
  if (!input) return null;
  // Bare words and malformed absolute URLs should not turn into website paths.
  if (!/^https?:\/\//i.test(input) && !/^\/(?!\/)/.test(input)) return null;
  try {
    const url = new URL(input, WEBSITE_ORIGIN);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export const resolveNewsImageUrl = resolveNewsLinkUrl;

export function getYouTubeVideoId(
  value: string | null | undefined,
): string | null {
  const input = value?.trim();
  if (!input) return null;
  if (/^[\w-]{11}$/.test(input)) return input;
  const resolved = resolveNewsLinkUrl(input);
  if (!resolved) return null;
  const url = new URL(resolved);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1];
  if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
    id =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : /^\/(embed|shorts|live)\//.test(url.pathname)
          ? url.pathname.split("/")[2]
          : null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
