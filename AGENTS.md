# zentra-frontend

Event management frontend (Next.js 16, React 19, TypeScript, Tailwind CSS v4).

## Tech stack

- Framework: Next.js 16 (App Router, turbopack)
- React: 19, TypeScript strict
- Styling: Tailwind CSS v4 (`@tailwindcss/postcss`), `class-variance-authority`, `clsx`, `tailwind-merge`
- UI primitives: shadcn/ui components under `@/components/ui/*`
- Icons: lucide-react
- Toasts: sonner
- Forms: formik + yup
- Date: react-datepicker, moment
- PDF: jspdf, jspdf-autotable
- HTTP client: `@/lib/api/api-client.ts` + route handlers in `@/app/api/*`

## Conventions

- Import alias: `@/` → `src/`
- Client components: `"use client"` at the top of the file
- Component style: PascalCase, exported named components, props interfaces named `<ComponentName>Props`
- Styling: use `cn()` from `@/lib/utils` (`src/lib/utils/cn.ts`) for conditional classes
- Forms: formik + yup validation schemas in `@/lib/validations/*`
- Auth: `useAuth` from `@/context/auth`; permissions via `hasPermission` from `@/lib/utils/permissions`
- Data fetching: custom hooks in `@/hooks/*` (e.g. `useExpenses`, `useFundAllocations`)
- API calls: functions in `@/lib/api/*` returning `Response`-like objects; check `.ok`
- Tests: Vitest + @testing-library; colocated in `__tests__/` dirs; e2e via Playwright under `tests/`
- Lint: ESLint flat config (`eslint.config.mts`); format: Prettier (`.prettierrc`)

## Commands

- `npm run dev` — start dev server (turbopack)
- `npm run build` — production build (turbopack)
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `npm run test` — Vitest unit tests
- `npm run test:e2e` — Playwright e2e
- `npm run test:all` — unit + e2e

## Project layout

- `src/app/` — Next.js App Router pages, layouts, route handlers
- `src/components/` — React components (`ui/` = shadcn base, `__tests__/` = colocated tests)
- `src/hooks/` — data-fetching hooks
- `src/context/` — React context providers
- `src/lib/api/` — API client functions
- `src/lib/utils/` — utilities (`cn`, `formatCurrency`, `permissions`, `id`, `date`, etc.)
- `src/lib/validations/` — yup schemas
- `src/types/` — TypeScript type definitions
- `src/test/` — Vitest setup, mocks, render utils
- `tests/` — Playwright e2e tests
- `scripts/` — maintenance scripts
- `docs/` — user manual and guides
