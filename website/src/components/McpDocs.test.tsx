import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (lang: string, path: string) => readFileSync(`src/content/${lang}/${path}.md`, 'utf8');
it.each(['en', 'zh'])('MCP reference matches all actual server tool names (%s)', lang => {
  const server = readFileSync('../mcp-server/index.js', 'utf8');
  const names = [...server.slice(server.indexOf('const TOOLS = ['), server.indexOf('async function handleSearchNotes')).matchAll(/^ {4}name: '([^']+)'/gm)].map(match => match[1]);
  expect(names).toHaveLength(12);
  const rows = [...read(lang, 'reference/mcp').matchAll(/^\| `([^`]+)` \|/gm)].map(match => match[1]);
  expect(rows.sort()).toEqual(names.sort());
  const ai = read(lang, 'concepts/ai');
  expect(ai).not.toContain('update_note');
  expect(ai).toContain('update_document');
  for (const path of ['guides/connect-external-ai', 'reference/mcp', 'troubleshooting/mcp-connection']) expect(ai).toContain(`/docs/${path}/`);
});

it.each(['en', 'zh'])('connection guide distinguishes configured status, generated config, and client restart (%s)', lang => {
  const guide = read(lang, 'guides/connect-external-ai');
  for (const text of ['Node.js 18+', 'Bun 1+', 'OpenCode', 'Codex', 'list_document_roots', 'search_documents', 'get_document', 'create_document']) expect(guide).toContain(text);
  expect(guide).toContain(lang === 'en' ? 'command palette' : '命令面板');
  expect(read(lang, 'reference/mcp')).toContain('expectedMtime');
});
