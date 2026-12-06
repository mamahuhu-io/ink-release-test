import { localizedPath, defaultLanguage } from './locale-routing.mjs';

function normalizeGuideLink(node) {
  if (node.type !== 'link' || !/^\/(start|concepts|guides|reference|troubleshooting)\//.test(node.url)) return;
  const [path, hash] = node.url.split('#');
  const target = path.replace(/\/$/, '');
  const fragment = hash ? `#${hash}` : '';
  node.url = `/docs${target}/${fragment}`;
}

function localizeDocumentLink(node, lang) {
  if (node.type !== 'link') return;
  const document = /^\/(?:docs|themes)(?:\/|$)/.test(node.url);
  const download = /^\/download\/?(?:#.*)?$/.test(node.url);
  if (document || download) node.url = localizedPath(node.url, lang);
}

function adaptNode(node, lang) {
  normalizeGuideLink(node);
  localizeDocumentLink(node, lang);
  if (node.type === 'text') node.value = node.value.replace(/^:::[ \t]*(?:v-pre)?[ \t]*$/gm, '');
  for (const child of node.children ?? []) adaptNode(child, lang);
}

/** Adapt existing authored VitePress documents without changing their source. */
export default function previewMarkdown() {
  return function transform(tree, file) {
    const lang = file.path.match(/\/content\/([^/]+)\//)?.[1] ?? defaultLanguage;
    adaptNode(tree, lang);
  };
}
