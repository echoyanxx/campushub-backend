# CampusHub executive handoff

**Prepared December 11, 2026** · Audited baseline `d00aa1f` with Lab 12 test orchestration

CampusHub lets students find campus rooms, equipment, and labs, request a reservation, and manage their own bookings. The local system passed **177 tests** across backend, client, and browser suites. Backend coverage measured **89.23% statements** and **93.93% branches**. Both production images built and passed local Docker Compose smoke tests. Both npm high-severity gates passed after the test MongoDB dependency upgrade. Hosted acceptance and the production screencast remain pending. [System audit](lab12-system-audit.md)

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

| Open item     | Evidence needed for sign-off                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosted system | Deploy the same Git revision to Vercel and Render, connect Render to Atlas, and publish the Vercel `/api/v1` rewrite. Record the public origins and verify health, filtered resources, and the booking flow on those origins. |
| Environment   | Set `MONGODB_URI` and `JWT_SECRET` in Render, allowlist its outbound ranges in Atlas, and verify that the Vercel project contains only public API configuration.                                                              |
| Screencast    | Record the five-minute walkthrough once a live URL, test account, and test resource are available.                                                                                                                            |

For incident triage, first check `/api/v1/health`, then `/api/v1/resources`. If browsing works and reservation calls return `503 AUTH_UNAVAILABLE`, check the backend signing configuration. If create calls fail while reads work, verify the database is a replica set or sharded cluster and inspect provider logs for connection or transaction failures. [Cloud deployment runbook](deployment.md), [API error contract](openapi.yaml), [backend startup](../src/server.ts)

## Five-minute screencast outline

The recording is pending access to the production system. Prepare a dedicated resource, an unused time window, and two signed-in test sessions so the conflict can be shown without recording token entry or exposing credentials.

| Time      | On screen                                                            | Talk track                                                                                                                                        |
| --------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:35 | Hosted CampusHub URL and resource directory                          | Introduce who uses CampusHub and what the resource directory gives students.                                                                      |
| 0:35–1:25 | Filter to study rooms and request a booking                          | Show the selected room and time, then the pending booking in the student's dashboard.                                                             |
| 1:25–2:15 | Second session requests the same slot. First session cancels.        | Show the overlap message and HTTP 409. Explain that the backend enforces the rule even across users and releases the slot when the owner cancels. |
| 2:15–3:05 | Route, controller, service, and shared DTO                           | Trace the request from the typed React API adapter through validation to the reservation transaction.                                             |
| 3:05–4:15 | `.cursorrules`, the Lab 6 diff, the failed Actions run, and patch PR | Explain how one shared rule file and scoped context guided changes. Show where automated repair stops for human review.                           |
| 4:15–5:00 | Test summary, deployment revision, health and resource checks        | State the 177 passing tests and backend coverage. Show the production evidence actually verified for the recorded revision.                       |

[Prompt trajectory](lab12-prompt-trajectory.md), [failed CI example](https://github.com/echoyanxx/campushub-backend/actions/runs/44028497029), [review PR](https://github.com/echoyanxx/campushub-backend/pull/2)
