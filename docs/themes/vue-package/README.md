# Vue theme package

Import this entire folder using **Import theme folder**. It contains one theme
with light and dark appearances, local Source Sans Pro (400/600) and Roboto Mono
(400), plus editor CSS for heading rules, quotations and table stripes.

These are the unmodified Latin font subsets from the user-provided
`typora-vue-theme-master/vue/` directory. Chinese and other missing glyphs fall
back to system fonts. Source Sans is covered by the included SIL OFL; Roboto Mono
by the included Apache-2.0 license. Roboto Mono font metadata states
“Copyright 2015 Google Inc. All Rights Reserved.”

The JSON/CSS adaptation references blinkfox/typora-vue-theme and its dark variant
credited to MamoruDS/typora-vue-dark-theme. Their Apache-2.0 license is retained in
LICENSE. No font files or upstream CSS selectors were modified to create a Typora
compatibility layer; this uses Ink's own [theme package contract](../../THEME-PACKAGES.md).

The ID `ink-vue-package` is separate from the earlier `ink-vue` JSON sample so both
can be installed. This is still one Vue design with two appearances.

## Reference remake (2026-09-24)

The displayed name is **Vue**. Re-import this folder and confirm replacement to
update an installed `ink-vue-package`; the ID has not changed.

The light and dark styles now follow the supplied `vue.css` / `vue-dark.css`:
16px body text, 860px reading width, original heading sizes and spacing, green
links, 10% green quotation backgrounds, orange inline code, table borders and
striping. Dark mode has a 2px heading rule, bold 13.6px inline code and monospace
tables. Light mode has a 1px rule and regular 14.72px inline code. Font priority
matches the source: locally installed Ubuntu for light body text and Fira Code
for code, then the bundled Source Sans Pro / Roboto Mono fonts. Dark body text
uses Source Sans Pro. Fonts and their licenses remain unmodified.

This is an Ink adaptation, not a Typora CSS importer. The app's separate document
title, interactive editor controls, rich code syntax highlighting and supported
heading levels retain their existing behavior. The original theme's 100px bottom
padding yields to Ink's scroll-past-end behavior. Missing font glyphs use system
fallbacks. No application UI labels were added.
