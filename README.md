# GardenOS (Svelte)

GardenOS is an offline-first, Nostr-native farm and garden management system,
ported from a [Nuxt 4 / Vue 3 + Nuxt UI](../garden-os-nuxt) application to
**SvelteKit 2 + Svelte 5 (runes) + shadcn-svelte**.

This is a faithful UI conversion: the same design system (glassmorphic, dark-first,
lime accent), the same navigation model (Garden / Farm modes), the same
domain model, and the same offline-first Nostr sync layer — rebuilt on the
SvelteKit stack.

## Technology

- **SvelteKit 2** + **Svelte 5** (runes mode throughout)
- **Tailwind CSS v4** (via `@tailwindcss/vite`)
- **shadcn-svelte** primitives + a custom GardenOS design system
- **mode-watcher** for dark/light theming
- **@lucide/svelte** for icons
- **nostr-tools** for the identity + relay sync layer
- TypeScript end to end

## Architecture

| Nuxt source | Svelte port |
| --- | --- |
| `composables/useGardenStore.ts` | `src/lib/stores/garden.svelte.ts` (runes class) |
| `composables/useSettings.ts` | `src/lib/stores/settings.svelte.ts` |
| `composables/useNostr.ts` | `src/lib/stores/nostr.svelte.ts` |
| `composables/useNav.ts` | `src/lib/stores/nav.svelte.ts` |
| `useToast` / `useState` | `src/lib/stores/ui.svelte.ts` |
| `composables/useFormat.ts` / `useI18n` | `src/lib/utils/format.ts` + `src/lib/utils/i18n.svelte.ts` |
| `composables/useListControls.ts` | `src/lib/utils/list.svelte.ts` |
| `plugins/*.client.ts` | `src/lib/client.ts` (init on mount) |
| `types/*`, `utils/*`, `i18n/*` | ported as-is under `src/lib/` |
| Vue components (`*.vue`) | Svelte components under `src/lib/components/` + `src/routes/` |

State is reactive via Svelte 5 runes (`$state`, `$derived`). Stores are
singletons exported from `.svelte.ts` modules, so every component reads the
same live state.

## Getting started

```sh
pnpm install
pnpm dev        # http://localhost:5173
```

```sh
pnpm build      # production build
pnpm preview    # preview the build
pnpm check      # svelte-check (type-check)
```

## Design system

The full token set lives in `src/routes/layout.css` as CSS variables
(`--accent`, `--surface`, `--bg`, …) with light/dark parity, exactly as in the
Nuxt app. Tailwind v4 maps these to utility classes (`.glass`, `.btn-accent`,
`.text-accent`, …). `mode-watcher` toggles `.dark` on `<html>`; accent / font /
radius / density are applied imperatively from the settings store.

## Routes

All modules from the source app are present: dashboard, land, crops, plantings,
harvest, tasks (kanban), inventory, assets, livestock, irrigation, pests,
finance, reports, marketplace, knowledge, settings, plus auth (`/login`,
`/register`) and the public profile (`/u/[npub]`).
