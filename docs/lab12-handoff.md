# CampusHub executive handoff

**Prepared December 11, 2026** · Audited baseline `d00aa1f` with Lab 12 test orchestration

CampusHub lets students find campus rooms, equipment, and labs, request a reservation, and manage their own bookings. The local system passed **177 tests** across backend, client, and browser suites. Backend coverage measured **89.23% statements** and **93.93% branches**. Both production images passed local Docker Compose smoke tests. The public Vercel frontend and Render API passed hosted browser and API tests against Atlas. [System audit](lab12-system-audit.md), [screencast](https://drive.google.com/file/d/1SLi4s6zY2S-ElDtiaD5VVwegPBofbfos/view?usp=sharing)

## System ownership

| Area               | Entry point                                                                                | Operating detail                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Student experience | [React client](../client/README.md)                                                        | Browse or filter resources, then enter an issued access token to request and manage bookings.                                      |
| API                | [OpenAPI contract](openapi.yaml), [Express app](../src/app.ts)                             | Routes dispatch typed controllers. Services own booking rules and database calls. Client and server share wire declarations.       |
| Reservation data   | [Reservation service](../src/services/reservation.service.ts)                              | A MongoDB replica set or sharded cluster is required for creation. Competing bookings on a resource serialize in a transaction.    |
| Authentication     | [Auth middleware](../src/middleware/auth.ts), [token setup](../README.md#run-locally)      | A trusted issuer supplies short-lived tokens for existing users. Reservation history and cancellation are owner scoped.            |
| Delivery           | [GitHub Actions](../.github/workflows/ci.yml), [repair workflow guide](auto-healing-ci.md) | CI checks backend quality and dependencies. The repair job only proposes a verified PR for a human to review after a Jest failure. |

## Reproduce local evidence

Use Node 24. The first run may download the MongoDB test binary and Playwright browsers. Keep ports 3001 and 5173 free.

```sh
npm ci
npm ci --prefix client
npm --prefix client exec -- playwright install chromium firefox webkit
npm test
```

For a production build rehearsal, start the local Compose stack and seed a demo room and test users. The Playwright suite starts and seeds its own isolated replica set automatically. [Docker and demo setup](deployment.md#rehearse-locally-with-docker-compose), [backend development setup](../README.md#run-locally), [client development setup](../client/README.md#run-locally)

## Production acceptance

| Area            | Evidence                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosted frontend | The public browser test verified the catalog, booking, active history, overlap rejection, and cancellation through the Vercel rewrite. [Frontend](https://campushub-alpha-rosy.vercel.app) |
| Environment     | Render holds `MONGODB_URI` and `JWT_SECRET` as runtime configuration. Atlas allows the two Render outbound ranges. Vercel has zero environment variables configured.                       |
| Screencast      | Walkthrough of the live booking workflow, agent steering, and test evidence. [Watch the screencast](https://drive.google.com/file/d/1SLi4s6zY2S-ElDtiaD5VVwegPBofbfos/view?usp=sharing)    |

For incident triage, first check `/api/v1/health`, then `/api/v1/resources`. If browsing works and reservation calls return `503 AUTH_UNAVAILABLE`, check the backend signing configuration. If create calls fail while reads work, verify the database is a replica set or sharded cluster and inspect provider logs for connection or transaction failures. [Cloud deployment runbook](deployment.md), [API error contract](openapi.yaml), [backend startup](../src/server.ts)

## Five-minute screencast outline

Use the production frontend with **Lab 12 Demo Room**, an unused time window, and two test sessions signed in before recording. [Pre-recording checklist](lab12-screencast-script.md#pre-recording-checklist), [timed English speaking script](lab12-screencast-script.md)

| Time      | On screen                                             | Talk track                                                                                                                                                                                 |
| --------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0:00–0:25 | Production URL and resource directory                 | Introduce CampusHub and the demo room. Both demo sessions use the public app.                                                                                                              |
| 0:25–1:00 | Demo A requests a slot, then opens My Bookings        | Show the selected time, success banner, and active booking with Pending status.                                                                                                            |
| 1:00–2:00 | Demo B requests the same slot, then Demo A cancels    | Show the conflict alert, Demo B's active bookings, and the removal of Demo A's booking after cancellation.                                                                                 |
| 2:00–2:45 | `.cursorrules` and `AGENTS.md` in the IDE             | Explain the shared rules file, source-first context, and the route, controller, service, and model boundaries.                                                                             |
| 2:45–4:00 | Lab 4 steering log and reservation service in the IDE | Show the guessed MongoDB path, the outdated update option, and the recorded review prompt. Explain what evidence it asked for and show the transaction that protects overlapping bookings. |
| 4:00–4:20 | Passing Actions run for the deployed revision         | Show passing backend and dependency security jobs. Explain that the repair job activates on a failed Jest step.                                                                            |
| 4:20–5:00 | Terminal running root `npm test`                      | Show Jest, client unit tests, and the Playwright results. Summarize the total and backend coverage from the run.                                                                           |

[Prompt trajectory](prompt-trajectory-report.md), [passing deployment CI](https://github.com/echoyanxx/campushub-backend/actions/runs/48855165361), [failed CI example](https://github.com/echoyanxx/campushub-backend/actions/runs/44028497029), [review PR](https://github.com/echoyanxx/campushub-backend/pull/2)
