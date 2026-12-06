/** Heading pairs come from the reviewed, structurally matching translated documents. */
export function translatedFragment(hash, pairs) {
  let slug;
  try { slug = decodeURIComponent(hash.replace(/^#/, '')); }
  catch { return ''; }
  const translated = pairs.find(([source]) => source === slug)?.[1];
  return translated ? `#${encodeURIComponent(translated)}` : '';
}

export function mountLanguageSwitch(link, browser, pairs) {
  if (!link) return () => {};
  const base = link.getAttribute('href');
  function update() { link.setAttribute('href', base + translatedFragment(browser.location.hash, pairs)); }
  update();
  browser.addEventListener('hashchange', update);
  return () => browser.removeEventListener('hashchange', update);
}
