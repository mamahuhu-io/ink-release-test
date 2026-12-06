import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { mountMobileMenuDismiss } from '../lib/mobile-menu.mjs';

type Link = { href: string; label: string; current: boolean };
type Props = { lang: 'zh' | 'en'; links: Link[]; download: Link };

export default function MobileNav({ lang, links, download }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const labels = lang === 'en' ? { open: 'Open navigation', close: 'Close navigation' } : { open: '打开导航菜单', close: '关闭导航菜单' };

  useEffect(() => {
    const header = root.current?.closest('.header');
    header?.setAttribute('data-mobile-menu-ready', '');
    return () => header?.removeAttribute('data-mobile-menu-ready');
  }, []);

  useEffect(() => {
    if (!open) return;
    return mountMobileMenuDismiss({
      document,
      media: window.matchMedia('(max-width: 700px)'),
      contains: (target: EventTarget | null) => target instanceof Node && Boolean(root.current?.contains(target)),
      dismiss: (restoreFocus: boolean) => {
        setOpen(false);
        if (restoreFocus) trigger.current?.focus();
      },
    });
  }, [open]);

  return <div ref={root} className="mobile-menu">
    <Button ref={trigger} type="button" variant="ghost" className="mobile-menu-toggle"
      aria-label={open ? labels.close : labels.open} aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        {open ? <path d="m6 6 12 12M6 18 18 6" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
      </svg>
    </Button>
    <div id={id} className="mobile-menu-panel" hidden={!open}>
      <div className="mobile-menu-content">
        {links.map(link => <a key={link.href} className="mobile-menu-link" href={link.href}
          aria-current={link.current ? 'page' : undefined} onClick={() => setOpen(false)}>
          <span>{link.label}</span><span aria-hidden="true">→</span>
        </a>)}
        <a className="button primary mobile-menu-download" href={download.href}
          aria-current={download.current ? 'page' : undefined} onClick={() => setOpen(false)}>
          {download.label}<span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  </div>;
}
