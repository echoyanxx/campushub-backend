# CampusHub Lab 12 prompt trajectory log

This log uses commits on `main`, written lab evidence, and GitHub Actions records. The quoted prompts come from the lab records. The timeline describes the rule or task evidenced by each change. The repository contains no complete session transcripts or observed token counts. No `CLAUDE.md` was found in the reachable commit history.

## Context file evolution

| Lab and commit             | Steering decision                                                                                                                                                      | Observable result                                                                                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · `fbbdb9a`              | Put stack, TypeScript, and layer boundaries in `AGENTS.md` and parallel Copilot instructions.                                                                          | Backend routes, controllers, services, and models were organized into dedicated directories. Maintaining two instruction texts duplicated policy.                                                             |
| 2–3 · `834d351`, `bc50149` | Use the authored OpenAPI specification to guide route generation and backend scaffolding under the original rules.                                                     | Generated endpoint wiring adopted the repository's route and controller boundaries. The context files did not change.                                                                                         |
| 4 · `8351bde`              | Verify the reservation engine against a real replica set and record recovery from agent errors.                                                                        | The transaction and overlap rules stayed in the service. The lab log preserves two concrete correction cycles.                                                                                                |
| 5 · `9c56d3f`              | Add the explicit React/Vite exception limited to `client/`.                                                                                                            | Browser code, dependencies, and build configuration gained a defined home. API calls went into the client adapter.                                                                                            |
| 6 · `cb4dce3`              | Make `AGENTS.md` the common policy. Add a short `.cursorrules` entry point and a `.cursorignore` file. Point Copilot at the same policy.                               | The refactor centralized Express errors, extracted reservation state, and put shared wire DTOs in a declaration-only file. Source-first retrieval and explicit exclusions reduced context selection overhead. |
| 7 · `aa80919`              | Specify service and HTTP test locations, replica set isolation, and statement and branch coverage thresholds.                                                          | Jest separated service and HTTP checks and used a unique temporary database for each suite. The coverage configuration enforced the thresholds.                                                               |
| 8 · `e0166b2`, `3a65626`   | Permit a patch proposal only after a failed Jest step. Constrain edits to tracked production backend TypeScript and require validation before opening a PR for review. | The deliberate reservation regression produced a failed CI run and a separate patch PR. The PR remained open and unmerged at audit time.                                                                      |
| 9 · `d9ee99a`              | Express browsing, booking, and conflict behavior as scenarios with browser assertions.                                                                                 | Three scenarios became nine Playwright executions across three engines. `.cursorrules` continued delegating to `AGENTS.md`.                                                                                   |
| 10 · `d00aa1f`             | Carry verified identity in typed middleware locals and match it in the same cancellation update.                                                                       | The service uses an owner-scoped update, with tests for cross-user access and malformed tokens.                                                                                                               |
| 11                         | No Lab 11 commit was found on the audited `main` branch.                                                                                                               | The repository history provides no Lab 11 prompt or deployment provenance.                                                                                                                                    |
| 12 · working tree          | Make the root test command cover Jest, client units, and Playwright. Keep the automated repair trigger restricted to Jest failures.                                    | Root `npm test` passed 177 cases. The audit records separate evidence for local behavior, current dependency status, and missing production details.                                                          |

[Main history](https://github.com/echoyanxx/campushub-backend/commits/main/), [current shared rules](../AGENTS.md), [Cursor entry point](../.cursorrules), [excluded paths](../.cursorignore), [Copilot entry point](../.github/copilot-instructions.md), [failed CI run](https://github.com/echoyanxx/campushub-backend/actions/runs/44028497029), [patch PR](https://github.com/echoyanxx/campushub-backend/pull/2)

## Recorded prompts and outcomes

### Lab 4 · Correct assumptions about tools

The agent inferred the archive's executable path and attempted to start MongoDB from a nonexistent directory. It recovered by listing the extracted files. A separate runtime warning identified deprecated Mongoose update options. The agent replaced them with `returnDocument: 'after'` and reran the 56 integration tests. The review prompt preserved in the lab log followed those corrections.

> Verify executable paths from file listings rather than inferred archive names. Confirm both Mongoose update calls use `returnDocument: 'after'`, preserve the transaction and validation options, and distinguish recorded test results from checks rerun now.

File discovery resolved the wrong-path assumption, runtime output surfaced the outdated option, and the integration rerun checked that concurrent creation and cancellation still behaved as specified. The lab log attributes the initial recovery to the agent and records no separate user remediation prompt. [Lab 4 steering log](https://github.com/echoyanxx/campushub-backend/blob/8351bde/docs/lab4-steering-log.md)

### Lab 6 · Constrain context to the relevant source

> Using only files under `src/`, trace reservation creation and explain where double booking is prevented and how its HTTP response is selected.

The lab report recorded 23 TypeScript files discovered under `src/` and a trace from the router to the controller, transaction, and HTTP 409 mapping. Explicit scope and `rg --ignore-file .cursorignore` made the search boundary reproducible. The ignore fixture excluded all 32 generated or local paths and retained all 13 authored paths. [Lab 6 context audit](lab6-context-optimization.md)

### Lab 8 · Require evidence before offering a patch

The workflow preserved the failed Jest output, gave the patch runner the failing source context, and gated publication on lint, typecheck, build, and Jest with coverage. The recorded failure and one-file PR show where the model handed control back to a human reviewer. [Workflow](../.github/workflows/ci.yml), [runner](../scripts/auto-heal.ts), [failed run](https://github.com/echoyanxx/campushub-backend/actions/runs/44028497029), [patch PR](https://github.com/echoyanxx/campushub-backend/pull/2)

## Steering efficiency

| Measurement                                                       | Before | After | Interpretation                                                                                       |
| ----------------------------------------------------------------- | -----: | ----: | ---------------------------------------------------------------------------------------------------- |
| Combined instruction bytes in committed Lab 5 and Lab 6 snapshots | 10,658 | 4,724 | 55.7% reduction across `AGENTS.md`, Copilot instructions, and `.cursorrules`.                        |
| Lab 6 Part 1 instruction bytes from the contemporaneous report    | 10,658 | 4,434 | 58.4% reduction for the Part 1 snapshot. The committed Lab 6 state contains later refactoring rules. |
| Combined instruction bytes at Lab 10                              | 10,658 | 6,550 | 38.5% smaller than the Lab 5 baseline after adding test, repair, and security policy.                |

Commit sizes can be reproduced with `git cat-file -s <revision>:<file>` for each present instruction file. The counts measure versioned text. They exclude ignore patterns and provide no measurement of model tokens, elapsed effort, or unrecorded prompt turns. [Lab 6 measurements](lab6-context-optimization.md)

The record supports three improvements. One shared policy gave both agent entry points a single place to pick up new rules. Narrow prompts made search scope and success criteria easy to verify. Automated tests and a reviewable patch added evidence at the point where agent output could affect the codebase. The Lab 4 incidents also show where context needs help from tools. File listings establish actual paths, runtime output reveals warnings, and database-backed tests verify behavior after a change.
