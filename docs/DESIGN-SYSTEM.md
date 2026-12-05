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
| `accent` / `accent-hover` / `accent-soft` | #1f3a32 / #162b25 / #eaf0ed | Primary action, active nav |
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
