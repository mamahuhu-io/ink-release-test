# Contribute

Source: reference/contribute.md
URL: /reference/contribute

# Contribute

Ink is maintained as an independent application. The repository README records its origin and licensing.

Public Ink feedback and contribution channels are not configured yet. When available, Ink will show its configured channels in the Contribute panel. Upstream product boards and repositories are not Ink support channels.

For local development, follow the repository Getting Started and contributing guides. Bug reports should include reproduction steps and sanitized diagnostics, without private documents or credentials.

---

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

---

# Document Expressions

Source: reference/document-expressions.md
URL: /reference/document-expressions

# Document Expressions

Document expressions let rendered content read values from Ink documents. The `{{...}}` template form currently runs in HTML blocks. Sheet formulas use the same `[[note]].field` reference forms inside `=` formulas, but spreadsheet calculations still use IronCalc functions.

## Reference Syntax

| Expression | Result |
| --- | --- |
| `{{status}}` | Current document property. |
| `{{this.status}}` | Current document property with explicit `this`. |
| `{{[[project-alpha]].status}}` | Scalar property from another document. |
| `{{[[device]].power.watts}}` | Nested scalar frontmatter path. |
| `{{[[essay]].has_notes}}` | Relationship or array property as comma-separated text. |
| `{{[[essay]].title}}` | Referenced document title. |
| `{{[[budget]].B5}}` | Single cell from a sheet document. |
| `{{[[brief]].2}}` | Second raw body line from another document. |

Wikilink targets resolve like normal Ink links, so they can use filenames, paths, or document titles when those targets are unambiguous.

Line references are 1-based and exclude YAML frontmatter. `[[note]].A1` means grid or cell access and may split comma-separated content. `[[note]].1` means the whole first body line, preserving commas as text.

## Values

Properties can resolve to strings, numbers, booleans, `null`, or arrays of strings, numbers, and booleans. Arrays render as comma-separated text unless you pass them to `json(...)`.

Unresolved expressions remain visible as escaped placeholders, such as `{{missing_property}}`, so broken dashboards fail visibly instead of silently showing the wrong value.

Expression output is escaped as text by default. A property value such as `<strong>Draft</strong>` displays as text, not as live HTML.

## Formatting Helpers

| Helper | Example |
| --- | --- |
| `upper(value)` | `{{upper(status)}}` |
| `lower(value)` | `{{lower(status)}}` |
| `title(value)` | `{{title(status)}}` |
| `trim(value)` | `{{trim(name)}}` |
| `truncate(value, length, suffix?)` | `{{truncate(summary, 120)}}` |
| `replace(value, from, to)` | `{{replace(status, "_", " ")}}` |
| `round(value, digits?)` | `{{round(score, 1)}}` |
| `formatNumber(value, digits?)` | `{{formatNumber(revenue, 0)}}` |
| `formatPercent(value, digits?)` | `{{formatPercent(conversion_rate, 1)}}` |
| `formatCurrency(value, currency, digits?)` | `{{formatCurrency(amount, "USD", 0)}}` |
| `formatDate(value, format?)` | `{{formatDate(publish_date, "long")}}` |
| `default(value, fallback)` | `{{default(status, "Draft")}}` |
| `isEmpty(value)` | `{{isEmpty(owner)}}` |
| `json(value)` | `{{json([[essay]].has_notes)}}` |

`formatDate` supports `short`, `medium`, `long`, and `YYYY-MM-DD`. Formatting uses the app locale when available.

The only operator is `+`, which concatenates text:

```html
<p>{{first_name + " " + last_name}}</p>
```

Document expressions do not run arbitrary JavaScript. They do not support loops, mutation, user-defined functions, raw HTML interpolation, or remote data access.

## Structured JSON

Use `json(...)` when an HTML block script needs data instead of already-rendered text:

```html
<script type="application/json" id="notes-data">
{{json([[essay]].has_notes)}}
</script>
```

For scalar values, `json(...)` returns the JSON representation of that value. For a wikilink or a relationship array made of wikilinks, it returns document summary objects:

