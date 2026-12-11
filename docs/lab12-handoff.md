# CampusHub executive handoff

**Prepared December 11, 2026** · Audited baseline `d00aa1f` with Lab 12 test orchestration

CampusHub lets students find campus rooms, equipment, and labs, request a reservation, and manage their own bookings. The local system passed **177 tests** across backend, client, and browser suites. Backend coverage measured **89.23% statements** and **93.93% branches**. Both production images passed local Docker Compose smoke tests. The public Vercel frontend and Render API passed hosted browser and API tests against Atlas. The production screencast remains to be recorded. [System audit](lab12-system-audit.md)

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
| Screencast      | Record the walkthrough using the seeded demo room and two short-lived demo sessions. [Demo access](deployment.md#use-the-demo-accounts-for-the-screencast)                                 |

For incident triage, first check `/api/v1/health`, then `/api/v1/resources`. If browsing works and reservation calls return `503 AUTH_UNAVAILABLE`, check the backend signing configuration. If create calls fail while reads work, verify the database is a replica set or sharded cluster and inspect provider logs for connection or transaction failures. [Cloud deployment runbook](deployment.md), [API error contract](openapi.yaml), [backend startup](../src/server.ts)

## Five-minute screencast outline

Use the production frontend with **Lab 12 Demo Room**, an unused time window, and two test sessions signed in before recording. [Demo access](deployment.md#use-the-demo-accounts-for-the-screencast)

| Time      | On screen                                                            | Talk track                                                                                                                                        |
| --------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:35 | Hosted CampusHub URL and resource directory                          | Introduce who uses CampusHub and what the resource directory gives students.                                                                      |
| 0:35–1:25 | Filter to study rooms and request a booking                          | Show the selected room and time, then the pending booking in the student's dashboard.                                                             |
| 1:25–2:15 | Second session requests the same slot. First session cancels.        | Show the overlap message and HTTP 409. Explain that the backend enforces the rule even across users and releases the slot when the owner cancels. |
| 2:15–3:05 | Route, controller, service, and shared DTO                           | Trace the request from the typed React API adapter through validation to the reservation transaction.                                             |
| 3:05–4:15 | `.cursorrules`, the Lab 6 diff, the failed Actions run, and patch PR | Explain how one shared rule file and scoped context guided changes. Show where automated repair stops for human review.                           |
| 4:15–5:00 | Test summary, deployment revision, health and resource checks        | State the 177 passing tests and backend coverage. Show the production evidence actually verified for the recorded revision.                       |

[Prompt trajectory](prompt-trajectory-report.md), [failed CI example](https://github.com/echoyanxx/campushub-backend/actions/runs/44028497029), [review PR](https://github.com/echoyanxx/campushub-backend/pull/2)
