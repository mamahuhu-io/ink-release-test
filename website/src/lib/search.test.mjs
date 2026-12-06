import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSearchEntries, searchDocuments, searchTokens } from './search.mjs';

const documents = [
  { lang: 'zh', title: '安装 Ink', heading: '从源码运行', text: '安装开发环境，运行 pnpm install 与 pnpm tauri dev。', url: '/zh/docs/start/install/#从源码运行' },
  { lang: 'en', title: 'Install Ink', heading: 'Run from source', text: 'Install prerequisites, run pnpm install and pnpm tauri dev.', url: '/docs/start/install/#run-from-source' },
  { lang: 'zh', title: 'Git 版本管理', heading: '远程仓库', text: '连接远程 Git 仓库，审阅修改并推送。', url: '/zh/docs/concepts/git/#远程仓库' },
  { lang: 'zh', title: 'Git 版本管理', heading: '历史', text: 'Git 保存本地版本历史。', url: '/zh/docs/concepts/git/#历史' },
];

test('Chinese and English body searches find sections in either interface language', () => {
  assert.equal(searchDocuments(documents, '开发环境', 'en').results[0].url, documents[0].url);
  assert.equal(searchDocuments(documents, 'prerequisites', 'zh').results[0].url, documents[1].url);
  assert.equal(searchDocuments(documents, 'PNPM INSTALL', 'en').results[0].lang, 'en');
});

test('all words must match, results are deduplicated per document and bounded', () => {
  assert.equal(searchDocuments(documents, 'Git 仓库', 'zh').total, 1);
  assert.equal(searchDocuments(documents, 'Git', 'zh').total, 1);
  assert.equal(searchDocuments(documents, 'Git install', 'zh').total, 0);
  assert.equal(searchDocuments(documents, 'install', 'en', 1).results.length, 1);
});

test('empty, punctuation, HTML-looking and long queries do not crash or match everything', () => {
  assert.deepEqual(searchTokens('   +?[]   '), []);
  assert.equal(searchDocuments(documents, '   ', 'zh').total, 0);
  assert.equal(searchDocuments(documents, '<img src=x onerror=alert(1)>', 'zh').total, 0);
  assert.equal(searchDocuments(documents, 'x'.repeat(5000), 'en').total, 0);
});

test('index uses real heading slugs and ignores headings inside fenced code', () => {
  const raw = '# 安装 Ink\n\n简介。\n\n## 从源码运行\n\n输入命令。\n\n```md\n# Not a heading\n```\n\n## 首次启动\n\n打开文件。';
  const headings = [{ depth: 1, slug: '安装-ink', text: '安装 Ink' }, { depth: 2, slug: '从源码运行', text: '从源码运行' }, { depth: 2, slug: '首次启动', text: '首次启动' }];
  const entries = buildSearchEntries({ lang: 'zh', slug: 'start/install', raw, headings });
  assert.equal(entries.length, 3);
  assert.equal(entries[1].url, '/zh/docs/start/install/#从源码运行');
  assert.match(entries[1].text, /Not a heading/);
  assert.equal(entries[2].heading, '首次启动');
});

test('the best section wins within a document and title matches rank above body-only matches', () => {
  const source = [
    { lang: 'en', title: 'Other guide', heading: 'Overview', text: 'Git remote basics', url: '/docs/other/' },
    { lang: 'en', title: 'Git', heading: 'Overview', text: 'Version history', url: '/docs/git/' },
    { lang: 'en', title: 'Git', heading: 'Remote', text: 'Connect your repository', url: '/docs/git/#remote' },
  ];
  assert.equal(searchDocuments(source, 'Git', 'en').results[0].title, 'Git');
  assert.equal(searchDocuments(source, 'remote', 'en').results[0].url, '/docs/git/#remote');
});
