import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { searchDocuments, searchTokens } from '../lib/search.mjs';
import { useMobileSearchViewport } from './useMobileSearchViewport';

type Language = 'zh' | 'en';
type Entry = { lang: Language; title: string; heading: string; text: string; url: string };
type Match = Entry & { excerpt: string };

const copy = {
  zh: {
    label: '搜索文档', placeholder: '搜索文档、功能或问题…', hint: '搜索中英文标题与正文',
    loading: '正在加载文档…', empty: '没有找到匹配文档，试试其他关键词。',
    failed: '搜索暂时不可用。', retry: '重试', clear: '清空搜索',
    keyboard: '↑ ↓ 选择 · Enter 打开 · Esc 清空',
    count: (total: number, visible: number) => `找到 ${total} 篇文档 · 显示 ${visible} 篇`,
  },
  en: {
    label: 'Search documentation', placeholder: 'Search guides, features or questions…', hint: 'Search titles and content in English & Chinese',
    loading: 'Loading documentation…', empty: 'No matching documents. Try a different keyword.',
    failed: 'Search is temporarily unavailable.', retry: 'Try again', clear: 'Clear search',
    keyboard: '↑ ↓ to choose · Enter to open · Esc to clear',
    count: (total: number, visible: number) => `${total} documents found · showing ${visible}`,
  },
};

function validIndex(value: unknown): value is Entry[] {
  return Array.isArray(value) && value.every(item =>
    item && (item.lang === 'zh' || item.lang === 'en') &&
    ['title', 'heading', 'text', 'url'].every(key => typeof item[key] === 'string') &&
    /^\/(?:zh\/)?docs\//.test(item.url));
}

function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  const folded = text.toLowerCase();
  const parts = [];
  let cursor = 0;
  while (cursor < text.length) {
    const next = tokens.map(token => ({ token, position: folded.indexOf(token, cursor) }))
      .filter(match => match.position >= 0).sort((a, b) => a.position - b.position)[0];
    if (!next) { parts.push(text.slice(cursor)); break; }
    parts.push(text.slice(cursor, next.position));
    parts.push(<mark key={next.position}>{text.slice(next.position, next.position + next.token.length)}</mark>);
    cursor = next.position + next.token.length;
  }
  return <>{parts}</>;
}

function searchStatus(text: typeof copy.en, searching: boolean, failed: boolean, index: Entry[] | null, matches: { total: number; results: Match[] }) {
  if (!searching) return text.hint;
  if (failed) return text.failed;
  if (!index) return text.loading;
  return matches.total ? text.count(matches.total, matches.results.length) : text.empty;
}

function ignoredKeyboard(event: KeyboardEvent<HTMLElement>) {
  return event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey;
}

function handleResultKey(event: KeyboardEvent<HTMLElement>, input: HTMLInputElement | null, links: HTMLAnchorElement[], firstUrl: string) {
  const targets: EventTarget[] = links;
  const position = targets.indexOf(event.target);
  if (event.key === 'Enter' && event.target === input) {
    event.preventDefault(); window.location.assign(firstUrl);
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault(); links[Math.min(position + 1, links.length - 1)].focus();
  }
  if (event.key === 'ArrowUp' && position >= 0) {
    event.preventDefault(); (position === 0 ? input : links[position - 1])?.focus();
  }
}

function SearchResult({ result, tokens }: { result: Match; tokens: string[] }) {
  return <li><a className="doc-search-result" href={result.url}>
    <div className="doc-search-result-top"><span className="doc-search-title" lang={result.lang === 'zh' ? 'zh-CN' : 'en'}><Highlight text={result.title} tokens={tokens} /></span><span className="doc-search-lang">{result.lang === 'zh' ? '中文' : 'EN'}</span></div>
    {result.heading !== result.title && <div className="doc-search-section"><Highlight text={result.heading} tokens={tokens} /><span aria-hidden="true">↗</span></div>}
    <p lang={result.lang === 'zh' ? 'zh-CN' : 'en'}><Highlight text={result.excerpt} tokens={tokens} /></p>
  </a></li>;
}

type SearchResultsProps = {
  searching: boolean; failed: boolean; index: Entry[] | null;
  matches: { results: Match[]; total: number }; tokens: string[];
  resultsList: RefObject<HTMLUListElement | null>; height: number | undefined; text: typeof copy.en;
};

function SearchResults({ searching, failed, index, matches, tokens, resultsList, height, text }: SearchResultsProps) {
  if (!searching || failed || !index || matches.total <= 0) return null;
  return <div className="doc-search-panel">
    <ul ref={resultsList} className="doc-search-results" style={height === undefined ? undefined : { maxHeight: height }} aria-label={text.label}>
      {matches.results.map(result => <SearchResult key={result.url} result={result} tokens={tokens} />)}
    </ul>
    <div className="doc-search-keyboard">{text.keyboard}</div>
  </div>;
}

function SearchRetry({ failed, searching, retry, label }: { failed: boolean; searching: boolean; retry: () => void; label: string }) {
  if (!failed || !searching) return null;
  return <Button type="button" variant="ghost" className="doc-search-retry" onClick={retry}>{label}</Button>;
}

export default function DocSearch({ lang }: { lang: Language }) {
  const text = copy[lang];
  const id = useId();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState<Entry[] | null>(null);
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const resultsList = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (requestAttempt === 0 || index) return;
    const controller = new AbortController();
    fetch('/search-index.json', { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Search index unavailable'); return response.json(); })
      .then(data => { if (!validIndex(data)) throw new Error('Invalid search index'); setIndex(data); })
      .catch(error => { if (error.name !== 'AbortError') setFailed(true); });
    return () => controller.abort();
  }, [requestAttempt, index]);

  const matches: { results: Match[]; total: number } = useMemo(() => searchDocuments(index ?? [], query, lang), [index, query, lang]);
  const tokens = useMemo(() => searchTokens(query), [query]);
  const searching = query.trim().length > 0;
  const resultsHeight = useMobileSearchViewport(input, resultsList, searching, matches.results.length);
  const status = searchStatus(text, searching, failed, index, matches);

  function clear() { setQuery(''); input.current?.focus(); }

  function retry() { setFailed(false); setRequestAttempt(value => value + 1); }

  function handleKeyboard(event: KeyboardEvent<HTMLElement>) {
    if (ignoredKeyboard(event)) return;
    if (event.key === 'Escape' && query) { event.preventDefault(); clear(); return; }
    const links = [...(resultsList.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])];
    if (!links.length) return;
    handleResultKey(event, input.current, links, matches.results[0].url);
  }

  return <search className="doc-search" aria-label={text.label} onKeyDown={handleKeyboard}>
    <div className="doc-search-control">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
      <Input ref={input} type="search" className="doc-search-input" aria-label={text.label} aria-describedby={`${id}-status`}
        placeholder={text.placeholder} maxLength={200} value={query}
        onFocus={() => setRequestAttempt(value => value || 1)} onChange={event => { setRequestAttempt(value => value || 1); setQuery(event.target.value); }} />
      {query && <Button type="button" variant="ghost" className="doc-search-clear" aria-label={text.clear} onClick={clear}>×</Button>}
    </div>
    <p className="doc-search-status" id={`${id}-status`} role="status" aria-live="polite">{status}
      <SearchRetry failed={failed} searching={searching} retry={retry} label={text.retry} />
    </p>
    <SearchResults searching={searching} failed={failed} index={index} matches={matches} tokens={tokens} resultsList={resultsList} height={resultsHeight} text={text} />
  </search>;
}
