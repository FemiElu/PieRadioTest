/** Public destination for news shared from either app. */
export function getNewsArticleUrl(slug: string): string {
  return `https://www.pieradio.co.uk/news/${encodeURIComponent(slug)}`;
}
