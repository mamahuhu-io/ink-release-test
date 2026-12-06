import { documents } from '../lib/documents.mjs';
import { buildSearchEntries } from '../lib/search.mjs';

export function GET() {
  const entries = ['zh', 'en'].flatMap(lang => documents(lang).flatMap(({ slug, page }) => buildSearchEntries({
    lang,
    slug,
    raw: page.rawContent(),
    headings: page.getHeadings(),
  })));
  return new Response(JSON.stringify(entries), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
