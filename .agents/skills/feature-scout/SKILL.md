---
name: feature-scout
description: "Trigger: feature scout, what to build next, feature ideas, product gaps, missing features, roadmap. Map a project's features and propose product improvements."
license: Apache-2.0
metadata:
  author: "your-github-username"
  version: "1.0"
---

## Activation Contract

Load when the user asks what to build next in an existing project, wants feature ideas, a product gap analysis, or a roadmap report. Do not load for code review, tech debt, security, performance, or test audits.

## Hard Rules

- Product lens only. Never propose refactors, tech debt, security, performance, or testing work; state this scope in the report.
- Every proposal MUST cite evidence: a repo path, or a URL to a similar project that has the feature. No evidence, no proposal.
- Rate Impact and Effort only as High/Medium/Low. Never invent numeric scores, user counts, or metrics.
- Keep at most 15 `proposed` entries in the report, carried-over ones included.
- Write only `FEATURE_SCOUT.md` at the repo root. Never modify any other file.
- Never delete or rewrite a `dismissed` entry. Never re-propose an idea equivalent to a dismissed one.
- Keep IDs stable (`FS-001`, `FS-002`, ...). New IDs continue from the highest existing ID.
- Write the report in the user's conversation language; fall back to English. Keep IDs and status tokens (`proposed`, `implemented`, `dismissed`) in English.
- Use parallel subagents and web search when the runtime offers them. Never fail because one is missing; record the degraded mode in the report.

## Decision Gates

| Situation | Action |
|-----------|--------|
| Purpose and audience clear from README, docs, or code | Proceed; record them as assumptions |
| Purpose or audience unclear | Ask the user at most 2 questions (audience; goal and out-of-scope), then proceed |
| Unclear and the user cannot be asked | Proceed; mark assumptions as low confidence |
| Web search available | Research 3-5 comparable projects |
| Web search unavailable | Code-only mode; say so in the report header |
| `FEATURE_SCOUT.md` exists | Update mode |
| `FEATURE_SCOUT.md` absent | Create it from `assets/report-template.md` |

## Execution Steps

1. If `FEATURE_SCOUT.md` exists, read it and index every entry by ID and status. Entries the user marked `dismissed` inside a proposals section move to Dismissed, keeping their reason.
2. Build context from README, docs, manifests, entry points, routes, CLI commands, and UI screens. Infer purpose, audience, and stage. Apply the intake gate.
3. Inventory user-facing features, each with its main path. List half-built flows separately: TODOs, stubs, disabled flags, partial CRUD.
4. Research comparable projects; note features they share that this project lacks, with URLs.
5. Move each `proposed` entry now present in the code to Implemented, with its evidence path.
6. Generate new proposals from half-built flows, domain expectations, and competitor gaps. Dedupe against every existing entry. Respect the 15-entry cap, keeping the highest-impact ones.
7. Classify open proposals: Quick win = Low effort and Medium/High impact; Big bet = High impact and Medium/High effort; Nice to have = everything else.
8. Write the report following `assets/report-template.md`.

## Output Contract

- `FEATURE_SCOUT.md` at the repo root, following the template.
- Chat reply of at most 10 lines: mode (create/update, web/code-only), counts (new, implemented, dismissed kept), top 3 quick wins by ID and title, and the report path.

## References

- `assets/report-template.md` — report structure and entry format.
