import { localizedPath } from './locale-routing.mjs';
function normalize(value) {
  return value.normalize('NFKC').toLowerCase();
}

export function searchTokens(query) {
  const words = normalize(query.slice(0, 200)).match(/[\p{L}\p{N}_]+(?:[./$-][\p{L}\p{N}_]+)*/gu) ?? [];
  return [...new Set(words)].slice(0, 12);
}

function plainText(markdown) {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^:::[ \t]*(?:v-pre)?[ \t]*$/gm, '')
    .replace(/[`*~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSearchEntries({ lang, slug, raw, headings }) {
  const title = headings.find(heading => heading.depth === 1)?.text || slug;
  const base = localizedPath(`/docs/${slug}/`, lang);
  const entries = [];
  let current = { heading: title, url: base };
  let lines = [];
  let headingIndex = 0;
  let fence = null;
  function flush() {
    const text = plainText(lines.join('\n'));
    if (text) entries.push({ lang, title, ...current, text });
    lines = [];
  }
  const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  for (const line of body.split(/\r?\n/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (marker && !fence) {
      fence = marker[1];
      continue;
    }
    if (marker && fence && marker[1][0] === fence[0] && marker[1].length >= fence.length) {
      fence = null;
      continue;
    }
    if (!fence && /^#{1,6}\s/.test(line)) {
      flush();
      const heading = headings[headingIndex++];
      if (heading) current = { heading: heading.text, url: heading.depth === 1 ? base : `${base}#${heading.slug}` };
    } else {
      lines.push(line);
    }
  }
  flush();
  return entries;
}

function score(entry, tokens, language) {
  const title = normalize(entry.title);
  const heading = normalize(entry.heading);
  const body = normalize(entry.text);
  if (!tokens.every(token => `${title} ${heading} ${body}`.includes(token))) return 0;
  return tokens.reduce((total, token) => total +
    (title.includes(token) ? 20 : 0) +
    (heading.includes(token) ? 12 : 0) +
    (body.includes(token) ? 2 : 0), 1) + (entry.lang === language ? 0.5 : 0);
}

function excerpt(text, tokens) {
  const folded = normalize(text);
  const positions = tokens.map(token => folded.indexOf(token)).filter(position => position >= 0);
  const start = Math.max(0, (positions.length ? Math.min(...positions) : 0) - 30);
  return (start ? '…' : '') + text.slice(start, start + 145) + (text.length > start + 145 ? '…' : '');
}

export function searchDocuments(entries, query, language, limit = 8) {
  const tokens = searchTokens(query);
  if (!tokens.length) return { results: [], total: 0 };
  const documents = new Map();
  for (const entry of entries) {
    const rank = score(entry, tokens, language);
    if (!rank) continue;
    const key = entry.url.split('#')[0];
    if (!documents.has(key) || documents.get(key).rank < rank) {
      documents.set(key, { ...entry, rank, excerpt: excerpt(entry.text, tokens) });
    }
  }
  const matches = [...documents.values()].sort((a, b) => b.rank - a.rank || a.url.localeCompare(b.url));
  return { total: matches.length, results: matches.slice(0, limit) };
}
