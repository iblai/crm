# Contract: the journey registry

The registry is how "every route and journey is specified and tested" is enforced (spec FR-122).
It lives beside the journeys and is checked on every push and pull request.

## Files

- `e2e/coverage.json`: the machine-readable registry.
- `e2e/COVERAGE.md`: the human checklist, generated from or kept equal to the JSON.
- `e2e/journeys/NN-kebab.spec.ts`: one numbered journey per file. Its describe reads
  `Journey N: Title Case — Admin|Member|Viewer|Visitor`.

## `coverage.json`

```json
{
  "version": 2,
  "lastUpdated": "YYYY-MM-DD",
  "journeys": [
    {
      "id": "people",
      "name": "People",
      "spec": "04-people.spec.ts",
      "routes": ["/platform/[tenantKey]/people", "/platform/[tenantKey]/people/[id]"],
      "sourceFiles": ["app/platform/[tenantKey]/people/page.tsx"],
      "checkpoints": [
        {
          "id": "ppl-01",
          "description": "admin creates a person and lands on the record",
          "status": "covered"
        }
      ]
    }
  ]
}
```

- `id` is a checkpoint id: a lowercase prefix, a dash and two digits. It heads exactly one test
  title (`"ppl-01: admin creates …"`), actor first.
- `status` is `covered`, `pending` (a known defect: `test.fixme` with a `// fixme:` reason) or
  `deprecated` (a retired surface: the test stays, the checkpoint is never deleted).
- `routes` lists the route patterns the journey visits, in the spec's route-inventory notation.

## Checks (all fail the run)

1. Every registered `spec` exists, and every journey file is registered.
2. Every registered id heads a test in its spec, and every id heading a test is registered.
3. Every route in the spec's route inventory appears in some journey's `routes`. This includes the
   sign-in landings, `/join`, the error and not-found notices, the manifest and the response
   headers.
4. Every page file appears in some journey's `sourceFiles`.
5. Against the pull request's base (`BASE_BRANCH`: the PR's base in CI, `<remote>/revamp` in
   pre-push), the checkpoint total and the journey count never drop (`--no-regress`). The default
   branch holds the first CRM until `revamp` replaces it.
6. Density: at least six checkpoints per 1,000 lines of app code (rei's floor for every app,
   2026-10-28). The first CRM measures 10.0.
7. Reach: the code reachable by imports from the visited pages, their layouts and the proxy covers
   at least 95 % of the app's lines, excluding generated `components/ui/`. The first CRM measures
   99.9 %.

The check runs inside `pnpm test`, in CI on every push and pull request, and in pre-push
(research R13).

The spec's 229 checkpoint ids (US1–US18, QA pass 1's among them) are the registry's content. A new checkpoint
takes the next free number in its journey.
