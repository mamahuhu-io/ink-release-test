# Ink website development

This is the separate Astro website source. The existing `site/` remains the VitePress user-guide and agent-documentation source. Building either site does not enable deployment or release publication.

## Run and check

Install root dependencies first because website controls reuse the application's shadcn components through the `@` alias. Use a Node runtime satisfying the locked website packages' engines as well as the root toolchain; check `npm ci` engine diagnostics on a fresh machine.

```sh
pnpm install --frozen-lockfile
cd website
npm ci
npm run dev
# http://127.0.0.1:4325/
npm run check
```

`npm run check` runs search/routing and UI tests, builds Astro, checks generated bilingual links/content, and audits theme and locale migration flows. Build output is `dist/` in this directory. These checks do not replace browser visual/native application acceptance.

## Content and routes

English uses `/`; Chinese uses `/zh/`. Legacy `/en/` paths redirect to the English root equivalents. `src/lib/locale-routing.mjs` defines prefixes and canonical path conversion; language-switch behavior preserves the counterpart path and relevant URL state. New languages require translated content and route entry points as well as routing configuration.

Documentation content lives under `src/content/`. Keep English/Chinese counterparts and `docs-translation-manifest.json` synchronized. App UI catalogue translation is a separate pipeline. Marketing components, docs layouts, theme catalogue and search share the current locale helpers.

Search loads the generated same-origin search index on interaction. It matches local document text, supports keyboard navigation and composition handling, and does not translate queries or provide semantic search. The editor illustration is labeled as an illustration, not a native screenshot.

## Repository and publication configuration

`src/lib/site-config.mjs` owns the website's repository link. `PUBLIC_GITHUB_URL` can override it; an explicitly empty value hides repository entries. A configured URL does not prove that a public repository exists. Review this setting, release/download data, licenses and hosting before publishing.

Keep capability claims aligned with [product boundaries](../docs/PRODUCT-BOUNDARIES.md), [development status](../docs/DEVELOPMENT-STATUS.md) and [documentation maintenance](../docs/README.md). Historical V1–V10 implementation and QA logs and expired preview exceptions are archived privately; they are not current development requirements or publication approval.
