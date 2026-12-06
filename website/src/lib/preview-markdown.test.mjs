import assert from 'node:assert/strict';
import test from 'node:test';
import previewMarkdown from './preview-markdown.mjs';

function link(url, lang) {
  const node = { type: 'link', url, children: [{ type: 'text', value: 'Example' }] };
  const tree = { type: 'root', children: [node] };
  previewMarkdown()(tree, { path: `/src/content/${lang}/themes/create.md` });
  return node.url;
}

test('catalog routes and canonical authoring routes stay distinct in both languages', () => {
  for (const lang of ['zh', 'en']) {
    const prefix = lang === 'zh' ? '/zh' : '';
    for (const url of ['/themes/', '/themes/paper/', '/docs/themes/create/', '/docs/themes/reference/#limits']) {
      assert.equal(link(url, lang), prefix + url);
    }
  }
});

test('legacy guide links still work and external or already-localized links are preserved', () => {
  assert.equal(link('/guides/manage-display-preferences/', 'en'), '/docs/guides/manage-display-preferences/');
  for (const url of ['https://example.com/themes/', '#intro', '/en/themes/paper/']) {
    assert.equal(link(url, 'en'), url);
  }
});
