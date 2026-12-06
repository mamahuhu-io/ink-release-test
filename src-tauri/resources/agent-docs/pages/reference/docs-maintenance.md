# Documentation Maintenance

Source: reference/docs-maintenance.md
URL: /reference/docs-maintenance

# Documentation Maintenance

The public guide lives in `site/` and follows the current Ink document interface. Repository `docs/` contains contributor information and historical decisions.

## When To Update

Update the guide when file operations, editing, shortcuts, themes, Git, AI, platform behavior or distribution changes. Verify the visible interface and command policy before copying a feature description from an older release or ADR.

## Review Workflow

1. Update the relevant concept, guide or reference.
2. Align the homepage, navigation and metadata with that behavior.
3. Remove obsolete pages and update all internal links when routes change; this unreleased product does not retain compatibility redirects.
4. Run `pnpm docs:build`, which also regenerates bundled agent documentation.
5. Check links, navigation, local search and changed pages in a browser.
6. Complete the repository's review and release gates before publishing.

## Current Boundaries

Describe files, folders and document tabs as the main workflow. Knowledge-base types, Inbox, relationships and custom views are not current interface features. Retained format renderers should be documented as such.

Do not claim published installers, automatic updates or platform validation based solely on retained release scripts. The current distribution status is recorded under [Distribution And Updates](/reference/release-channels).