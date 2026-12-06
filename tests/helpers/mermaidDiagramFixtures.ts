export const FIRST_DIAGRAM = [
  '```mermaid',
  'flowchart LR',
  '  A[Draft] --> B[Saved]',
  '```',
].join('\n')

export const UPDATED_FIRST_DIAGRAM = FIRST_DIAGRAM.replace('B[Saved]', 'C[Published]')

export const SECOND_DIAGRAM = [
  '```mermaid',
  'sequenceDiagram',
  '  Alice->>Bob: Hello',
  '```',
].join('\n')

export const REPORTED_THEME_DIAGRAM = [
  '```mermaid',
  "%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dbe7ff','primaryTextColor':'#0b1220','primaryBorderColor':'#1f3a8a','lineColor':'#1f3a8a','secondaryColor':'#fff4d6','tertiaryColor':'#ffe0e0','fontSize':'14px'}}}%%",
  'flowchart TD',
  '    A(["Employee clocks in"]) --> B{"Linked to a planned shift?"}',
  '',
  '    B -- "Yes" --> C["Other path<br/>for scheduled shift"]',
  '    C --> D["Contract path<br/>for scheduled shift"]',
  '',
  '    B -- "No (unscheduled)" --> E["other path<br/>for unscheduled clocking"]',
  '',
  '    classDef path fill:#fff4d6,stroke:#7a5b00,stroke-width:2px,color:#3a2c00;',
  '    class C,D,E,F path;',
  '```',
].join('\n')

export const REPORTED_DATABASE_DIAGRAM = [
  '```mermaid',
  'flowchart TB',
  '  app["app<br/>api"] --> db[("DB Type<br/>rows")]',
  '```',
].join('\n')

export const REPORTED_GANTT_DIAGRAM = [
  '```mermaid',
  'gantt',
  '    title Project Plan',
  '    dateFormat YYYY-MM-DD',
  '    section Phase 1',
  '    Requirements Analysis:a1, 2026-06-24, 7d',
  '    Design:a2, after a1, 5d',
  '    section Phase 2',
  '    Development:b1, after a2, 14d',
  '    Testing & Deployment:b2, after b1, 7d',
  '```',
].join('\n')

export const REPORTED_TIMELINE_DIAGRAM = [
  '```mermaid',
  'timeline',
  '    title Dayflow · 7月7日',
  '    08:00 : Wake up',
  '    09:30 : Focus block',
  '    12:15 : Lunch',
  '```',
].join('\n')

export const SYSTEM_OVERVIEW_DIAGRAM = [
  '```mermaid',
  'flowchart TD',
  '    subgraph TW["Tauri v2 Window"]',
  '        subgraph FE["React Frontend"]',
  '            App["App.tsx (orchestrator)"]',
  '            WS["WelcomeScreen\\n(onboarding)"]',
  '            SB["Sidebar\\n(navigation + filters + types)"]',
  '            NL["NoteList / PulseView\\n(filtered list / activity)"]',
  '            ED["Editor\\n(BlockNote + diff + raw)"]',
  '            IN["Inspector\\n(metadata + relationships)"]',
  '            AIP["AiPanel\\n(selected CLI agent + tools)"]',
  '            SP["SearchPanel\\n(keyword search)"]',
  '            ST["StatusBar\\n(vault picker + sync + version)"]',
  '            CP["CommandPalette\\n(Cmd+K launcher)"]',
  '',
  '            App --> WS & SB & NL & ED & SP & ST & CP',
  '            ED --> IN & AIP',
  '        end',
  '',
  '        subgraph RB["Rust Backend"]',
  '            LIB["lib.rs → Tauri commands"]',
  '            VAULT["vault/"]',
  '            FM["frontmatter/"]',
  '            GIT["git/\\n(commit, sync, clone)"]',
  '            SETTINGS["settings.rs"]',
  '            SEARCH["search.rs"]',
  '            CLI["ai_agents.rs\\n+ claude_cli.rs"]',
  '        end',
  '',
  '        subgraph EXT["External Services"]',
  '            CCLI["Claude / Codex / OpenCode / Pi CLI\\n(agent subprocesses)"]',
  '            MCP["MCP Server\\n(ws://9710, 9711)"]',
  '            GCLI["git CLI\\n(system executable)"]',
  '            REMOTE["Git remotes\\n(GitHub/GitLab/Gitea/etc.)"]',
  '        end',
  '',
  '        FE -->|"Tauri IPC"| RB',
  '        CLI -->|"spawn subprocess"| CCLI',
  '        LIB -->|"register / monitor"| MCP',
  '        GIT -->|"clone / fetch / push / pull"| GCLI',
  '        GCLI -->|"network auth via user config"| REMOTE',
  '    end',
  '',
  '    style FE fill:#e8f4fd,stroke:#2196f3,color:#000',
  '    style RB fill:#fff8e1,stroke:#ff9800,color:#000',
  '    style EXT fill:#f3e5f5,stroke:#9c27b0,color:#000',
  '```',
].join('\n')

export const INVALID_DIAGRAM = [
  '```mermaid',
  'not a diagram',
  '```',
].join('\n')

export const REPORTED_INVALID_DIAGRAM = [
  '```mermaid',
  'flowchart TD',
  '    A[Christmas] -->|Get money| B(Go shopping)',
  '    B --> C{Let me think}',
  '    C -->|One| D[Laptop]',
  '    C -->|Two| E[iPhone]',
  '    C -->|Three| F[fa:fa-car Car]',
  '## ABC',
  '```',
].join('\n')

export const MEASURED_MERMAID_DIAGRAM_CASES = [
  {
    expectedNodeCount: 4,
    expectedText: 'Testing & Deployment',
    name: 'Mermaid Gantt diagrams render with a nonzero timeline width',
    nodeSelector: '.pele-task',
    documentTitle: 'Mermaid Gantt',
    roleDescription: 'gantt',
  },
  {
    expectedNodeCount: 6,
    expectedText: 'Dayflow · 7月7日',
    name: 'Mermaid Timeline diagrams render as SVG timeline nodes',
    nodeSelector: '.pele-node',
    documentTitle: 'Mermaid Timeline',
    roleDescription: 'timeline',
  },
] as const

/**
 * SVG markup that the renderer adapter returns. Kept with the fixtures so unit
 * tests can import it without embedding raw SVG markup in application source.
 */
export const RENDERED_DIAGRAM_SVG = [
  '<svg class="pele" aria-label="Rendered diagram" viewBox="0 0 240 80">',
  '<g class="pele-node"><text>A to B</text></g>',
  '</svg>',
].join('')

export const SANITIZER_DIAGRAM_SVG = [
  '<svg class="pele" aria-label="Rendered diagram">',
  '<g class="pele-node">',
  '<text onclick="alert(1)">Employee clocks in</text>',
  '</g>',
  '</svg>',
].join('')

export const GANTT_DIAGRAM_SVG = [
  '<svg class="pele pele-gantt" viewBox="0 0 720 196" aria-roledescription="gantt">',
  '<text>Testing &amp; Deployment</text>',
  '</svg>',
].join('')

export const MOCK_RENDER_DIAGRAM_SVG = '<svg class="pele"><text>A</text></svg>'
