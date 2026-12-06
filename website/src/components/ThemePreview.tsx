import { useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

type Theme = { id: string; name: string; variables: Record<string, string> };

export default function ThemePreview({ lang, themes, children }: { lang: 'zh' | 'en'; themes: Theme[]; children: ReactNode }) {
  const [selected, setSelected] = useState(themes[0]);
  const en = lang === 'en';
  return <div className="theme-preview">
    <div className="theme-preview-toolbar">
      <fieldset className="theme-preview-options" aria-label={en ? 'Preview writing themes' : '预览写作主题'}>
        {themes.map(theme => <Button key={theme.id} variant="ghost" type="button" aria-pressed={selected.id === theme.id}
          className="theme-preview-option" onClick={() => setSelected(theme)}>
          <span className="theme-preview-swatch" style={{ background: theme.variables['--surface-editor'] ?? '#fff' }} aria-hidden="true" />{theme.name}
        </Button>)}
      </fieldset>
      <p className="theme-preview-caption">{en ? 'Theme illustration · not an app screenshot' : '主题效果示意 · 非应用截图'}</p>
    </div>
    <div className="theme-preview-sample" data-theme={selected.name} style={selected.variables as CSSProperties}>{children}</div>
    <p className="theme-preview-note" role="status" aria-live="polite">{en ? `${selected.name} · Light appearance. Only this preview changes.` : `${selected.name} · 浅色外观，仅切换此处预览。`}</p>
  </div>;
}
