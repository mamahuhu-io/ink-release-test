import assert from 'node:assert/strict';
import test from 'node:test';
import { translatedFragment, mountLanguageSwitch } from './language-switch.mjs';

test('language switching maps translated heading slugs, including encoded Chinese and repeated headings', () => {
  const pairs = [['首次启动', 'first-launch'], ['首次启动-1', 'first-launch-1']];
  assert.equal(translatedFragment(`#${encodeURIComponent('首次启动')}`, pairs), '#first-launch');
  assert.equal(translatedFragment('#首次启动-1', pairs), '#first-launch-1');
  assert.equal(translatedFragment('#first-launch', pairs.map(([a, b]) => [b, a])), `#${encodeURIComponent('首次启动')}`);
  for (const hash of ['', '#missing', '#%zz']) assert.equal(translatedFragment(hash, pairs), '');
});

test('language link follows hash changes and restores the base URL when the fragment is removed', () => {
  let handler;
  const browser = { location: { hash: '#intro' }, addEventListener(_type, fn) { handler = fn; }, removeEventListener(_type, fn) { assert.equal(fn, handler); handler = undefined; } };
  const link = { href: '/docs/start/install/', getAttribute() { return this.href; }, setAttribute(_name, value) { this.href = value; } };
  const cleanup = mountLanguageSwitch(link, browser, [['intro', 'introduction']]);
  assert.equal(link.href, '/docs/start/install/#introduction');
  browser.location.hash = ''; handler();
  assert.equal(link.href, '/docs/start/install/');
  cleanup(); assert.equal(handler, undefined);
});
