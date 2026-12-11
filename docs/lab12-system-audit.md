# CampusHub Lab 12 system audit

- **Audit date** · December 11, 2026
- **Baseline** · `d00aa1f` on `main`, plus the Lab 12 test and deployment changes
- **Environment** · macOS, Node 24.24.0 and npm 11.21.3 for the final local test rerun, Docker Compose 5.0.2 for the container audit

## Results

| Requirement                              | Result           | Evidence                                                                                                                                                                   |
| ---------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Express layer isolation                  | Pass             | Routes map middleware and controllers. Controllers validate inputs and shape HTTP responses. Services own booking rules and call Mongoose models.                          |
| Typed React integration                  | Pass             | Components and hooks consume shared wire DTOs. The API module owns HTTP calls and runtime response checks.                                                                 |
| Full test suite                          | Pass             | Root `npm test` ran 148 Jest tests, 20 client unit tests, and 9 Playwright cases, with zero failures.                                                                      |
| Coverage above 80%                       | Pass for backend | 89.23% statements, 93.93% branches, 83.33% functions, and 89.40% lines. Client and E2E runs report test counts.                                                            |
| Secret externalization                   | Pass             | The inspected images declare no secret environment values. Render receives the database URI and signing key at runtime. The Vercel project has zero environment variables. |
| Dependency security gate                 | Pass locally     | Both full audits passed the high-severity gate. Both production-only audits returned zero findings.                                                                        |
| Production image build and local startup | Pass             | Both images built with Compose. MongoDB, Express, and Nginx reached healthy status, and local smoke checks passed.                                                         |
| Live production availability             | Pass             | The public Vercel frontend and Render API returned HTTP 200. Chromium completed the reservation workflow through the same-origin rewrite.                                  |

## Architecture and contract

- `src/app.ts` mounts the health, resource, and reservation routers under `/api/v1` and registers JSON parsing, sanitization, and centralized error handling. Route modules map all six operations to named handlers. Controllers validate requests, pass typed values to services, and choose the HTTP response. The resource and reservation services access MongoDB through the models. [App](../src/app.ts), [routes](../src/routes), [controllers](../src/controllers), [services](../src/services), [models](../src/models)
- The health route delegates through a controller to a status service that returns a process liveness response. The Lab 12 change documents it in both OpenAPI copies and types its response with the shared `HealthStatus` declaration. The resource endpoint also verifies database-backed reads. [Health service](../src/services/health.service.ts), [OpenAPI contract](openapi.yaml), [shared DTOs](../shared/api.d.ts)
- Booking creation writes to the resource inside a transaction to serialize concurrent requests, then checks for active overlaps. The error middleware maps `DOUBLE_BOOKING` to HTTP 409. Reservation identity comes from verified bearer claims. Cancellation matches the reservation ID and verified owner in one update. [Reservation service](../src/services/reservation.service.ts), [authentication](../src/middleware/auth.ts), [error handler](../src/middleware/errorHandler.ts)
- Client hooks drive resource loading, booking, and reservation history. Components receive explicitly typed props. HTTP calls and response validation live in `campushubApi.ts`. Both apps use type-only imports from `shared/api.d.ts`. The two checked-in OpenAPI copies matched byte for byte at audit time. [Client API](../client/src/api/campushubApi.ts), [hooks](../client/src/hooks), [components](../client/src/components), [shared DTOs](../shared/api.d.ts)

## Test and CI evidence

| Check                                                                      | Result                                        |
| -------------------------------------------------------------------------- | --------------------------------------------- |
| Backend typecheck, TypeScript build, and lint                              | Passed                                        |
| Client typecheck, Vite production build, and lint                          | Passed                                        |
| Jest service, HTTP integration, configuration, and auto-heal runner suites | 4 suites, 148 passed                          |
| Client API and booking state tests                                         | 20 passed                                     |
| Playwright resource filtering, successful booking, and overlap rejection   | 9 passed across Chromium, Firefox, and WebKit |

Jest coverage includes production backend TypeScript and excludes test helpers. The server entry point and database connection module each measured 0% statement coverage under Jest. The separate container smoke test exercised the compiled entry point and real database connection. Playwright launches a dedicated fixture API. [Jest configuration](../jest.config.ts), [Playwright configuration](../client/playwright.config.ts), [fixture API](../src/test/startE2eApi.ts)

