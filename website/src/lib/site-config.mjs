import process from 'node:process';
import { URL } from 'node:url';
/** Website-only repository setting. Empty PUBLIC_GITHUB_URL hides all entries. */
const defaultRepositoryUrl = 'https://github.com/mamahuhu-io/Ink';

function isRepositoryOrigin(url) { return url.protocol === 'https:' && url.host === 'github.com'; }
function hasRepositoryExtras(url) { return [url.username, url.password, url.search, url.hash].some(Boolean); }

export function normalizeRepositoryUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (!isRepositoryOrigin(url) || hasRepositoryExtras(url)) return undefined;
    const path = url.pathname.replace(/\/+$/, '');
    if (!/^\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(path)) return undefined;
    return url.origin + path;
  } catch { return undefined; }
}

export const githubUrl = normalizeRepositoryUrl(import.meta.env?.PUBLIC_GITHUB_URL ?? process.env.PUBLIC_GITHUB_URL ?? defaultRepositoryUrl);
