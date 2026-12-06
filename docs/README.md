# Documentation map and maintenance

| Read | Purpose |
| --- | --- |
| [Getting Started](GETTING-STARTED.md) | Tooling, source map and verification commands |
| [Product boundaries](PRODUCT-BOUNDARIES.md) | Enabled product direction and capability limits |
| [Architecture](ARCHITECTURE.md) | Current system ownership and data flow |
| [Abstractions](ABSTRACTIONS.md) | Model/controller contracts and source entry points |
| [Terminology](TERMINOLOGY.md) | Current names and intentionally preserved formats |
| [Development status](DEVELOPMENT-STATUS.md) | Confirmed follow-up work and release prerequisites |
| [Dependency sources](DEPENDENCY-SOURCES.md) | Pinned external source and access requirements |
| [Performance](PERFORMANCE.md) | Repeatable measurements and budgets |
| [Custom themes](CUSTOM-THEMES.md), [theme packages](THEME-PACKAGES.md) | Public presentation contracts |
| [Brand identity](brand-identity.md) | Current icon sources and export boundary |
| [ADRs](adr/README.md) | Dated architectural decisions and provenance |

## Maintenance rules

Formal docs describe the current implementation, with source entry points that contributors can inspect. Replace superseded progress language with verified current behavior; never infer implementation or acceptance from an old plan or report. Preserve design rationale, data/permission boundaries and unresolved work when condensing history.

ADRs remain dated historical decisions. Supersede a decision with a new ADR rather than rewriting it. Existing ADR edits require the repository owner's explicit request. Current quality policy is defined by AGENTS.md and ADR-0208, not expired service exceptions in historical records.

Private plans, intermediate scans, QA evidence and historical design materials are kept outside the public source. Public documentation must not require those files to explain the current application. Moving a historical record does not update its old status or reactivate its authorization.

`site/` supplies the user guide and generated agent docs. `website/` is a separate site with its own source/build. Keep shared product claims aligned; build each changed documentation surface through its existing commands. Theme examples and licenses in `docs/themes/` are also test inputs and remain public.

Public source delivery uses a separate repository and reviewed file selection, not two remotes pushing the same private history. No export automation or GitHub publication is enabled by this documentation cleanup.
