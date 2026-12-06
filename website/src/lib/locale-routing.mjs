/** Prefixes are reserved language routes; English is the global default. */
export const locales = [
  { code: 'en', prefix: '', htmlLang: 'en', label: 'English' },
  { code: 'zh', prefix: '/zh', htmlLang: 'zh-CN', label: '中文' },
];
export const defaultLanguage = 'en';

function matches(path, prefix) {
  return path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`) || path.startsWith(`${prefix}#`);
}

export function language(path) {
  return locales.find(locale => locale.prefix && matches(path, locale.prefix))?.code ?? defaultLanguage;
}

export function localizedPath(path, code) {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const locale = locales.find(item => item.code === code);
  if (!locale) throw new Error(`Unknown locale: ${code}`);
  const prefix = [...locales.map(item => item.prefix).filter(Boolean), '/en'].find(value => matches(path, value));
  let clean = prefix ? path.slice(prefix.length) : path;
  if (!clean.startsWith('/')) clean = `/${clean}`;
  return locale.prefix + clean;
}
