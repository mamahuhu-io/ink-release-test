import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { themeCatalog } from '../lib/theme-catalog';
import { parseTheme } from '../../../src/lib/themes/themeSchema';
import { compileThemeCss } from '../../../src/lib/themes/themeCss';

it('catalog exposes three built-in themes with stable routes and bilingual descriptions', () => {
  expect(themeCatalog.map(theme => theme.slug)).toEqual(['ink', 'paper', 'slate']);
  expect(new Set(themeCatalog.map(theme => theme.id)).size).toBe(3);
  for (const theme of themeCatalog) {
    for (const lang of ['zh', 'en'] as const) expect(theme.copy[lang].every(text => text.trim().length > 0)).toBe(true);
    expect(theme.name).toBe(theme.copy.en[0]);
  }
  expect(themeCatalog[1].variables['--surface-editor']).toBe('#faf8f3');
  expect(themeCatalog[2].variables['--surface-editor']).toBe('#f5f7fc');
});

it.each(['create', 'packages', 'reference'])('published %s examples match across languages and pass actual Ink validation', slug => {
  const english = readFileSync(`src/content/en/themes/${slug}.md`, 'utf8');
  const chinese = readFileSync(`src/content/zh/themes/${slug}.md`, 'utf8');
  const pattern = /^```(\w+)\n([\s\S]*?)^```/gm;
  const blocks = [...english.matchAll(pattern)];
  expect([...chinese.matchAll(pattern)].map(match => [match[1], match[2]])).toEqual(blocks.map(match => [match[1], match[2]]));
  for (const [, kind, code] of blocks) {
    if (kind === 'json') expect(() => parseTheme(code)).not.toThrow();
    if (kind === 'css') expect(() => compileThemeCss(code, 'editor.css', 'my-folder-theme')).not.toThrow();
  }
});
