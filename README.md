# CampusHub — CS 5500

CampusHub helps students find and reserve campus rooms, labs, and equipment. The
resource directory is public. Students with a reservation access token can
request a slot, view their own bookings, and cancel them. The API checks for
overlapping active reservations in a MongoDB transaction so competing requests
for the same resource cannot both book the slot.

- [Live CampusHub frontend](https://campushub-alpha-rosy.vercel.app)
- [Live Render API health check](https://campushub-api-y15l.onrender.com/api/v1/health)
- [Lab 12 screencast](https://drive.google.com/file/d/1SLi4s6zY2S-ElDtiaD5VVwegPBofbfos/view?usp=sharing)

## Architecture

```mermaid
flowchart LR
    student["Student"] --> react["React / Vite client"]
    react --> proxy["Same-origin /api/v1 proxy"]
    proxy --> routes["Express routes"]
    subgraph api["Express API"]
        routes --> controllers["Controllers"]
        controllers --> services["Services"]
        services --> models["Mongoose models"]
    end
    models --> mongo["MongoDB replica set"]
```

Express routes map requests and authentication middleware. Controllers validate
inputs and shape responses. Services implement booking and ownership rules through
Mongoose models. The React client makes requests through its typed API adapter.
Both applications share the wire declarations in `shared/api.d.ts`.
[API contract](docs/openapi.yaml), [typed client adapter](client/src/api/campushubApi.ts), [shared declarations](shared/api.d.ts)

In production, Vercel proxies `/api/v1` to the Dockerized API on Render. Render
connects to MongoDB Atlas. Locally, Vite or the Compose frontend provides the
same-origin proxy. [Deployment runbook](docs/deployment.md)

## Run locally

Clone the repository and use Node.js 24 with npm for the development and test
commands below.

```sh
git clone https://github.com/echoyanxx/campushub-backend.git
cd campushub-backend
```

### Docker Compose

Use Docker Desktop or Docker Engine with the Compose plugin. From the repository
root, generate a signing key for this local stack and start the containers.

```sh
export JWT_SECRET="$(node -p "require('node:crypto').randomBytes(32).toString('base64url')")"
docker compose config --quiet
docker compose up --build --wait
curl --fail-with-body http://127.0.0.1:8080/api/v1/health
```

Open `http://127.0.0.1:8080`. Compose starts the React build, Express API, and an
isolated single-member MongoDB replica set. It publishes only the frontend port
on loopback. If 8080 is busy, set `CAMPUSHUB_WEB_PORT` before startup. Keep the same
local key while using that stack. Run `docker compose down` from the same shell
to stop it and keep the database volume. [Compose setup](docs/deployment.md#rehearse-locally-with-docker-compose)

### Standard Node execution

Use a development MongoDB replica set or sharded cluster. For a local replica
set, install `mongod` and `mongosh`, then start MongoDB in a separate terminal.

```sh
mkdir -p /tmp/campushub-mongo-data
mongod --dbpath /tmp/campushub-mongo-data --bind_ip 127.0.0.1 --port 27017 --replSet rs0
```

Initialize a fresh replica set once.

```sh
mongosh 'mongodb://127.0.0.1:27017/admin?directConnection=true' \
  --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
```

From the repository root, prepare the backend configuration.

```sh
npm ci
test -f .env || cp .env.example .env
```

In the root `.env`, use `MONGODB_URI=mongodb://127.0.0.1:27017/campushub?replicaSet=rs0`
for the replica set above, or enter the URI of your development cluster. Set
`JWT_SECRET` using the generator from the Compose example. Then run `npm run dev`
from the root to start Express.

In another terminal at the repository root, start the client.

```sh
cd client
npm ci
test -f .env || cp .env.example .env
npm run dev
```

Open the Local URL printed by Vite. The development proxy connects `/api/v1` to
the backend on port 3000 by default. Check the backend with
`curl --fail-with-body http://127.0.0.1:3000/api/v1/health`. [Client setup guide](client/README.md)

### Environment variables and demo data

Keep local settings in the root `.env` or `client/.env` as indicated. Both
templates are safe to copy. Supply production backend secrets through Render's
runtime environment. Vercel uses the client's public same-origin API path.

| Variable             | Where to set it                   | Purpose                                                                                                                                                 |
| -------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`               | Backend                           | API listen port. Local default is `3000`. Render supplies the hosted port.                                                                              |
| `NODE_ENV`           | Backend                           | Runtime mode. Local default is `development`. The Docker image uses `production`.                                                                       |
| `MONGODB_URI`        | Backend runtime                   | Connection URI for the development or Atlas database. Use a replica set or sharded cluster for booking transactions. Compose supplies its internal URI. |
| `JWT_SECRET`         | Backend and trusted token issuer  | 32 random bytes encoded as unpadded base64url. Generate a distinct local key for each environment you operate.                                          |
| `VITE_API_BASE_URL`  | Client                            | Public API path. Default is `/api/v1`.                                                                                                                  |
| `API_PROXY_TARGET`   | Client development server         | Vite's API server target. Default is `http://localhost:3000`.                                                                                           |
| `CAMPUSHUB_WEB_PORT` | Compose shell or root environment | Published loopback port for the frontend. Default is `8080`.                                                                                            |
| `MONGODB_TEST_URI`   | Test shell, optional              | Use an existing test replica set for Jest. The default is an isolated temporary replica set.                                                            |

A fresh database returns an empty directory. Seed the demo room and two users
with the runbook commands. For Compose, run those commands in
`docker compose exec mongo mongosh`. For standard Node execution, open
`mongosh` against the development cluster and use the same seed commands.
[Demo data and seeding](docs/deployment.md#4-provision-the-demo-resource-and-test-users)

An existing user needs a short-lived bearer token issued with the matching
backend signing key. Enter it under **Reservation access → Access token**.
The runbook includes a trusted operator example and the separate production
screencast procedure. [Issue a local demo token](docs/deployment.md#issue-a-demo-token)

## Validation

Run `npm run typecheck`, `npm run build`, and `npm run lint` in both the repository
root and `client/`. Run the full test suite from the root after installing both
packages and the Playwright browsers:

```sh
npm ci
npm ci --prefix client
npm --prefix client exec -- playwright install chromium firefox webkit
npm test
```

The root command runs Jest with backend coverage, the client API and state tests,
and Playwright in Chromium, Firefox, and WebKit. Jest and Playwright start
temporary MongoDB replica sets. Playwright also needs ports 3001 and 5173 free.
Use `npm run test:backend -- --coverage` to run Jest alone. Global backend
statement and branch coverage must each reach 80%.

GitHub Actions runs backend lint, typecheck, build, Jest with coverage, and both
dependency audits. The root command above also runs the client unit and browser
suites. [Passing CI run for the deployed revision](https://github.com/echoyanxx/campushub-backend/actions/runs/48855165361)

The Lab 5 audit records 20 passing client tests, 57 passing backend integration
tests, and browser verification of a real `409 DOUBLE_BOOKING` response, form
recovery, cancellation, and error states. Frontend code and dependencies stay in
`client/`; backend routes, controllers, services, and models retain their layering.

## Lab 5 deliverables

| Deliverable                                       | Location                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| React/TypeScript frontend scaffold and setup      | [client/](client/README.md)                                        |
| Typed API methods and structured errors           | [campushubApi.ts](client/src/api/campushubApi.ts)                  |
| Resource cards and type filters                   | [ResourceList.tsx](client/src/components/ResourceList.tsx)         |
| Reservation form, validation, and conflict alerts | [BookingForm.tsx](client/src/components/BookingForm.tsx)           |
| Active bookings, cancellation, and refresh        | [UserReservations.tsx](client/src/components/UserReservations.tsx) |
| OpenAPI contract                                  | [docs/openapi.yaml](docs/openapi.yaml)                             |
| Full-stack error audit and screenshot             | [Lab 5 audit](docs/lab5-state-audit.md)                            |

## Lab 6 context optimization

| Submission deliverable                    | Location                                                     |
| ----------------------------------------- | ------------------------------------------------------------ |
| Cursor context and ignore rules           | [.cursorrules](.cursorrules), [.cursorignore](.cursorignore) |
| Centralized Express error middleware      | [errorHandler.ts](src/middleware/errorHandler.ts)            |
| Reservation loading and cancellation hook | [useReservations.ts](client/src/hooks/useReservations.ts)    |
| Shared full-stack API declarations        | [api.d.ts](shared/api.d.ts)                                  |

React hooks live under `client/src/hooks/`, within the separate frontend application.

See the [Part 1 audit and verification](docs/lab6-context-optimization.md) for the
shared agent rules, ignore patterns, context-size comparison, and source-only query.

See the [Part 2 bloat and redundancy audit](docs/lab6-bloat-audit.md) for controller
duplication, component sizes, DTO drift, and prioritized refactoring candidates.

See the [Part 3 refactoring and validation](docs/lab6-refactoring.md) for centralized
error handling, reservation hooks, shared declarations, and regression results.

## Lab 7 testing deliverables

| Submission deliverable                 | Location                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| Jest configuration                     | [jest.config.ts](jest.config.ts)                                                  |
| Isolated in-memory MongoDB replica set | [src/test/setup.ts](src/test/setup.ts)                                            |
| Reservation service tests              | [reservation.service.test.ts](src/services/__tests__/reservation.service.test.ts) |
| Supertest HTTP integration tests       | [reservation.routes.test.ts](src/routes/__tests__/reservation.routes.test.ts)     |
| Environment configuration tests        | [env.test.ts](src/config/__tests__/env.test.ts)                                   |
| Coverage audit and reproduction steps  | [Lab 7 coverage report](docs/lab7-coverage.md)                                    |
| Machine-readable coverage snapshot     | [Lab 7 coverage summary](docs/lab7-coverage-summary.json)                         |

```sh
npm ci
npx jest --coverage
```

The test helper starts a one-member in-memory MongoDB replica set with transaction
support. Each suite gets a unique database; records are cleared between tests,
and the database and owned MongoDB process are removed at teardown. The first run
may download the MongoDB binary and requires network access. Set
`MONGODB_TEST_URI` only to use an existing replica set instead. No local `.env`
configuration is required for the tests.

## Lab 12 capstone

- [Demo account setup for the screencast](docs/deployment.md#use-the-demo-accounts-for-the-screencast)
- [System and codebase audit](docs/lab12-system-audit.md)
- [Part 2 prompt trajectory report](docs/prompt-trajectory-report.md)
- [Executive handoff and screencast outline](docs/lab12-handoff.md)
- [Pre-recording checklist](docs/lab12-screencast-script.md#pre-recording-checklist) and [five-minute English screencast script](docs/lab12-screencast-script.md)
- [Docker Compose and cloud deployment runbook](docs/deployment.md)
