const english = import.meta.glob('../../../site/{start,concepts,guides,reference,troubleshooting}/**/*.md', { eager: true });
const authored = import.meta.glob('../content/*/**/*.md', { eager: true });
export const sections = [
  { id: 'start', zh: '开始使用', en: 'Getting started' },
  { id: 'concepts', zh: '核心概念', en: 'Concepts' },
  { id: 'guides', zh: '操作指南', en: 'Guides' },
  { id: 'themes', zh: '主题', en: 'Themes' },
  { id: 'reference', zh: '参考', en: 'Reference' },
  { id: 'troubleshooting', zh: '故障排查', en: 'Troubleshooting' },
];

export function documents(lang) {
  const sources = new Map(lang === 'en' ? Object.entries(english).map(([path, page]) => [path.split('/site/')[1].replace(/\.md$/, ''), page]) : []);
  for (const [path, page] of Object.entries(authored)) {
    const match = path.match(/\/content\/([^/]+)\/(.*)\.md$/);
    if (match?.[1] === lang) sources.set(match[2], page);
  }
  return [...sources].map(([slug, page]) => {
    return { slug, page, title: page.getHeadings().find(heading => heading.depth === 1)?.text || slug };
  }).sort((a, b) => {
    const group = sections.findIndex(section => a.slug.startsWith(`${section.id}/`)) - sections.findIndex(section => b.slug.startsWith(`${section.id}/`));
    return group || a.slug.localeCompare(b.slug);
  });
}
