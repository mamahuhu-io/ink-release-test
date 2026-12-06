import console from 'node:console';
import { URL } from 'node:url';
/** Generated-file audit only. No browser, external client or network access. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { language, localizedPath } from '../src/lib/locale-routing.mjs';
import { mountLanguageSwitch } from '../src/lib/language-switch.mjs';

const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, { recursive: true }).filter(path => path.endsWith('.html'));
const documents = new Map(files.map(path => [path, new JSDOM(readFileSync(new URL(path, dist), 'utf8')).window.document]));
let pages = 0;
let redirects = 0;
let fragmentSwitches = 0;
for (const [path, document] of documents) {
  if (path.startsWith('en/')) {
    const target = `/${path.slice(3).replace(/index\.html$/, '')}`;
    const script = document.querySelector('script').textContent;
    for (const [search, hash] of [['', ''], ['?from=legacy&next=%2Fzh%2F', '#writing-themes'], ['?q=a%20b', `#${encodeURIComponent('示例')}`]]) {
      const calls = [];
      runInNewContext(script, { window: { location: { search, hash, replace: value => calls.push(value) } } }, { timeout: 100 });
      assert.deepEqual(calls, [target + search + hash], path);
    }
    assert.equal(document.querySelector('meta[http-equiv="refresh"]').getAttribute('content'), `0;url=${target}`);
    assert.equal(document.querySelector('body a').getAttribute('href'), target);
    redirects++;
    continue;
  }
  if (path === '404.html') continue;
  const route = `/${path.replace(/index\.html$/, '')}`;
  const lang = language(route);
  const otherLang = lang === 'en' ? 'zh' : 'en';
  const otherRoute = localizedPath(route, otherLang);
  const other = documents.get(`${otherRoute.slice(1)}index.html`);
  assert.ok(other, route);
  const switchLink = document.querySelector('.language-switch');
  assert.equal(switchLink.getAttribute('href'), otherRoute);
  const alternates = [...document.querySelectorAll('link[rel="alternate"]')].map(link => [link.hreflang, link.getAttribute('href')]);
  assert.deepEqual(alternates, [['en', localizedPath(route, 'en')], ['zh-CN', localizedPath(route, 'zh')], ['x-default', localizedPath(route, 'en')]]);
  for (const link of document.querySelectorAll('a[href^="/"]')) {
    const href = link.getAttribute('href');
    assert.ok(!href.startsWith('/en/'), `${route}: stale link ${href}`);
    if (link !== switchLink) assert.equal(language(href), lang, `${route}: wrong-language link ${href}`);
  }
  for (const [source, target] of JSON.parse(switchLink.getAttribute('data-heading-pairs'))) {
    assert.ok(document.getElementById(source));
    assert.ok(other.getElementById(target));
    const clone = switchLink.cloneNode(true);
    const browser = { location: { hash: `#${encodeURIComponent(source)}` }, addEventListener() {}, removeEventListener() {} };
    mountLanguageSwitch(clone, browser, [[source, target]])();
    assert.equal(clone.getAttribute('href'), `${otherRoute}#${encodeURIComponent(target)}`);
    fragmentSwitches++;
  }
  pages++;
}
assert.equal(pages, redirects * 2);
const index = JSON.parse(readFileSync(new URL('search-index.json', dist), 'utf8'));
for (const entry of index) {
  assert.equal(language(entry.url), entry.lang);
  assert.ok(!entry.url.startsWith('/en/'));
}
console.log(`Locale migration: ${pages} current pages, ${fragmentSwitches} fragment switches, ${redirects * 3} isolated legacy redirect executions and ${index.length} search entries passed.`);
