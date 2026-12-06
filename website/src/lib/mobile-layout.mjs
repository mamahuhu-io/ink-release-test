export function mobileResultsHeight({ width, viewportHeight, viewportTop = 0, resultsTop }) {
  if (width > 700) return undefined;
  const available = viewportTop + viewportHeight - Math.max(resultsTop, viewportTop) - 16;
  return Math.max(0, Math.min(400, Math.floor(available)));
}

export function mountResponsiveDirectory(directory, media) {
  if (!directory) return () => {};
  let mobile = media.matches;
  if (mobile) directory.open = false;
  function update() {
    if (mobile === media.matches) return;
    mobile = media.matches;
    directory.open = !mobile;
  }
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}
