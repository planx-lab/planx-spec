# Unified Platform UI — Design Spec

**Status:** Draft for implementation
**Date:** 2026-07-06
**ADR:** N/A (UX design, not protocol)
**Scope:** Merge planx-admin into planx-designer as a single SPA. Introduce shadcn/ui. Unify visual design system.

---

## 1. Overview

Merge the admin monitoring panel (4 pages: Dashboard, Executions, Pipelines, Plugins) into the designer SPA as additional tab views. One app, one URL, one deployment. Introduce shadcn/ui for shared primitives (Table, Card, Badge, Tabs, Button). Unify on a single dark-mode design system with Fira Code/Sans typography.

**Before:** two independent React apps (admin: pure CSS, designer: Tailwind v4) with divergent visual styles.
**After:** one SPA with a top-level navigation bar switching between monitoring views and the pipeline designer, sharing a Tailwind token system + shadcn/ui + Lucide icons.

---

## 2. Design System (from UI/UX Pro Max)

| Dimension | Value |
|-----------|-------|
| **Style** | Dark Mode (OLED) — data-dense, professional, developer tool |
| **Background** | `#0F172A` (slate-950) |
| **Surface** | `#1E293B` (slate-800) |
| **Muted** | `#272F42` |
| **Border** | `#475569` (slate-600) |
| **Foreground** | `#F8FAFC` (slate-50) |
| **Accent** | `#22C55E` (green-500) — "run/success" |
| **Destructive** | `#EF4444` (red-500) |
| **Heading font** | Fira Code (mono, technical) |
| **Body font** | Fira Sans (humanist sans) |
| **Icons** | Lucide (already shared) |
| **Spacing** | 4/8dp system |
| **Border radius** | 6px (rounded-md) for inputs, 8px (rounded-lg) for cards |
| **State colors** | green=success/running, amber=pending, red=failed |

### Tailwind CSS variables (designer already has a dark theme; align values)
```css
:root {
  --background: #0F172A;
  --surface: #1E293B;
  --surface-hover: #334155;
  --muted: #272F42;
  --border: #475569;
  --foreground: #F8FAFC;
  --foreground-muted: #94A3B8;
  --accent: #22C55E;
  --accent-foreground: #0F172A;
  --destructive: #EF4444;
  --warning: #F59E0B;
}
```

---

## 3. Unified App Shell

```
┌──────────────────────────────────────────────────────┐
│  Planx [logo]    Dashboard │ Designer │ Executions │  …  [tenantId] │
├──────────────────────────────────────────────────────┤
│                                                       │
│  [active view content — full height]                  │
│                                                       │
└──────────────────────────────────────────────────────┘
```

### Top-level navigation (replaces both apps' headers)
- **Planx** logo (mono font, green accent on "x")
- Tabs: **Dashboard** | **Designer** | **Executions** | **Pipelines** | **Plugins**
- Right: tenant ID input (shared state)
- Designer tab: the full canvas + palette + config panel (existing layout)
- Other tabs: admin pages (migrated to Tailwind + shadcn/ui)

### Router approach
Simple Zustand-based view switch (no react-router needed — consistent with existing pattern):
```typescript
// useUIStore gains:
activeView: 'dashboard' | 'designer' | 'executions' | 'pipelines' | 'plugins';
setActiveView: (v) => void;
```

---

## 4. shadcn/ui Integration

### Why shadcn/ui
- admin pages need Tables, Cards, Badges, Tabs — shadcn/ui provides polished, accessible, themeable versions
- designer's custom components (canvas, palette, SchemaForm) stay custom (React Flow + hand-built)
- shadcn/ui is copy-in (not a dependency) — fits the "own your code" philosophy

### Components to install
- `Button` — replaces ad-hoc buttons in admin
- `Card` — dashboard summary cards
- `Badge` — status indicators (running/succeeded/failed)
- `Table` — executions/pipelines/plugins lists
- `Tabs` — top-level navigation (or keep custom tab bar)
- `Input` — text inputs (aligned with SchemaForm styling)

### Theme alignment
shadcn/ui uses CSS variables. Map them to the design system above:
```css
--primary: var(--accent);
--primary-foreground: var(--accent-foreground);
--secondary: var(--surface);
--destructive: var(--destructive);
--card: var(--surface);
--border: var(--border);
/* etc. */
```

---

## 5. Admin Page Migration (4 pages)

### From → To
| Admin page | Current | After migration |
|------------|---------|-----------------|
| Dashboard | Pure CSS + custom cards | shadcn/ui Card + Badge, Tailwind classes |
| Executions | Custom table | shadcn/ui Table, Badge for status |
| Pipelines | Custom list | shadcn/ui Table or Card list |
| Plugins | Custom grid | shadcn/ui Card grid, Badge for type |

