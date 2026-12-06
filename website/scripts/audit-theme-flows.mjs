import console from 'node:console';
import { URL } from 'node:url';
/** Inspect generated HTML fixtures only: no browser, script execution or network. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';
import { mountLanguageSwitch, translatedFragment } from '../src/lib/language-switch.mjs';
import { searchDocuments } from '../src/lib/search.mjs';

function page(route) {
  return new JSDOM(readFileSync(new URL(`../dist${route}index.html`, import.meta.url), 'utf8')).window.document;
}
const routes = ['', 'features/', 'download/', 'themes/', 'themes/ink/', 'themes/paper/', 'themes/slate/', 'docs/themes/create/', 'docs/themes/packages/', 'docs/themes/reference/', 'docs/concepts/ai/', 'docs/guides/connect-external-ai/', 'docs/reference/mcp/', 'docs/troubleshooting/mcp-connection/'];
let anchors = 0;
for (const prefix of ['', '/zh']) {
  for (const route of routes) {
    const current = `${prefix}/${route}`;
    const other = `${prefix ? '' : '/zh'}/${route}`;
    const source = page(current);
    const target = page(other);
    const link = source.querySelector('.language-switch');
    assert.equal(link.getAttribute('href'), other, current);
    assert.equal(target.querySelector('.language-switch').getAttribute('href'), current, other);
    const nav = source.querySelector(`.nav-links a[href="${prefix}/themes/"]`);
    assert.ok(nav, `${current} desktop theme navigation`);
    assert.ok(source.querySelector(`.mobile-menu-link[href="${prefix}/themes/"]`), `${current} mobile theme navigation`);
    assert.deepEqual([...source.querySelectorAll('.mobile-menu-panel a')].map(anchor => anchor.getAttribute('href')),
      ['/features/', '/themes/', '/docs/', '/download/'].map(path => prefix + path), `${current} mobile destinations`);
    assert.equal(nav.getAttribute('aria-current'), route.startsWith('themes/') ? 'page' : null);
    for (const anchor of source.querySelectorAll('main a[href^="/"]')) {
      const href = anchor.getAttribute('href');
      assert.equal(href.startsWith('/zh/'), Boolean(prefix), `${current}: ${href}`);
    }
    const pairs = JSON.parse(link.getAttribute('data-heading-pairs'));
    if (!route) for (const id of ['features', 'themes']) assert.ok(pairs.some(([from, to]) => from === id && to === id), `Homepage switch drops #${id}`);
    const reverse = JSON.parse(target.querySelector('.language-switch').getAttribute('data-heading-pairs'));
    for (const [from, to] of pairs) {
      assert.ok(source.getElementById(from));
      assert.ok(target.getElementById(to));
      const fragment = translatedFragment(`#${encodeURIComponent(from)}`, pairs);
      assert.equal(translatedFragment(fragment, reverse), `#${encodeURIComponent(from)}`);
      const browser = { location: { hash: `#${encodeURIComponent(from)}` }, addEventListener() {}, removeEventListener() {} };
      const baseLink = link.cloneNode(true);
      const cleanup = mountLanguageSwitch(baseLink, browser, pairs);
      assert.equal(baseLink.getAttribute('href'), `${other}#${encodeURIComponent(to)}`);
      cleanup();
      anchors++;
    }
  }
}
const index = JSON.parse(readFileSync(new URL('../dist/search-index.json', import.meta.url), 'utf8'));
const queries = [
  ['制作第一个主题', 'zh', 'themes/create'], ['Create Your First Theme', 'en', 'themes/create'],
  ['主题文件夹与字体', 'zh', 'themes/packages'], ['Theme Folders And Fonts', 'en', 'themes/packages'],
  ['连接外部 AI 工具', 'zh', 'guides/connect-external-ai'], ['Connect External AI Tools', 'en', 'guides/connect-external-ai'],
  ['MCP 工具与权限', 'zh', 'reference/mcp'], ['MCP Tools And Permissions', 'en', 'reference/mcp'],
  ['MCP 连接排错', 'zh', 'troubleshooting/mcp-connection'], ['MCP Connection Troubleshooting', 'en', 'troubleshooting/mcp-connection'],
  ['主题样式参考', 'zh', 'themes/reference'], ['Theme Style Reference', 'en', 'themes/reference'],
];
for (const [query, resultLanguage, slug] of queries) {
  for (const uiLanguage of ['zh', 'en']) {
    const expected = `${resultLanguage === 'zh' ? '/zh' : ''}/docs/${slug}/`;
    assert.ok(searchDocuments(index, query, uiLanguage).results.some(result => result.url.split('#')[0] === expected), `${query} in ${uiLanguage}`);
  }
}
console.log(`Site flow audit: ${routes.length * 2} localized routes; ${anchors} fragment round trips; ${queries.length * 2} bilingual search cases passed (static fixtures).`);

const css = postcss.parse(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8'));
function outsideWidth(bound, pixels, width) {
  return bound === 'max' ? width > Number(pixels) : Number(pixels) > width;
}
const mediaWidthPattern = /\((max|min)-width:\s*(\d+)px\)/g;
function mediaApplies(rule, width) {
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type !== 'atrule' || parent.name !== 'media') continue;
    for (const [, bound, pixels] of parent.params.matchAll(mediaWidthPattern)) {
      if (outsideWidth(bound, pixels, width)) return false;
    }
  }
  return true;
}
function cssValue(selector, property, width) {
  let value;
  css.walkRules(rule => {
    if (!rule.selectors.includes(selector) || !mediaApplies(rule, width)) return;
    rule.walkDecls(property, declaration => { value = declaration.value; });
  });
  return value;
}

for (const width of [320, 375, 390, 430, 480, 481, 700, 701, 768, 1024, 1440]) {
  assert.equal(cssValue('.brand img', 'width', width), width <= 480 ? '52px' : width <= 700 ? '40px' : '64px');
  assert.equal(cssValue('.brand img', 'height', width), width <= 480 ? '52px' : width <= 700 ? '40px' : '64px');
  assert.equal(cssValue('.nav .brand', 'gap', width), '6px');
  assert.equal(cssValue('.nav .brand', 'line-height', width), '1');
  assert.equal(cssValue('.nav .brand img', 'margin-right', width), '0');
  assert.equal(cssValue('.nav .brand img', 'display', width), 'block');
  assert.equal(cssValue('.brand', 'align-items', width), 'center');
  if (width <= 480) {
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav', 'grid-template-columns', width), 'minmax(0, 1fr) auto');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav', 'display', width), 'grid');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav', 'column-gap', width), '12px');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav-actions', 'flex-wrap', width), 'nowrap');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav-actions', 'gap', width), '8px');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .language-switch', 'width', width), '44px');
    assert.equal(cssValue('.header[data-mobile-menu-ready] .mobile-nav-host', 'width', width), '44px');
    assert.equal(cssValue('.mobile-menu-link', 'min-height', width), '56px');
    assert.equal(cssValue('.mobile-menu-download', 'min-height', width), '48px');
    assert.equal(cssValue('.mobile-menu-content', 'padding-bottom', width), 'max(20px, env(safe-area-inset-bottom, 0px))');
    assert.equal(cssValue('.mobile-menu-panel', 'overscroll-behavior', width), 'contain');
    assert.equal(cssValue('.mobile-menu-download:hover', 'transform', width), 'none');
  } else {
    assert.equal(cssValue('.header[data-mobile-menu-ready] .nav', 'grid-template-columns', width), undefined);
  }
  assert.equal(cssValue('.theme-catalog', 'grid-template-columns', width), width <= 700 ? '1fr' : 'repeat(3, minmax(0, 1fr))');
  if (width <= 700) {
    for (const selector of ['.theme-resources', '.theme-detail-info']) assert.equal(cssValue(selector, 'grid-template-columns', width), '1fr');
    assert.equal(cssValue('.theme-detail-info .text-link', 'min-height', width), '44px');
    assert.equal(cssValue('.theme-resource-links a', 'min-height', width), '52px');
  }
}
console.log('Theme responsive rules: 11 widths from 320–1440px passed (source rules, not rendered geometry).');
console.log('Header brand rules: phone 52px / compact tablet 40px / desktop 64px, 6px gap and centered alignment across 11 source widths.');

for (const prefix of ['', '/zh']) {
  const home = page(`${prefix}/docs/`);
  for (const slug of ['guides/connect-external-ai', 'reference/mcp', 'troubleshooting/mcp-connection']) {
    assert.ok(home.querySelector(`main a[href="${prefix}/docs/${slug}/"]`), `Documentation homepage MCP entry: ${slug}`);
  }
  const features = page(`${prefix}/features/`);
  assert.ok(features.querySelector(`main a[href="${prefix}/docs/guides/connect-external-ai/"]`), 'Feature page MCP entry');
  const ai = page(`${prefix}/docs/concepts/ai/`);
  assert.ok(!ai.querySelector('.prose').textContent.includes('update_note'), 'AI guide must use current tool names');
}
console.log('MCP entries: both documentation homepages and feature pages link to the new guides; AI prose uses current names.');
