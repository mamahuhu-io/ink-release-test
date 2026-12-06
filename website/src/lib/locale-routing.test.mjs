import assert from 'node:assert/strict';
import test from 'node:test';
import { language, localizedPath, locales } from './locale-routing.mjs';

test('English is the default root and Chinese uses a registered path prefix', () => {
  assert.equal(language('/'), 'en');
  assert.equal(language('/docs/'), 'en');
  assert.equal(language('/zh'), 'zh');
  assert.equal(language('/zh/docs/'), 'zh');
  assert.equal(language('/zhang/'), 'en');
  assert.deepEqual(locales.map(item => item.prefix), ['', '/zh']);
});

test('localized paths preserve fragments and queries and normalize old English prefixes', () => {
  for (const path of ['/docs/', '/en/docs/', '/zh/docs/']) {
    assert.equal(localizedPath(path, 'en'), '/docs/');
    assert.equal(localizedPath(path, 'zh'), '/zh/docs/');
  }
  assert.equal(localizedPath('/en', 'zh'), '/zh/');
  assert.equal(localizedPath('/zh', 'en'), '/');
  assert.equal(localizedPath('/zh/docs/?q=a#heading', 'en'), '/docs/?q=a#heading');
  assert.equal(localizedPath('/?q=a#heading', 'zh'), '/zh/?q=a#heading');
  for (const path of ['https://example.com/en/', '//example.com/en/', '#intro']) assert.equal(localizedPath(path, 'zh'), path);
  assert.throws(() => localizedPath('/', 'unknown'), /Unknown locale/);
});
