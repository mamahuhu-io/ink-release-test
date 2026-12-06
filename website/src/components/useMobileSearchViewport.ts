import { useEffect, useState, type RefObject } from 'react';
import { mobileResultsHeight } from '../lib/mobile-layout.mjs';

function viewportBounds(viewport: VisualViewport | null) {
  return { top: viewport?.offsetTop ?? 0, height: viewport?.height ?? window.innerHeight };
}

function revealFocusedInput(field: HTMLInputElement | null, results: HTMLUListElement, top: number, bottom: number) {
  if (!field || document.activeElement !== field) return;
  const fieldRect = field.getBoundingClientRect();
  const headerBottom = document.querySelector('.header')?.getBoundingClientRect().bottom ?? 0;
  const safeTop = Math.max(top, headerBottom) + 12;
  if (fieldRect.top < safeTop || results.getBoundingClientRect().top > bottom - 120) {
    window.scrollBy({ top: fieldRect.top - safeTop, behavior: 'instant' });
  }
}

/** Fit results around a phone keyboard; desktop never receives a style override or scroll. */
export function useMobileSearchViewport(
  input: RefObject<HTMLInputElement | null>,
  results: RefObject<HTMLUListElement | null>,
  searching: boolean,
  resultCount: number,
) {
  const [height, setHeight] = useState<number | undefined>();
  useEffect(() => {
    if (!searching || resultCount === 0) { setHeight(undefined); return; }
    const viewport = window.visualViewport;
    let frame = 0;
    let ensureVisible = false;
    function measure() {
      frame = 0;
      if (window.innerWidth > 700 || !results.current) {
        ensureVisible = false;
        setHeight(undefined);
        return;
      }
      const bounds = viewportBounds(viewport);
      if (ensureVisible) revealFocusedInput(input.current, results.current, bounds.top, bounds.top + bounds.height);
      ensureVisible = false;
      setHeight(mobileResultsHeight({
        width: window.innerWidth,
        viewportHeight: bounds.height,
        viewportTop: bounds.top,
        resultsTop: results.current.getBoundingClientRect().top,
      }));
    }
    function schedule(reveal: boolean) {
      ensureVisible ||= reveal;
      if (!frame) frame = window.requestAnimationFrame(measure);
    }
    const resize = () => schedule(true);
    const scroll = () => schedule(false);
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', scroll);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', scroll, { passive: true });
    schedule(true);
    return () => {
      window.cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', scroll);
    };
  }, [input, results, searching, resultCount]);
  return height;
}
