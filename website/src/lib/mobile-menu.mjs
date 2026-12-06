/** Dismiss a non-modal navigation disclosure without trapping page focus. */
export function mountMobileMenuDismiss({ document, media, contains, dismiss }) {
  function pointer(event) { if (!contains(event.target)) dismiss(false); }
  function keyboard(event) {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    dismiss(true);
  }
  function breakpoint() { if (!media.matches) dismiss(false); }
  document.addEventListener('pointerdown', pointer);
  document.addEventListener('focusin', pointer);
  document.addEventListener('keydown', keyboard);
  media.addEventListener('change', breakpoint);
  return () => {
    document.removeEventListener('pointerdown', pointer);
    document.removeEventListener('focusin', pointer);
    document.removeEventListener('keydown', keyboard);
    media.removeEventListener('change', breakpoint);
  };
}