### Migration rules
1. Copy admin's `src/components/{dashboard,executions,pipelines,plugins}/` into designer's `src/components/admin/`.
2. Replace all pure-CSS classes with Tailwind equivalents using the unified token system.
3. Replace custom cards/tables/badges with shadcn/ui equivalents.
4. Copy admin's `src/api/{client,engine}.ts` into designer's `src/api/` (merge with existing `controlPlane.ts` — admin's `engine.ts` calls the same engine API).
5. Copy admin's `src/stores/useUIStore.ts` fields (activeTab, tenantId) into designer's `useUIStore` (extend, don't replace — designer's UIStore already exists).
6. Admin's React Query (`@tanstack/react-query`) is added to designer's deps for data fetching in admin pages.

---

## 6. File Structure (designer after merge)

```
planx-designer/src/
├── App.tsx                    (unified shell: nav bar + view switch)
├── api/
│   ├── client.ts              (shared HTTP client)
│   ├── controlPlane.ts        (designer API: plugins, pipelines, discover-schema)
│   └── engine.ts              (admin API: executions, metrics, pipeline list)
├── components/
│   ├── admin/                 (migrated from planx-admin)
│   │   ├── Dashboard.tsx
│   │   ├── ExecutionsPage.tsx
│   │   ├── PipelinesPage.tsx
│   │   └── PluginsPage.tsx
│   ├── canvas/                (designer — unchanged)
│   ├── editor/                (designer — unchanged)
│   ├── palette/               (designer — unchanged)
│   ├── preview/               (designer — unchanged)
│   ├── toolbar/               (designer — unified toolbar)
│   └── ui/                    (shadcn/ui primitives)
│       ├── button.tsx
│       ├── card.tsx
│       ├── badge.tsx
│       ├── table.tsx
│       ├── tabs.tsx
│       └── input.tsx
├── stores/
│   ├── useUIStore.ts          (extended: activeView + palette/config state)
│   ├── usePaletteStore.ts     (designer)
│   └── usePipelineStore.ts    (designer)
├── lib/                       (designer — unchanged)
└── types/                     (designer — unchanged)
```

---

## 7. Implementation Plan (7 tasks)

### Task 1: Design system — fonts + CSS variables + Tailwind alignment
- Add Fira Code + Fira Sans via Google Fonts import in `index.css`.
- Update `:root` CSS variables to match the design system (§2).
- Verify designer still looks correct (existing components use the same variable names).

### Task 2: shadcn/ui setup + base components
- `npx shadcn@latest init` (configure for Tailwind v4 + dark theme).
- Install: Button, Card, Badge, Table, Tabs, Input.
- Map shadcn CSS variables to the design system tokens.

### Task 3: Unified App shell — top-level nav + view switch
- Extend `useUIStore` with `activeView` + `setActiveView`.
- Rewrite `App.tsx`: nav bar (Dashboard/Designer/Executions/Pipelines/Plugins) + view content switch.
- Designer view = existing canvas+palette+config (wrapped in a container).
- Other views = placeholder (filled in Task 4).

### Task 4: Migrate admin API + stores
- Copy `planx-admin/src/api/engine.ts` → `planx-designer/src/api/engine.ts`.
- Merge admin's `useUIStore` fields into designer's `useUIStore`.
- Add `@tanstack/react-query` to designer's deps.
- Verify API calls work (same engine :8080).

### Task 5: Migrate Dashboard page
- Copy + rewrite `Dashboard.tsx` using shadcn/ui Card + Badge.
- Summary cards: execution count, success rate, active pipelines, plugin count.
- Recent executions: shadcn/ui Table with status badges.

### Task 6: Migrate Executions + Pipelines + Plugins pages
- Executions: shadcn/ui Table with pagination, status badge, error column.
- Pipelines: shadcn/ui Table or card list.
- Plugins: shadcn/ui Card grid showing plugin + components + schema indicator.

### Task 7: Polish + verify
- Run tsc, vitest, playwright.
- Visual QA: navigate all 5 views, verify dark theme consistency, font rendering, spacing.
- Commit + push.
- planx-admin repo: archive or note "merged into planx-designer".

---

## 8. Out of Scope

- **react-router** — not needed; Zustand view switch is simpler and consistent.
- **SSR/SSG** — Vite SPA is fine for a developer tool.
- **i18n** — English only for Alpha.
- **Auth/RBAC** — explicitly prohibited by CLAUDE.md.
- **planx-admin as separate repo** — after merge, archive it (add README note "merged into planx-designer").