The baseline GitHub Actions run succeeded on `d00aa1f`. That run covered backend checks and dependency security. The workflow does not run client unit or browser suites. Lab 12 made root `npm test` exercise all three suites and pointed the existing CI steps at `npm run test:backend -- --coverage` so the repair job still responds only to Jest failures. The GitHub run predates the Lab 12 working-tree changes and the fresh dependency scan. [Baseline CI run](https://github.com/echoyanxx/campushub-backend/actions/runs/46593836239), [CI workflow](../.github/workflows/ci.yml)

## Security and deployment evidence

- The backend reads `MONGODB_URI` and `JWT_SECRET` from the environment. The browser exposes `VITE_API_BASE_URL` as public build configuration. CI supplies `OPENAI_API_KEY` only to the model step. Git ignores local environment files and Docker excludes them from the build context. A targeted scan of source, CI, and environment templates across reachable commits and local reflogs found no matches for common key formats or credential-bearing MongoDB URIs. The scan covers those patterns and paths. [Backend configuration](../src/config/env.ts), [Git ignores](../.gitignore), [Docker ignores](../.dockerignore), [CI workflow](../.github/workflows/ci.yml)
- The baseline full backend audit tied three critical package entries to dev-only `mongodb@7.5.0`. Upgrading the existing `mongodb-memory-server` dependency to 12.0.0 moved the locked test driver to `mongodb@7.9.1`. Both full audits now pass the high-severity gate, with five moderate package entries per app from the ESLint dependency chain. Both production-only npm audits found zero vulnerabilities. This audit covers npm packages. [MongoDB driver advisory](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c), [Glob advisory](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)
- `npm run lint:security` completed with zero errors and 36 warnings, all in the CI patch runner or tests. The rules flagged dynamic file paths, a regular expression, and computed object keys. [Security lint configuration](../.eslintrc.security.json)
- The original checkout, all local and remote refs, reachable history and reflogs, and the public remote heads were searched for Docker, Compose, and hosting configuration. No prior files were found on `main`, `test/breaking-reservation-change`, or `fix/auto-heal-44028497029-2`. GitHub reported no homepage or deployment records. New configuration targets Vercel, Render, and Atlas. [Remote branches](https://github.com/echoyanxx/campushub-backend/branches), [GitHub deployment records](https://api.github.com/repos/echoyanxx/campushub-backend/deployments), [deployment runbook](deployment.md)

## Container verification

- `docker compose config --quiet` and `docker compose up --build --wait` passed in an isolated local audit project. Both Linux ARM64 images built. MongoDB 8.0.40 elected a primary for replica set `rs0`, the Node 24 API started, and the Nginx frontend proxy became healthy. Only the frontend port was published to loopback. The backend image also built for Linux AMD64.
- Both images run as non-root and their image environment declarations contain no database URI, signing key, or Actions model key. The backend runtime contained the compiled API and production dependencies. Its test dependency tree and source directory were absent. No environment files were found in the checked runtime paths.
- Local Chromium rendered the seeded resource through the built frontend's same-origin proxy. Proxy requests verified liveness, a filtered directory response, HTTP 401 without a token, HTTP 201 on booking, owner history, HTTP 409 on overlap, HTTP 404 for another user's cancellation attempt, successful owner cancellation, and successful rebooking. The rehearsal used an isolated local database.
- The runbook's seed and token commands created two demo accounts and authenticated both against the containerized API.

## Hosted verification

On December 11, 2026, the Atlas CLI confirmed the `campushub` cluster was an available Free M0 replica set in AWS Oregon. An authenticated database check verified the demo room and two synthetic students. The application database user has `readWrite` on `campushub` and is scoped to that cluster. The two Render egress entries remain in the Atlas access list after removal of the temporary local verification entry.

Render marked revision `a8d635c68b9a20c4b73747073c0d9113992af1e0` live on the Free Docker service. HTTPS smoke checks verified API health, the seeded room, unauthenticated history returning HTTP 401 with `Cache-Control: no-store`, authenticated booking and owner history, overlap rejection with HTTP 409, cross-user cancellation rejection with HTTP 404, and successful owner cancellation and rebooking. Both smoke-test bookings were cancelled. [Public API health](https://campushub-api-y15l.onrender.com/api/v1/health)

Vercel marked the Hobby production deployment ready from a CLI upload of the committed client and shared declarations at the same revision. The Vercel project has a published `/api/v1/:path*` rewrite to Render with external rewrite caching disabled. The production homepage, proxied health endpoint, and filtered Atlas-backed resource list returned HTTP 200. [Public frontend](https://campushub-alpha-rosy.vercel.app), [same-origin API health](https://campushub-alpha-rosy.vercel.app/api/v1/health)

In two separate Chromium sessions, the first demo student booked the room (HTTP 201) and saw it in **My Bookings**. The second student could not see the first student's booking and saw the conflict banner on an overlapping request (HTTP 409). The owner cancelled the booking (HTTP 200), and it disappeared from the active list. A tokenless request through Vercel returned HTTP 401 and `Cache-Control: no-store`.

Provider settings confirmed Vercel **Hobby**, Render **Free**, and MongoDB Atlas **Free M0**. All Part 1 requirements passed. [Deployment and hosted verification steps](deployment.md)

## December 14 recording readiness

The December 11 checks found no scheduled expiration before recording. Vercel's ready production deployment has an active production alias, which qualifies for a retention exception. Render's Free web service was live and can take about a minute to wake after 15 minutes idle. The active Atlas M0 cluster has no fixed expiry. Its automatic pause requires 30 days with zero connections. [Vercel retention policy](https://vercel.com/docs/deployment-retention#exceptions-to-the-retention-policy), [Render Free web services](https://render.com/docs/free#spinning-down-on-idle), [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

The two Atlas network entries match the Render service's current outbound ranges. Both entries and the application database user have no deletion date. The existing Keychain-backed helper issued a valid test token for each demo account. A rehearsal through Vercel verified that both accounts could book the seeded room and that an overlap returned HTTP 409. Both rehearsal bookings were cancelled. Generate fresh 15-minute tokens on the deployment Mac just before recording. Cloud CLI login sessions are separate from demo access. [Pre-recording checklist](lab12-screencast-script.md#pre-recording-checklist)