```json
{
  "title": "Acceleration whiplash",
  "target": "acceleration-whiplash",
  "path": "/documents/acceleration-whiplash.md",
  "status": "Evergreened",
  "raw": "[[acceleration-whiplash]]",
  "deepLink": "ink://documents/acceleration-whiplash.md"
}
```

The JSON is escaped so it cannot close the surrounding script tag. Put it in a non-executable script tag, then parse it from a `scripts="sandboxed"` HTML block when you need to build markup with standard DOM APIs.

## Sheet Formula Parity

The same document target forms work in sheet formulas:

```txt
=[[newsletter-revenue]].B5
=[[project-alpha]].status
=[[launch-brief]].2
```

Use [Spreadsheet Formulas](/reference/spreadsheet-functions) for spreadsheet-specific syntax and IronCalc function behavior.

---

# Existing Documents

Source: reference/existing-documents.md
URL: /reference/existing-documents

# Existing Documents

Ink opens ordinary files and preserves their existing content. No metadata cleanup or special directory structure is required to start editing.

## Markdown And YAML

New documents use plain Markdown. Existing YAML remains user content and can be inspected or edited in Source. Do not remove fields solely because Ink does not expose a dedicated control for them; other tools may use them.

Opening a folder does not seed templates or migrate its Markdown. Ink stores its settings and sessions separately from document content.

## Links And Attachments

Use standard Markdown links for portable document references. Existing wikilinks are supported where the renderer recognizes them; check relative references when moving files outside Ink. Keep linked images and attachments with the documents they belong to.

## Supported Extended Content

The editor retains spreadsheet rendering for `_display: sheet` documents, fenced HTML previews, whiteboards and supported media previews. Their format-specific metadata belongs to the file. These formats do not require a knowledge-management workflow.

See [Spreadsheet File Format](/reference/spreadsheet-format), [HTML Blocks](/guides/use-html-blocks) and [Files And Media](/concepts/files-and-media). Use Source to inspect the original text when a format does not have a dedicated editing action.

---

# File Layout

Source: reference/file-layout.md
URL: /reference/file-layout

# File Layout

Use ordinary folders and Markdown files. No special folder, type definition or saved-view file is needed to start writing.

```text
writing/
  draft.md
  projects/
    design.md
    review.md
  attachments/
    diagram.png
    reference.pdf
```

The Files sidebar shows nested folders and files together. Choose filenames and relative links that also make sense outside Ink.

## Attachments

Images imported by the editor are stored as files and referenced from Markdown. Keep linked attachments with the documents when moving or sharing a folder. Supported media can be previewed; other files can be opened with the system application.

## Existing Metadata

Existing YAML remains in the document. Ink does not require `type`, `belongs_to`, type-definition documents or a `views/` directory. See [Existing Documents](/reference/existing-documents) before following an older knowledge-base tutorial.

## Local Settings And Git

Window/session preferences and custom themes are installation-local. Git's `.git/` directory contains repository metadata and is not a document folder. Git is optional, and a folder may sit inside a larger repository; see [Git](/concepts/git) for the scope of repository operations.

---

# Frontmatter

Source: reference/frontmatter-fields.md
URL: /reference/frontmatter-fields

# Frontmatter

YAML frontmatter is optional in Ink. New Markdown documents do not need generated metadata; existing YAML is preserved as document content.

```md
---
title: Release notes
status: draft
---
# Release notes

Write here.
```

