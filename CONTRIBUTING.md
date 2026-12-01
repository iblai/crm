# Contributing to ibl.ai/crm

Thanks for helping build the open-source CRM for the ibl.ai platform.

## Setup

1. Fork and clone the repository
2. `pnpm install --ignore-scripts`, then `pnpm exec husky` once: the install skips the hook setup, and the pre-push gates stay off without it
3. `pnpm dev`, sign in with your ibl.ai account

## Workflow

1. Branch from `main`: `git checkout -b feat/my-feature`
2. Make the change
3. `pnpm typecheck && pnpm lint && pnpm format:check && pnpm copy:check && pnpm test && pnpm test:coverage && pnpm build`; `pnpm test:coverage` takes the branch's base as `BASE_BRANCH=<remote>/revamp`
4. Add or update a Playwright journey in `e2e/journeys/` and its checkpoints in `e2e/coverage.json` and `e2e/COVERAGE.md` when user-facing behavior changes (`pnpm e2e:coverage` checks the registry)
5. Open a pull request against `main` with a screenshot of the affected screen

## Guidelines

- **SDK components first** — `@iblai/iblai-js` (profile, notifications, account/management, invitations) before shadcn/ui, before anything custom
- **Never override SDK styles** — SDK components ship with their own
- **Organization comes from the URL** — build every in-app link with `useSession().href(path)`
- **The CRM API is the source of truth** — types in `lib/crm/types.ts`, endpoints in `lib/crm/api.ts`; never write `status` / `closed_at` on deals, use the actions
- **Every string is in the catalog** — `useTranslations()` over `messages/en.json`, the one catalog; `pnpm copy:check` fails on copy written into a component
- **Brand** — primary `#0058cc`, gradient buttons via `ibl-button-primary`, Lucide icons, system font
- **pnpm 12** as the package manager (`corepack enable`); conventional commit messages — they drive the release: every push to main is released by [release-it](.release-it.json), the subjects since the last `v*` tag become the CHANGELOG entry, and `fix` bumps the patch number, `feat` the minor, a breaking change (`!` or `BREAKING CHANGE`) the major
