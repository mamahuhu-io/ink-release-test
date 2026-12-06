import { BUILTIN_THEMES } from '../../../src/lib/themes/builtinThemes';
import { themeVariables } from '../../../src/lib/themes/themeSchema';

const descriptions = {
  default: {
    zh: ['Ink', '熟悉的留白，安静的开始。', '沿用 Ink 默认外观与写作排版，为日常记录和长文写作留出清晰、安静的空间。', '默认配色与排版', '适合从这里开始'],
    en: ['Ink', 'A quiet place to begin.', 'The default Ink appearance and writing typography give everyday notes and longer pieces a clear, quiet space.', 'Default colors & typography', 'A familiar starting point'],
  },
  'ink-paper': {
    zh: ['Paper', '纸张般温润，文字慢慢展开。', '暖色背景与衬线写作字体，让阅读与书写多一点纸张的温度。实际字形随设备上的可用字体而变化。', '暖色配色与衬线字体', '16px 正文 · 1.8 倍行高'],
    en: ['Paper', 'A little warmth for your words.', 'Warm surfaces and a serif writing font bring a paper-like feel to reading and writing. Actual glyphs depend on fonts available on your device.', 'Warm colors & serif typography', '16px body · 1.8 line height'],
  },
  'ink-midnight': {
    zh: ['Slate', '清透的蓝灰，专注眼前的文字。', '偏冷的蓝灰配色搭配简洁排版，给写作空间一种沉静、清晰的感受。', '冷色配色与蓝色点缀', '15px 正文 · 1.65 倍行高'],
    en: ['Slate', 'Cool tones. Clear thoughts.', 'A cool blue-gray palette and simple typography bring a calm, clear feel to your writing space.', 'Cool colors & blue accents', '15px body · 1.65 line height'],
  },
};
const slugs = ['ink', 'paper', 'slate'];

export const themeCatalog = BUILTIN_THEMES.map((theme, index) => ({
  slug: slugs[index],
  id: theme.id,
  name: theme.name,
  copy: descriptions[theme.id as keyof typeof descriptions],
  variables: themeVariables(theme, 'light'),
}));