Use **Source** (`Cmd/Ctrl+\`) to inspect or edit YAML. Invalid frontmatter is highlighted to help locate syntax errors.

## Existing Special Formats

Some retained renderers read format-specific metadata, including `_display: sheet` and `_sheet` for spreadsheet files. Those fields are not required for ordinary writing; see [Spreadsheet File Format](/reference/spreadsheet-format) if you already use that format.

The old knowledge application also used fields such as `type`, `belongs_to`, `related_to`, `_sidebar_label` and `_pinned_properties`. Their presence in an existing file does not enable a type sidebar, relationship editor or Properties panel in Ink. Preserve them if another tool uses them; do not delete user metadata solely to open a document.

See [Existing Documents](/reference/existing-documents).

---

# Keyboard Shortcuts

Source: reference/keyboard-shortcuts.md
URL: /reference/keyboard-shortcuts

# Keyboard Shortcuts

Use `Cmd` on macOS and `Ctrl` on Windows/Linux unless stated otherwise. Actions depend on the active document, editor focus and available capabilities.

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl+Shift+P` | Command palette |
| `Cmd/Ctrl+O` | Open file |
| `Cmd/Ctrl+P` | Quick Open |
| `Cmd/Ctrl+N` | New document |
| `Cmd/Ctrl+S` | Save |
| `Cmd/Ctrl+Shift+S` | Save as |
| `Cmd/Ctrl+W` | Close tab |
| `Cmd/Ctrl+,` | Settings |
| `Cmd/Ctrl+F` | Find in current document |
| `Cmd/Ctrl+Shift+F` | Search in folder |
| `Cmd/Ctrl+Z` | Undo |
| `Cmd/Ctrl+Shift+Z` | Redo; `Ctrl+Y` is also accepted on Windows/Linux |
| `Cmd/Ctrl+Shift+V` | Paste without formatting |
| `Cmd/Ctrl+\` | Toggle Source |
| `Cmd/Ctrl+Shift+T` | Toggle Outline |
| `Cmd/Ctrl+Shift+I` | Toggle Document history |
| `Cmd/Ctrl+Shift+L` | Toggle AI |
| `Cmd/Ctrl+Shift+O` | Open current document in a new window |
| `Cmd/Ctrl+Left` / `Cmd/Ctrl+Right` | Navigate back / forward when available |
| `Cmd/Ctrl+=` / `Cmd/Ctrl+-` | Zoom in / out |
| `Cmd/Ctrl+0` | Reset zoom |
| `Cmd/Ctrl+Backspace` | Delete current file |

## Rich Editor

| Shortcut | Action |
| --- | --- |
| `Cmd/Ctrl+B` / `Cmd/Ctrl+I` | Bold / italic |
| `Cmd/Ctrl+K` | Edit link |
| `Cmd/Ctrl+1` through `Cmd/Ctrl+6` | Heading levels 1–6 |
| `Esc` | Select current block |
| `Enter` | Return from block selection to text editing |
| `Shift+Up` / `Shift+Down` | Extend block selection |
| `Cmd/Ctrl+Shift+Up` / `Cmd/Ctrl+Shift+Down` | Move selected blocks |
| `Cmd/Ctrl+Enter` | Collapse or expand selected heading/list section |
| `Cmd/Ctrl+T` | Toggle paragraph/checklist |
| `Cmd/Ctrl+Shift+M` | Toggle highlight |
| `Cmd/Ctrl+Shift+Backtick` | Code block |

The old knowledge-interface shortcuts for favorites and Inbox organization are not active document commands. Use menus or the palette to inspect actions available in your current build.

---

# Distribution And Updates

Source: reference/release-channels.md
URL: /reference/release-channels

# Distribution And Updates

Public Ink distribution is not configured. The current application disables automatic update checks and upstream updater endpoints. There is no active Ink Stable or Alpha channel to select.

Use a [local source build](/start/install). Installing a newer local build is separate from saving or committing your documents.

The repository retains release infrastructure and historical upstream records, but upstream release assets, calendar version numbers and update manifests are not Ink downloads. Ink-owned hosting, signing, publication configuration and release validation are required before public distribution can be announced.

---

# Spreadsheet File Format

Source: reference/spreadsheet-format.md
URL: /reference/spreadsheet-format

# Spreadsheet File Format

Sheet documents are Markdown files with YAML frontmatter and a CSV-like body. The document uses `_display: sheet` when it should open in the spreadsheet editor. The `type` field remains ordinary semantic metadata.

For editing workflows, see [Use Spreadsheets](/guides/use-spreadsheets). For formula syntax and function references, see [Spreadsheet Formulas](/reference/spreadsheet-functions).

## Structure

```md
---
type: Project
_display: sheet
tags:
  - planning
_sheet:
  show_grid_lines: true
  frozen_rows: 1
  frozen_columns: 1
  columns:
    A:
      width: 180
  rows:
    "1":
      height: 32
  cells:
    E6:
      num_fmt: "0.00%"
      bold: true
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Expenses,650,700,760,=SUM(B3:D3)
Net,=B2-B3,=C2-C3,=D2-D3,=SUM(B4:D4)
Growth,,=(C4-B4)/B4,=(D4-C4)/C4,=(E4-B4)/B4
```

The frontmatter stores document metadata. The body stores rows and cells. There is no Markdown table wrapper, fenced code block, or embedded workbook blob.

## Frontmatter

Existing user metadata can remain in YAML, for example:

- `type`
- `status`
- `date`
- `tags`
- `url`
- relationship fields such as `belongs_to`, `related_to`, and custom wikilink properties

The `_display: sheet` field is the display-as marker. Omit it for ordinary text documents.

The `_sheet` key is reserved for spreadsheet presentation metadata. It follows the same system-field convention as other underscore-prefixed Ink fields: visible and editable in Source. The document interface has no knowledge-base Properties editor.

## Body

The body is CSV-like text:

- rows are separated by line breaks
- cells are separated by commas
- cells containing commas, quotes, or line breaks are quoted
- quotes inside quoted cells are escaped by doubling them
- empty trailing rows and columns may be omitted on save

Any cell whose input starts with `=` is treated as a formula. Other cells are treated as literal values.

## `_sheet` Metadata

Ink stores spreadsheet presentation state in `_sheet` as plain YAML.

| Field | Meaning |
| --- | --- |
| `show_grid_lines` | Whether grid lines are shown. |
| `frozen_rows` | Number of frozen rows from the top. |
| `frozen_columns` | Number of frozen columns from the left. |
| `columns.<column>.width` | Custom column width, keyed by column letter such as `A` or `BC`. |
| `rows."<row>".height` | Custom row height, keyed by one-based row number. |
| `cells.<cell>.num_fmt` | Number format code for a cell. |
| `cells.<cell>.bold` | Bold text style. |
| `cells.<cell>.italic` | Italic text style. |
| `cells.<cell>.underline` | Underline text style. |
| `cells.<cell>.strike` | Strikethrough text style. |
| `cells.<cell>.font_size` | Font size. |
| `cells.<cell>.font_color` | Text color. |
| `cells.<cell>.fill_color` | Cell fill color. |
| `cells.<cell>.horizontal_align` | Horizontal alignment. |
| `cells.<cell>.vertical_align` | Vertical alignment. |
| `cells.<cell>.wrap_text` | Text wrapping. |
| `cells.<cell>.border_top` | Top border style. |
| `cells.<cell>.border_right` | Right border style. |
| `cells.<cell>.border_bottom` | Bottom border style. |
| `cells.<cell>.border_left` | Left border style. |

Cell metadata is keyed by A1-style cell addresses such as `A1`, `B12`, or `AA30`.

Border values are stored as a style name with an optional color, for example:

```yaml
border_bottom: "thin #d0d7de"
```

## Number Formats

Number formats are stored in `num_fmt` using spreadsheet-style format codes. Common examples:

| Format | Example output |
| --- | --- |
| `#,##0` | `1,250` |
| `#,##0.00` | `1,250.50` |
| `0.00%` | `12.35%` |
| `$#,##0.00` | `$1,250.50` |
| `yyyy-mm-dd` | `2026-06-15` |

These formats affect presentation, not the underlying cell input in the CSV body.

## Markdown Style Import

When Ink imports a non-formula CSV cell, simple Markdown wrappers can seed initial styles:

| Cell text | Stored value | Style |
| --- | --- | --- |
| `**Revenue**` | `Revenue` | bold |
| `_Estimate_` | `Estimate` | italic |
| `***Total***` | `Total` | bold and italic |
| `~~Removed~~` | `Removed` | strike |

After save, the style belongs in `_sheet` metadata and the body keeps the unwrapped text.

## Wikilinks

Non-formula cells can store normal Ink wikilinks:

```csv
Account,Source
Newsletter,[[newsletter-revenue]]
Sponsors,[[sponsorship-pipeline]]
```

Formula cells can reference another sheet document with Ink's cross-sheet syntax:

```txt
=[[newsletter-revenue]].B5
=ROUND([[business-plan]].$E$12, 2)
=[[device]].power.watts
=[[launch-brief]].2
```

Cross-sheet cell references resolve another sheet document by wikilink target, then read a single A1-style cell. Frontmatter references resolve one document by wikilink target, then read a scalar property path after the dot. Numeric line references such as `[[launch-brief]].2` read one frontmatter-stripped raw body line and preserve commas as text. Missing, ambiguous, circular, very deep, or non-scalar references are treated as unresolved and surface as spreadsheet errors.

## Guidance For Agents And Scripts

When editing a sheet document programmatically:

- preserve the YAML frontmatter delimiter and ordinary Ink fields
- keep `_display: sheet` when the file should display as a spreadsheet
- keep spreadsheet presentation state under `_sheet`
- parse and serialize the body as CSV, not by splitting on every comma manually
- preserve formulas as formulas, including `[[sheet]].A1`, `[[note]].property.path`, and `[[note]].1` references
- avoid converting formulas to their displayed values
- quote CSV cells when they contain commas, quotes, or line breaks
- do not add workbook tabs inside one document; create another document with `_display: sheet` instead
- do not store opaque binary workbook state in the Markdown file

If a script cannot safely preserve `_sheet`, it should leave that block untouched and edit only the CSV body cells it understands.

---

# Spreadsheet Formulas

Source: reference/spreadsheet-functions.md
URL: /reference/spreadsheet-functions

# Spreadsheet Formulas

Formula cells start with `=` and are evaluated by IronCalc through Ink's sheet editor.

Ink adds cross-document sheet references on top of the normal spreadsheet formula model. Everything else should be treated as IronCalc formula behavior. IronCalc aims for Excel-compatible formulas, but the upstream project is still evolving, so verify advanced formulas against the IronCalc docs when precision matters.

The same `[[note]].field` target forms are also available to HTML block document expressions. Use [Document Expressions](/reference/document-expressions) for `{{...}}` syntax and HTML formatting helpers.

## Basic Syntax

| Syntax | Meaning |
| --- | --- |
| `=B2+B3-B4` | Arithmetic over cells. |
| `=SUM(B2:D2)` | Function call over a range. |
| `=ROUND(E6, 2)` | Function call with arguments. |
| `=IF(E6>0, "Up", "Down")` | Conditional expression. |
| `=$B$2` | Absolute column and row reference. |
| `=B$2` | Relative column, absolute row. |
| `=$B2` | Absolute column, relative row. |
| `=B2:D10` | A range in the current sheet document. |
| `="Q" & 1` | Text concatenation. |

Use parentheses when a model depends on precedence:

```txt
=(B2+B3-B4)/B5
```

## Ink Document References

Ink supports wikilink cell references for values that live in another sheet document:

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=ROUND([[business-plan]].$E$12, 2)
=[[launch-brief]].2
```

The target inside `[[...]]` resolves like a normal Ink wikilink. The cell address after the dot uses A1 notation.

Absolute markers follow spreadsheet copy behavior:

| Reference | Copy behavior |
| --- | --- |
| `[[revenue]].B5` | row and column can shift |
| `[[revenue]].$B$5` | row and column stay fixed |
| `[[revenue]].B$5` | row fixed, column can shift |
| `[[revenue]].$B5` | column fixed, row can shift |

Cross-sheet cell references currently resolve single cells. Keep range formulas inside one sheet document until cross-document ranges are explicitly supported.

Formulas can also read scalar frontmatter properties from a specific document:

```txt
=[[device.md]].power.watts
=[[project-alpha]].status
=[[book-notes/the-design-of-everyday-things.md]].rating
```

The target resolves like a wikilink, and the dot path reads nested frontmatter keys. Numbers, booleans, and strings become formula literals. Missing documents, ambiguous document targets, missing properties, arrays, maps, and other non-scalar values resolve to `#N/A`.

A first segment that looks like an A1 cell address, such as `B2`, is treated as a cross-sheet cell reference. Use property names that do not collide with A1 notation for frontmatter formulas.

Formulas can read one raw Markdown body line from any document with numeric dot notation:

```txt
=[[launch-brief]].1
=[[launch-brief]].2
```

Line references exclude YAML frontmatter, are 1-based, and preserve commas as text. `[[note]].A1` still means grid/cell access and can split comma-separated content; `[[note]].1` means the whole first body line.

## Autocomplete Functions

Ink's formula autocomplete exposes the implemented function catalog from the bundled IronCalc engine. The current catalog has 195 functions.

The dropdown shows a small ranked set of matches while you type. Keep typing to narrow the result list. Function names with digits and dots, such as `BIN2DEC` and `ERFC.PRECISE`, are supported.

### Logical

`AND`, `FALSE`, `IF`, `IFERROR`, `IFNA`, `IFS`, `NOT`, `OR`, `SWITCH`, `TRUE`, `XOR`

### Math and trigonometry

`ABS`, `ACOS`, `ACOSH`, `ASIN`, `ASINH`, `ATAN`, `ATAN2`, `ATANH`, `COS`, `COSH`, `PI`, `POWER`, `PRODUCT`, `RAND`, `RANDBETWEEN`, `ROUND`, `ROUNDDOWN`, `ROUNDUP`, `SIN`, `SINH`, `SQRT`, `SQRTPI`, `SUM`, `SUMIF`, `SUMIFS`, `TAN`, `TANH`, `SUBTOTAL`

### Lookup and reference

`CHOOSE`, `COLUMN`, `COLUMNS`, `HLOOKUP`, `INDEX`, `INDIRECT`, `LOOKUP`, `MATCH`, `OFFSET`, `ROW`, `ROWS`, `VLOOKUP`, `XLOOKUP`

### Text Functions

`CONCAT`, `CONCATENATE`, `EXACT`, `FIND`, `LEFT`, `LEN`, `LOWER`, `MID`, `REPT`, `RIGHT`, `SEARCH`, `SUBSTITUTE`, `T`, `TEXT`, `TEXTAFTER`, `TEXTBEFORE`, `TEXTJOIN`, `TRIM`, `UNICODE`, `UPPER`, `VALUE`, `VALUETOTEXT`

### Information

`ERROR.TYPE`, `FORMULATEXT`, `ISBLANK`, `ISERR`, `ISERROR`, `ISEVEN`, `ISFORMULA`, `ISLOGICAL`, `ISNA`, `ISNONTEXT`, `ISNUMBER`, `ISODD`, `ISREF`, `ISTEXT`, `NA`, `SHEET`, `TYPE`

### Statistical

`AVERAGE`, `AVERAGEA`, `AVERAGEIF`, `AVERAGEIFS`, `COUNT`, `COUNTA`, `COUNTBLANK`, `COUNTIF`, `COUNTIFS`, `GEOMEAN`, `MAX`, `MAXIFS`, `MIN`, `MINIFS`

### Date and time

`DATE`, `DAY`, `EDATE`, `EOMONTH`, `MONTH`, `NOW`, `TODAY`, `YEAR`

### Financial

`CUMIPMT`, `CUMPRINC`, `DB`, `DDB`, `DOLLARDE`, `DOLLARFR`, `EFFECT`, `FV`, `IPMT`, `IRR`, `ISPMT`, `MIRR`, `NOMINAL`, `NPER`, `NPV`, `PDURATION`, `PMT`, `PPMT`, `PV`, `RATE`, `RRI`, `SLN`, `SYD`, `TBILLEQ`, `TBILLPRICE`, `TBILLYIELD`, `XIRR`, `XNPV`

### Engineering

`BESSELI`, `BESSELJ`, `BESSELK`, `BESSELY`, `BIN2DEC`, `BIN2HEX`, `BIN2OCT`, `BITAND`, `BITLSHIFT`, `BITOR`, `BITRSHIFT`, `BITXOR`, `COMPLEX`, `CONVERT`, `DEC2BIN`, `DEC2HEX`, `DEC2OCT`, `DELTA`, `ERF`, `ERF.PRECISE`, `ERFC`, `ERFC.PRECISE`, `GESTEP`, `HEX2BIN`, `HEX2DEC`, `HEX2OCT`, `IMABS`, `IMAGINARY`, `IMARGUMENT`, `IMCONJUGATE`, `IMCOS`, `IMCOSH`, `IMCOT`, `IMCSC`, `IMCSCH`, `IMDIV`, `IMEXP`, `IMLN`, `IMLOG10`, `IMLOG2`, `IMPOWER`, `IMPRODUCT`, `IMREAL`, `IMSEC`, `IMSECH`, `IMSIN`, `IMSINH`, `IMSQRT`, `IMSUB`, `IMSUM`, `IMTAN`, `OCT2BIN`, `OCT2DEC`, `OCT2HEX`

## Examples

### Totals

```txt
=SUM(B2:D2)
=B2+B3-B4
=SUM(B2:D2)-SUM(B4:D4)
```

### Growth And Percentages

```txt
=(C5-B5)/B5
=IF(B5=0, 0, (C5-B5)/B5)
=ROUND((C5-B5)/B5, 4)
```

Format the result as a percentage with a cell `num_fmt` such as `0.00%`.

### Conditional Logic

```txt
=IF(E5>10000, "On track", "Review")
=IFS(E5>10000, "High", E5>5000, "Medium", TRUE, "Low")
=IFERROR(B5/B4, 0)
```

### Dates

```txt
=TODAY()
=DATE(2026, 6, 15)
=YEAR(TODAY())
=MONTH(TODAY())
```

### Text

```txt
=CONCAT(A2, " - ", B2)
=UPPER(A2)
=TRIM(A2)
=TEXT(B2, "$#,##0.00")
```

### Lookup

```txt
=INDEX(B2:E10, 3, 2)
=MATCH("Revenue", A2:A20, 0)
=VLOOKUP("Revenue", A2:E20, 5, FALSE)
=XLOOKUP("Revenue", A2:A20, E2:E20)
```

### Cross-Sheet Model

```txt
=[[newsletter-revenue]].E5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=IF([[business-plan]].$E$12>0, [[business-plan]].$E$12, 0)
=[[launch-brief]].2
```

## IronCalc Function Families

IronCalc documents formulas by category. Use these upstream pages for detailed syntax and examples. The upstream documentation may include newer functions that are not yet present in Ink's bundled IronCalc version.

| Family | Link |
| --- | --- |
| Lookup and reference | [IronCalc lookup and reference](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| Financial | [IronCalc financial](https://docs.ironcalc.com/functions/financial.html) |
| Engineering | [IronCalc engineering](https://docs.ironcalc.com/functions/engineering.html) |
| Database | [IronCalc database](https://docs.ironcalc.com/functions/database.html) |
| Statistical | [IronCalc statistical](https://docs.ironcalc.com/functions/statistical.html) |
| Text | [IronCalc text](https://docs.ironcalc.com/functions/text.html) |
| Math and trigonometry | [IronCalc math and trigonometry](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| Logical | [IronCalc logical](https://docs.ironcalc.com/functions/logical.html) |
| Date and time | [IronCalc date and time](https://docs.ironcalc.com/functions/date-and-time.html) |
| Information | [IronCalc information](https://docs.ironcalc.com/functions/information.html) |

IronCalc also documents [value types](https://docs.ironcalc.com/features/value-types.html), [error types](https://docs.ironcalc.com/features/error-types.html), [optional arguments](https://docs.ironcalc.com/features/optional-arguments.html), and [formatting values](https://docs.ironcalc.com/features/formatting-values.html).

For current upstream gaps, see IronCalc's [unsupported features](https://docs.ironcalc.com/features/unsupported-features.html).

---

# Platform Targets

Source: reference/supported-platforms.md
URL: /reference/supported-platforms

# Platform Targets

Ink is built with Tauri. The repository includes desktop targets for macOS, Windows and Linux, but public Ink installers and an official download service are not configured. A build target is not evidence of a published or fully validated release.

| Target | Current status |
| --- | --- |
| macOS | Main local development environment; source builds use the Ink application identity. |
| Windows | Retained desktop build target; packaging and native behavior need validation for each release. |
| Linux | Retained desktop build target; system dependencies and WebKitGTK behavior vary by distribution. |
| iOS / iPad | Retained development target, minimum iOS 15; requires Apple tooling and device/simulator validation. It is not a public mobile release. |

See [Install Ink](/start/install) for source-build instructions. Desktop Git/CLI-agent workflows should not be assumed available on mobile.

For a platform issue, include the build revision, OS version, CPU architecture, steps to reproduce and whether the folder uses Git. Remove private document contents and credentials from diagnostics.