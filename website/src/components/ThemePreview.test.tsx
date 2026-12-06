import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { BUILTIN_THEMES } from '../../../src/lib/themes/builtinThemes';
import { themeVariables } from '../../../src/lib/themes/themeSchema';
import ThemePreview from './ThemePreview';

afterEach(cleanup);
const themes = BUILTIN_THEMES.map(theme => ({ id: theme.id, name: theme.name, variables: themeVariables(theme, 'light') }));

it.each(['zh', 'en'] as const)('switches three local previews without changing the website or document (%s)', lang => {
  document.documentElement.style.setProperty('--bg', '#fbfbf9');
  const { container } = render(<ThemePreview lang={lang} themes={themes}><p>Same writing sample</p></ThemePreview>);
  const group = screen.getByRole('group');
  expect(group.getAttribute('aria-label')).toBe(lang === 'zh' ? '预览写作主题' : 'Preview writing themes');
  const panel = container.querySelector('.theme-preview-sample') as HTMLElement;
  expect(screen.getByRole('button', { name: 'Ink' }).getAttribute('aria-pressed')).toBe('true');
  for (const name of ['Paper', 'Slate', 'Ink']) {
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getAllByRole('button').filter(button => button.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true');
    expect(panel.dataset.theme).toBe(name);
    expect(screen.getByText('Same writing sample')).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('button', { name: 'Paper' }));
  expect(panel.style.getPropertyValue('--surface-editor')).toBe('#faf8f3');
  expect(document.documentElement.style.getPropertyValue('--bg')).toBe('#fbfbf9');
  expect(screen.getByRole('status').textContent).toContain('Paper');
});
