# Design System

Small on purpose. Tokens live in `src/app/globals.css` (`@theme`), primitives in `src/components/ui`.

## Tokens

| Token | Hex | Use |
| --- | --- | --- |
| `bg` | #f8f8f6 | App background |
| `surface` | #ffffff | Cards, inputs, dialogs |
| `subtle` | #f2f2ee | Hover, inactive segments, skeletons |
| `line` | #e2e2dc | All borders and dividers |
| `ink` / `ink-muted` / `ink-faint` | #141615 / #5c615e / #8a8f8c | Text: primary / secondary / placeholder |
| `accent` / `accent-hover` / `accent-soft` | #2e2c29 / #1f1d1b / #efede8 | Primary action, active nav |
| `success`, `warning`, `danger` (+ `-soft`) | | Status by meaning |

Old Material-3 names (`primary`, `on-surface`, `outline-variant`, …) are aliases under "LEGACY" and must not be used in new code.

## Rules

- **Radius:** `rounded-lg` for anything boxed, `rounded-full` for pills/avatars. Never `rounded-xl` / `rounded-2xl`.
- **Text:** `text-xs` captions, `text-sm` body, `text-base` titles and POS, `text-2xl` page title, `text-3xl` POS total. No arbitrary sizes (`text-[11px]`).
- **Copy:** no uppercase eyebrow labels, decorative badges, marketing copy, or helper text that restates the heading.
- **Surfaces are flat:** 1px `border-line`, no shadow. Shadow only on overlays (dialog, sheet, popover).
- **Accent:** one color, only for the primary action and the active nav item.
- **Status:** colored by meaning (success / warning / danger / neutral), never per entity.
- **Control height:** `h-10` back-office; `h-11` or `h-12` on POS (touch).
- **Money:** always `tabular-nums` — use `<Money value={n} />`.
- **Layout:** page padding `p-4 md:p-6`.
- **Primitives:** use `ui/`; never a raw `<button>` with a long class string.
- **Code:** files under ~250 lines, split by responsibility. No defensive `Array.isArray` on typed props. Comments explain why, not what.
- **Icons:** `lucide-react` for every new icon. Existing Material Symbols stay until the final cleanup.

## Primitives

| File | Export | Notes |
| --- | --- | --- |
| `button.tsx` | `Button` | `variant` primary / secondary / ghost / danger; `size` sm 32 / md 40 / lg 48; `icon`, `isLoading` |
| `badge.tsx` | `Badge`, `ProductionStatusBadge`, `PaymentStatusBadge`, `LoyaltyBadge` | `tone` neutral / success / warning / danger |
| `input.tsx`, `select.tsx` | `Input`, `Select` | h-10, 16px text below md (no iOS zoom), `label`, `error` |
| `card.tsx` | `Card` + `CardHeader/Title/Description/Content/Footer` | Flat bordered box |
| `empty-state.tsx` | `EmptyState`, `Skeleton` | One muted sentence + optional action |
| `dialog.tsx` | `Dialog` | Native `<dialog>`; bottom sheet below md; Esc/backdrop close; locks scroll |
| `segmented.tsx` | `Segmented<T>` | `variant` pill / tabs |
| `stepper.tsx` | `Stepper` | − qty + with 44px buttons |
| `money.tsx` | `Money` | `formatRupiah` + `tabular-nums` |
| `table.tsx`, `section-heading.tsx` | | Unchanged for now |

## Toasts (`src/lib/notify.ts`)

- Only `src/lib/notify.ts` may import `sonner`. All app code uses `notify.*` or `handleActionResult()`.
- Field validation errors are always inline on the field, never toasts.
- Toasts are for completed actions and failures not tied to a single field.
- At most 2 toasts visible at once (`visibleToasts={2}`); same message deduplicated via `id`.
- Copy: one short plain-Indonesian sentence, no technical terms, no raw error strings.
- Position: `top-center` on `/pos` and mobile (`<768px`) so it never covers the Pay button or mobile cart bar; `bottom-right` on desktop elsewhere.


## Mobile

- **Breakpoints:** `< 768px` (`md`) uses the bottom tab bar (`MobileTabBar`) with a raised centered `Kasir` FAB; `md+` keeps the sidebar (`w-16` icon rail on tablet, `w-56` on desktop). Always use `h-dvh`, never `100vh`.
- **Tab Bar Anatomy (`MobileTabBar`):** fixed bottom, `h-16` + `env(safe-area-inset-bottom)`, `bg-surface/95` with backdrop blur and `border-t border-line`. Items use 24px `lucide-react` icons (`strokeWidth` 1.75 inactive / 2 active), `text-xs` label, `min-h-12 min-w-12` tap targets, and a 2px top accent indicator when active. Hidden on `/pos`, `/login`, `/profile/pin-baru`, lock screen, and when `useKeyboardOpen()` is true.
- **Raised Kasir FAB:** `h-14 min-w-28 px-5 rounded-full bg-accent text-white shadow-lg ring-4 ring-bg`, raised `-mt-4` above the bar, `active:scale-[0.97]`, rendered only when `menu.pos` is allowed.
- **Safe Areas & `--bottom-nav-h`:** `MobileTabBar` sets `--bottom-nav-h: 4rem` while visible (`0px` otherwise). Main scroll containers add `pb-[calc(var(--bottom-nav-h,0px)+env(safe-area-inset-bottom)+1rem)]` so bottom content and sticky save bars never sit behind the tab bar.
- **Top Bar & `AccountMenu`:** `h-14` mobile / `h-16` desktop. Mobile left shows logo mark + truncated store name (no hamburger). Right shows `NotificationBell` + 36px initials `AccountMenu` (bottom sheet on mobile, dropdown on `md+`) with `Profil Saya`, `Kunci Layar`, and `Keluar`. Email addresses are never shown in the top bar.

## Light & Dark Theme Tokens

- **Rule:** Never hard-code colors (`bg-white`, `text-black`, raw hexes) in UI components. Always use semantic tokens (`bg-surface`, `bg-subtle`, `text-ink`, `text-ink-muted`, `border-line`, `bg-accent`, `text-on-accent`, `var(--color-*)`).
- **Token table (Light / Dark):**
  - `bg`: `#f8f8f6` / `#121211`
  - `surface`: `#ffffff` / `#1b1b19`
  - `subtle`: `#f2f2ee` / `#242421`
  - `line`: `#e2e2dc` / `#34342f`
  - `ink`: `#141615` / `#f1f0ec`
  - `ink-muted`: `#5c615e` / `#a8aaa5`
  - `accent`: `#2e2c29` / `#ece9e2`
  - `on-accent`: `#ffffff` / `#141615`
- **Always-light exceptions:** Thermal receipt preview/print (`Receipt`), public receipt page (`/r/[token]`), report export/print HTML, and `@media print` force light variables (`.always-light`).
