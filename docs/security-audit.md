# Lab 10 CampusHub Security Audit

Parts 1 and 2 report the pre-remediation findings. Their source line numbers refer to revision `d9ee99a`.

## Part 1 Automated Vulnerability Scanning

The November 30, 2026 audit found five distinct high or critical dependency advisories across CampusHub. Three backend production packages account for four high-severity advisories. The fifth advisory affects a Windows development dependency in both packages. The source scan produced 37 warnings that require interpretation of the flagged code.

### Dependency findings

| Dependency tree           | Moderate | High | Critical | Total |
| ------------------------- | -------: | ---: | -------: | ----: |
| Backend, all dependencies |       23 |    3 |        1 |    27 |
| Backend, production only  |        0 |    3 |        0 |     3 |
| Client, all dependencies  |        6 |    0 |        1 |     7 |
| Client, production only   |        0 |    0 |        0 |     0 |

npm counts affected packages by their highest severity. The two high-severity Mongoose advisories contribute one high-severity package to the backend totals.

| Severity | Locked package and dependency path                                                  | Finding                                                                                                                                      | Patched version for this dependency line | Advisory                                                                 |
| -------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------ |
| Critical | `cross-spawn@7.0.6` through ESLint in both projects and Jest tooling in the backend | Command injection when invoking Windows batch files                                                                                          | `7.1.0`                                  | [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) |
| High     | `body-parser@2.3.0` through backend Express                                         | Denial of service in compressed request parsing. CampusHub uses the default `express.json()` middleware in [`src/app.ts`](../src/app.ts#L9). | `2.4.0`                                  | [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828) |
| High     | `mongoose@9.10.1`, direct backend dependency                                        | Connection-level `sanitizeFilter` is ignored. The current database connection does not set this option.                                      | `9.11.4`                                 | [GHSA-gg4r-jv3p-qx3c](https://github.com/advisories/GHSA-gg4r-jv3p-qx3c) |
| High     | `mongoose@9.10.1`, direct backend dependency                                        | Inherited property writes during document handling can disrupt queries or alter shared schema state.                                         | `9.11.4`                                 | [GHSA-8332-j7wj-wjw4](https://github.com/advisories/GHSA-8332-j7wj-wjw4) |
| High     | `zod@4.6.5`, direct backend dependency                                              | Validating oversized collections can exhaust memory. The reservation and resource request schemas validate scalar fields.                    | `4.6.6`                                  | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |

### Static analysis findings

The recommended `eslint-plugin-security@4.2.1` rules report warnings without a vulnerability severity rating. Review of the flagged code identified zero confirmed high or critical vulnerabilities. The root scan found 36 warnings in CI tooling and tests, with zero in production backend source. The client scan found one warning in application source. [ESLint security plugin documentation](https://github.com/eslint-community/eslint-plugin-security#usage)

| File                                                                                                         | Lines                                                                          | Rule                             | Review                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`scripts/auto-heal.ts`](../scripts/auto-heal.ts#L65)                                                        | 67–69, 72, 80, 86, 200, 221                                                    | `detect-non-literal-fs-filename` | The CI runner accepts local CLI paths for its inputs and summary output. Repository file access checks tracked paths and rejects symlinks on reads.                                        |
| [`scripts/auto-heal.ts`](../scripts/auto-heal.ts#L176)                                                       | 176                                                                            | `detect-unsafe-regex`            | The path pattern uses slash-delimited components, and a separate check requires a tracked path. The warning identifies nested repetition without demonstrating problematic matching.       |
| [`src/config/__tests__/env.test.ts`](../src/config/__tests__/env.test.ts#L11)                                | 13, 15                                                                         | `detect-object-injection`        | The test restores a fixed set of environment keys.                                                                                                                                         |
| [`src/routes/__tests__/reservation.routes.test.ts`](../src/routes/__tests__/reservation.routes.test.ts#L302) | 305                                                                            | `detect-object-injection`        | The test deletes one field at a time from a fixed list to verify request validation.                                                                                                       |
| [`tests/auto-heal.test.ts`](../tests/auto-heal.test.ts#L21)                                                  | 23–25, 27–30, 34–37, 53, 56, 79, 89, 95, 119, 126, 130, 138, 144, 146–147, 171 | `detect-non-literal-fs-filename` | File operations use test fixtures in a temporary repository.                                                                                                                               |
| [`client/src/api/campushubApi.ts`](../client/src/api/campushubApi.ts#L29)                                    | 31                                                                             | `detect-unsafe-regex`            | The timestamp validator checks API data. Its fractional seconds use one variable-length digit run followed by a required timezone marker. Review did not identify overlapping repetitions. |

### Reproduce the scans

Run these commands from the repository root.

```sh
npm audit
npm audit --omit=dev
npm run lint:security
```

Run these commands from `client/`.

```sh
npm audit
npm audit --omit=dev
../node_modules/.bin/eslint --config ../.eslintrc.security.json --resolve-plugins-relative-to .. . --ext .ts,.tsx
```

The dedicated security config keeps all scanner warnings visible without changing the strict `npm run lint` check. Backend lint, typecheck, build, and all 141 tests passed. Coverage reached 85.46% for statements and 93.10% for branches.

## Part 2 Reservation API Threat Model

All three reservation endpoints accept requests without establishing the caller’s identity. A caller who has a valid identifier can cancel another user’s booking, read another user’s reservation history, or create a booking under another user’s account. The audit traced the three `/api/v1/reservations` operations from Express through Zod validation and the service to MongoDB. It assumes the application is reachable and assesses controls implemented in this repository. [Application mounting](../src/app.ts#L7) · [Reservation routes](../src/routes/reservation.routes.ts#L8)

### Prioritized findings

Severity reflects the effect on reservation integrity, user privacy, and API availability. The intended policy is to reject unauthenticated callers and allow authenticated users to manage their own reservations. The router defines cancellation as the only update to an existing reservation. The application implements neither an authenticated principal nor a role policy for these routes. [OWASP API1 Broken Object Level Authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) · [OWASP API2 Broken Authentication](https://api-security.owasp.org/editions/2023/en/0xa2-broken-authentication/)

1. **High — Unauthorized cancellation (IDOR).** `PATCH /reservations/:id/cancel` validates the identifier’s format and passes only that identifier to the service. `findByIdAndUpdate` sets `CANCELLED` without checking the booking’s owner. This can cancel someone else’s booking and release their time slot. Require a verified principal and match both the reservation ID and the principal’s user ID in the same atomic update. Use the same `404` response for a missing reservation and a reservation outside the caller’s ownership. Preserve idempotency for the owner. [Controller](../src/controllers/reservation.controller.ts#L28) · [Update](../src/services/reservation.service.ts#L87)
2. **High — Cross-user reservation history (IDOR).** `GET /reservations/user/:userId` uses the path’s user ID as the only filter. The results expose reservation IDs, resources, times, and statuses without checking the caller’s right to see them. Require authentication and enforce that the requested user matches the principal before querying. [Controller](../src/controllers/reservation.controller.ts#L19) · [Response and query](../src/services/reservation.service.ts#L11)
3. **High — Booking under another account.** `POST /reservations` accepts an owner from the request body. The service verifies that the user exists, then persists that ID as the owner. A booking under another user’s name can occupy a shared time slot. Derive ownership from the verified principal and update the OpenAPI contract, shared request DTO, and client together when removing `userId` from the request body. [Controller](../src/controllers/reservation.controller.ts#L10) · [Existence check and insert](../src/services/reservation.service.ts#L52)
4. **Medium — Unbounded reservation history.** The list service fetches and serializes every matching booking. Memory use, query work, and response size grow with the user’s history. Add pagination with a server-enforced maximum page size and a stable sort. [List service](../src/services/reservation.service.ts#L22) · [OWASP API4 Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/)
5. **Low — Request parser errors misclassified as server errors.** The error middleware handles malformed JSON explicitly. Oversized requests and unsupported encodings or charsets fall through to `500`, where the parser specifies `413` and `415`, respectively. Map these known errors to structured client responses so monitoring can distinguish rejected requests from genuine server failures. [Error middleware](../src/middleware/errorHandler.ts#L38) · [Express parser errors](https://expressjs.com/en/resources/middleware/body-parser/#errors) · [OWASP A10 Mishandling of Exceptional Conditions](https://top10.owasp.org/2025/A10_2025-Mishandling_of_Exceptional_Conditions/)

### NoSQL injection and request validation

- **Creation.** The controller parses an allowlisted Zod object with two 24-character hexadecimal IDs and two ISO timestamps with timezone information. It rejects unknown fields, arrays or objects in scalar fields, and invalid timestamps. The service uses the checked IDs in fixed filters for `Resource.findOneAndUpdate`, `User.exists`, and `Reservation.exists`. It converts timestamps to `Date` values for overlap comparisons and constructs the insert from named fields with status set by the server. [Schema](../src/validation/reservation.validation.ts#L3) · [Service](../src/services/reservation.service.ts#L27)
- **Listing and cancellation.** Both controllers validate a named path parameter with the same ID schema. The listing filter uses a fixed `userId` field and the cancellation update sets only `status`. No reservation controller reads query parameters, and cancellation takes its target only from the path. [Controller](../src/controllers/reservation.controller.ts#L19) · [Cancellation update](../src/services/reservation.service.ts#L87)
- **Conclusion.** The HTTP paths reviewed provide runtime type checks before querying. Static review found no NoSQL selector injection or mass assignment of arbitrary properties on these paths. The service signatures rely on callers to validate inputs at runtime. Preserve that boundary for future entry points. [OWASP A05 Injection](https://top10.owasp.org/2025/A05_2025-Injection/)
- **Duplicate parameters.** Repeated query keys cannot affect the three handlers because none consume the query string. Duplicate JSON members on creation are collapsed by `JSON.parse` before Zod sees the object. Zod validates the last value, so the schema cannot reject duplicates from the original body. No separate bypass was identified in the reviewed parsing and validation chain. [JSON parser implementation](https://github.com/expressjs/body-parser/blob/v2.3.0/lib/types/json.js#L67) · [ECMAScript JSON parsing](https://tc39.es/ecma262/multipage/structured-data.html#sec-json.parse) · [OWASP HTTP Parameter Pollution](https://wstg.owasp.org/stable/4-Web_Application_Security_Testing/07-Input_Validation_Testing/04-Testing_for_HTTP_Parameter_Pollution/)

### Exception handling and verification

All three controllers await their service calls. Express 5 forwards rejected handlers to the registered error middleware, which maps domain and validation errors and returns a generic `500` for unexpected failures. Static review found no unhandled controller promise. The compressed-request parser advisory in Part 1 concerns dependency behavior before controller execution. [Express error handling](https://expressjs.com/en/guide/error-handling/#catching-errors) · [Error middleware](../src/middleware/errorHandler.ts#L14)

The existing integration tests cover invalid input, malformed JSON, reservation history filtering, and idempotent cancellation. They exercise the current API without authenticating a caller. Remediation should add owner, non-owner, and unauthenticated cases across all three routes and verify that denied writes leave reservation state unchanged. [HTTP integration tests](../src/routes/__tests__/reservation.routes.test.ts#L287)

Backend lint, typecheck, build, and all 141 existing tests passed during Part 2. Coverage reached 85.46% for statements and 93.10% for branches.

## Part 3 Vulnerability Remediation

- **Authentication and authorization.** Reservation routes verify a bearer JWT before calling their controllers. The verified subject owns new bookings, determines history scope, and is matched with the reservation ID in the atomic cancellation update. A missing and a foreign reservation produce the same `404`. Existing owner cancellations are still idempotent. [Authentication middleware](../src/middleware/auth.ts) · [Reservation service](../src/services/reservation.service.ts) · [JWT verification guidance](https://www.rfc-editor.org/rfc/rfc8725.html#section-3)
- **Input sanitization.** Request middleware strips top-level operator-style keys, dotted paths, and unsafe object keys. Strict Zod schemas reject nonscalar values, duplicate pagination values, unknown fields, and caller-supplied booking owners. Mongoose filters use server-selected fields and validated scalar values. [Sanitization middleware](../src/middleware/sanitize.ts) · [Validation schemas](../src/validation/reservation.validation.ts)
- **Resource limits and error handling.** History pages default to 50 reservations and allow at most 100. The cursor is scoped to the caller’s reservations, and the database orders by start time and ID. The error middleware returns structured `413` and `415` responses for parser size and encoding failures. [API contract](openapi.yaml) · [Error middleware](../src/middleware/errorHandler.ts)
- **Dependencies.** Backend `mongoose` resolved to `9.13.1`, `zod` to `4.6.7`, and `body-parser` to `2.4.0`. Both applications updated `cross-spawn` to `7.1.2`. The backend uses version-scoped `glob` and `minimatch` overrides to patch Jest’s development dependency tree. `npm audit` reported zero vulnerabilities in both packages. [Security scan results](security-scan-results.md)

The client uses an externally issued token in memory and lists the signed-in user’s bookings through `GET /reservations/me`. The API retains `/reservations/user/:userId` for the matching caller. Both list routes return `reservations` and `nextCursor`. Configure the backend key and trusted issuer before using reservations outside the test suites. [Backend setup](../README.md#run-locally)

Backend verification passed 148 Jest and Supertest tests with 89.23% statement coverage and 93.93% branch coverage. The client passed all 20 unit tests and nine Playwright checks across Chromium, Firefox, and WebKit. Both packages passed lint, typecheck, and build. ESLint Security reproduced the baseline warnings and flagged no new source locations.
