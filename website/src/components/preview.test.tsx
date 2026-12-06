import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DocSearch from './DocSearch';
import MobileNav from './MobileNav';

const index = [
  { lang: 'zh', title: '安装 Ink', heading: '首次启动', text: '安装与启动指南 pnpm install', url: '/zh/docs/start/install/#首次启动' },
  { lang: 'en', title: 'Install Ink', heading: 'First launch', text: 'Installation guide pnpm install', url: '/docs/start/install/#first-launch' },
];

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('documentation search DOM behavior (no browser or network access)', () => {
  it.each(['zh', 'en'] as const)('searches both languages from the %s interface and clears with Escape', async lang => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => index });
    vi.stubGlobal('fetch', fetch);
    render(<DocSearch lang={lang} />);
    expect(fetch).not.toHaveBeenCalled();
    const input = screen.getByRole('searchbox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'PNPM' } });
    const links = await screen.findAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe(index[lang === 'zh' ? 0 : 1].url);
    expect(fetch).toHaveBeenCalledWith('/search-index.json', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(links[0]);
    fireEvent.keyDown(links[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(links[1]);
    fireEvent.keyDown(links[1], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(links[0]);
    fireEvent.keyDown(links[0], { key: 'Escape' });
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(document.activeElement).toBe(input);
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('retries a failed fetch and handles no results, IME composition and the clear button', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true, json: async () => index }));
    render(<DocSearch lang="zh" />);
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: '安装' } });
    fireEvent.click(await screen.findByRole('button', { name: '重试' }));
    const link = await screen.findByRole('link');
    act(() => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowDown', isComposing: true });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect((input as HTMLInputElement).value).toBe('安装');
    fireEvent.change(input, { target: { value: 'no-such-document' } });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('没有找到');
    fireEvent.click(screen.getByRole('button', { name: '清空搜索' }));
    expect((input as HTMLInputElement).value).toBe('');
    expect(link.isConnected).toBe(false);
  });

  it('shows loading while an explicitly retried request is pending', async () => {
    let complete: (value: unknown) => void = () => {};
    const pending = new Promise(resolve => { complete = resolve; });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(pending));
    render(<DocSearch lang="en" />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'install' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await act(async () => { complete({ ok: true, json: async () => index }); });
    expect(await screen.findAllByRole('link')).toHaveLength(2);
  });

  it.each([
    { ok: false, json: async () => index },
    { ok: true, json: async () => [{ ...index[0], url: 'https://invalid.example/' }] },
  ])('reports unavailable search rather than false zero results for an invalid index', async response => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    render(<DocSearch lang="en" />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'install' } });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('unavailable');
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('mobile navigation DOM behavior', () => {
  it.each(['zh', 'en'] as const)('menu destinations and language switch stay usable after opening (%s)', lang => {
    const prefix = lang === 'zh' ? '/zh' : '';
    const labels = lang === 'en' ? ['Features', 'Themes', 'Guides', 'Get Ink'] : ['功能', '主题', '使用文档', '获取 Ink'];
    const routes = ['/features/', '/themes/', '/docs/', '/download/'];
    const links = routes.slice(0, 3).map((route, index) => ({ href: prefix + route, label: labels[index], current: index === 1 }));
    render(<header className="header"><a href={lang === 'en' ? '/zh/themes/paper/' : '/themes/paper/'}>Language</a><MobileNav lang={lang} links={links} download={{ href: prefix + routes[3], label: labels[3], current: false }} /></header>);
    const trigger = screen.getByRole('button');
    for (let index = 0; index < routes.length; index++) {
      fireEvent.click(trigger);
      const destination = screen.getByRole('link', { name: labels[index] });
      expect(destination.getAttribute('href')).toBe(prefix + routes[index]);
      expect(destination.getAttribute('aria-current')).toBe(index === 1 ? 'page' : null);
      destination.addEventListener('click', event => event.preventDefault(), { once: true });
      fireEvent.click(destination);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
    }
    fireEvent.click(trigger);
    const language = screen.getByRole('link', { name: 'Language' });
    expect(fireEvent.pointerDown(language)).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(language.getAttribute('href')).toBe(lang === 'en' ? '/zh/themes/paper/' : '/themes/paper/');
  });
  const props = { lang: 'en' as const, links: [{ href: '/features/', label: 'Features', current: true }, { href: '/docs/', label: 'Guides', current: false }], download: { href: '/download/', label: 'Get Ink', current: false } };
  it('toggles the panel, closes on Escape/outside focus and marks the current link', async () => {
    render(<header className="header"><MobileNav {...props} /><a href="#main">Outside</a></header>);
    const trigger = screen.getByRole('button', { name: 'Open navigation' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: /Features/ })).toBeNull();
    fireEvent.click(trigger);
    const features = screen.getByRole('link', { name: /Features/ });
    expect(features.getAttribute('aria-current')).toBe('page');
    expect(document.getElementById(trigger.getAttribute('aria-controls') ?? '')?.hidden).toBe(false);
    act(() => features.focus());
    fireEvent.keyDown(features, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    act(() => screen.getByRole('link', { name: 'Outside' }).focus());
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'));
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    const destination = screen.getByRole('link', { name: /Features/ });
    destination.addEventListener('click', event => event.preventDefault(), { once: true });
    fireEvent.click(destination);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
