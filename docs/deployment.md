# Deploy CampusHub on Vercel, Render, and MongoDB Atlas

Vercel serves the React build and rewrites same-origin `/api/v1` requests to the Render API. Render runs the Express Docker image against an Atlas replica set. MongoDB and the token signing key are backend-only. The system audit records the verified origins, hosting tiers, and hosted browser checks. [Hosted verification](lab12-system-audit.md#hosted-verification)

## Rehearse locally with Docker Compose

Run from the repository root with Docker Desktop or Docker Engine running:

```sh
export JWT_SECRET="$(node -p "require('node:crypto').randomBytes(32).toString('base64url')")"
docker compose config --quiet
docker compose up --build --wait
curl --fail-with-body http://127.0.0.1:8080/api/v1/health
curl --fail-with-body 'http://127.0.0.1:8080/api/v1/resources?type=ROOM'
```

Open `http://127.0.0.1:8080`. Set `CAMPUSHUB_WEB_PORT` before startup if 8080 is occupied. The MongoDB container initializes a single-member replica set for transactions. Only the frontend proxy publishes a port, on loopback. The Compose database is intended for local rehearsal, with no authentication on its isolated Docker network. A fresh database returns an empty resource list until a resource is added. Use the [demo seed commands](#4-provision-the-demo-resource-and-test-users) in `docker compose exec mongo mongosh` to rehearse bookings. For local tokens, use the Compose signing key with the [operator commands](#issue-a-demo-token). Keep the same key for the life of the stack.

`docker compose down` stops the rehearsal and preserves the named data volume. To view failures without printing resolved environment configuration, use `docker compose ps` and `docker compose logs api`. [Compose file](../compose.yaml), [backend image](../Dockerfile), [frontend image](../client/Dockerfile), [Docker startup and health checks](https://docs.docker.com/compose/how-tos/startup-order/)

## 1. Create the Atlas database

1. Create an Atlas project and a cluster in a region near the Render service. The Blueprint uses Render's default Oregon region. Select a cluster with replica-set transaction support.
2. In **Database Access**, create a dedicated application database user with `readWrite` on `campushub`. Choose a strong password and store it privately.
3. On the cluster, select **Connect → Drivers → Node.js**. Use the supplied SRV URI and set its database path to `/campushub` before the query string. Preserve the Atlas connection options, and URL-encode any reserved characters in the database password. Save the resulting URI for Render's `MONGODB_URI`.
4. In **Network Access**, add Render's outbound CIDR ranges once the service is created. Add your current IP temporarily if you are using `mongosh` to provision the demo data. Remove the temporary entry after provisioning. A cluster with no Render allowlist entries will fail the first connection until the ranges are added. [Render's Atlas connection guide](https://render.com/docs/connect-to-mongodb-atlas), [Atlas connection troubleshooting](https://www.mongodb.com/docs/atlas/troubleshoot-connection/)

## 2. Deploy the API to Render

1. Commit these deployment files to the GitHub branch you intend to deploy. In Render, select **New → Blueprint** and connect `echoyanxx/campushub-backend`. Select that branch and `render.yaml`. The Blueprint defines a Docker web service named `campushub-api`, starts the root Docker image, and checks `/api/v1/health`. It selects the Free plan and disables automatic deploys.
2. Supply `MONGODB_URI` from Atlas and `JWT_SECRET` during initial Blueprint creation. Generate the signing key privately with `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`. The API expects exactly 32 bytes encoded as unpadded base64url. Store a copy only in the trusted issuer's secret store. For an existing Blueprint, set or update these values on the Render service's **Environment** page. The Dockerfile uses neither value as a build argument.
3. From the service's **Connect → Outbound** panel, copy all required outbound ranges into the Atlas IP access list. If the initial deployment failed before this step, trigger a deploy of the selected Git revision manually. Express listens on the `PORT` that Render supplies, on `0.0.0.0`.
4. Copy the actual HTTPS service origin shown by Render. Verify `/api/v1/health` returns HTTP 200 and `/api/v1/resources` returns a JSON array. The health request checks the listening process and the resource request exercises the Atlas connection. Wake the Free instance before the demonstration so the browser's 15-second API deadline does not expire during startup. [Render Blueprint reference](https://render.com/docs/blueprint-spec), [Render ports](https://render.com/docs/web-services#port-binding), [Render Docker builds](https://render.com/docs/docker)

## 3. Deploy the React client to Vercel

1. In Vercel, import the same GitHub repository and set **Root Directory** to `client`. Under the project's settings, enable **Include source files outside of the Root Directory in the Build Step** so TypeScript can resolve `shared/api.d.ts` from the repository root.
2. Select Node.js 24.x. The checked-in `client/vercel.json` selects Vite, uses `npm ci` and `npm run build`, and publishes `dist`. Set `VITE_API_BASE_URL` to `/api/v1` for Production, or use the client's identical default. Keep `MONGODB_URI` and `JWT_SECRET` out of Vercel.
3. Open the project's **CDN → Routing** page and add a **Rewrite** rule. Choose path-to-regexp syntax, source `/api/v1/:path*`, and destination `https://<actual-render-host>/api/v1/:path`. Replace the placeholder with the Render hostname, apply the rule to all HTTP methods, and publish it. Leave external rewrite caching disabled.
4. Open the Vercel production origin. Confirm the browser's requests stay on that origin and receive JSON from `/api/v1`. The rewrite forwards the request to Render without making browser requests cross-origin. [Vercel monorepo settings](https://vercel.com/docs/monorepos/monorepo-faq), [Vercel external rewrite rule](https://vercel.com/templates/cdn/add-api-external-origin-routing-rule)

The verified deployment used a CLI upload of the committed `client/` and `shared/` directories. To enable Vercel deployments directly from GitHub, first connect the GitHub account to Vercel. [Vercel login connections](https://vercel.com/docs/accounts/create-an-account#login-methods-and-connections)

## 4. Provision the demo resource and test users

CampusHub has no public enrollment or token issuer. In the Atlas **Connect → Shell** flow, open `mongosh` with an authorized operator account. When working locally, the same commands target the Compose database shell from above. These upserts create a designated test resource and two dummy students.

```javascript
const campus = db.getSiblingDB('campushub');
const now = new Date();
const room = { name: 'Lab 12 Demo Room', type: 'ROOM', location: 'Demo Campus' };
campus.resources.updateOne(
  room,
  { $setOnInsert: { isAvailable: true, reservationVersion: 0, createdAt: now, updatedAt: now } },
  { upsert: true },
);
for (const [name, email] of [
  ['CampusHub Demo A', 'lab12-a@example.test'],
  ['CampusHub Demo B', 'lab12-b@example.test'],
]) {
  campus.users.updateOne(
    { email },
    { $setOnInsert: { name, createdAt: now, updatedAt: now } },
    { upsert: true },
  );
  print(name, campus.users.findOne({ email })._id.toHexString());
}
```

### Issue a demo token

Use a trusted issuer if one is available. For the capstone demo, an authorized operator can run the following in a private Bash session on Node 24 for each test user. Use the signing key from the deployment being tested and the user's printed ObjectId. Open the client and enter the token under **Reservation access** before recording the screen.

```bash
read -r -s -p 'Signing key: ' JWT_SECRET
printf '\n'
read -r -p 'Demo user ID: ' CAMPUSHUB_DEMO_USER_ID
JWT_SECRET="$JWT_SECRET" CAMPUSHUB_DEMO_USER_ID="$CAMPUSHUB_DEMO_USER_ID" node --input-type=module <<'NODE'
import { createHmac } from 'node:crypto';
const secret = process.env.JWT_SECRET ?? '';
const key = Buffer.from(secret, 'base64url');
const sub = process.env.CAMPUSHUB_DEMO_USER_ID ?? '';
if (key.length !== 32 || key.toString('base64url') !== secret || !/^[a-f0-9]{24}$/i.test(sub)) {
  throw new Error('Use the deployed base64url signing key and a valid user ObjectId.');
}
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const header = encode({ alg: 'HS256', typ: 'JWT' });
const demoTokenLifetimeSeconds = 2 * 60 * 60;
const claims = encode({ sub, iss: 'campushub', aud: 'campushub-api', exp: Math.floor(Date.now() / 1000) + demoTokenLifetimeSeconds });
const signedInput = [header, claims].join('.');
const signature = createHmac('sha256', key).update(signedInput).digest('base64url');
console.log([signedInput, signature].join('.'));
NODE
unset JWT_SECRET CAMPUSHUB_DEMO_USER_ID
```

### Use the demo accounts for the screencast

On the deployment Mac, the local demo-token helper reads the signing key from macOS Keychain and copies a fresh two-hour access token to the clipboard. Run the first command and paste the token under **Reservation access → Access token** in one browser session. Click **Use access token**, then run the second command and repeat in a separate browser profile or private window.

```sh
node "$HOME/.local/bin/campushub-demo-token.mts" a
node "$HOME/.local/bin/campushub-demo-token.mts" b
```

Sign in before recording. With Demo A, book **Lab 12 Demo Room** and show the entry in **My Bookings**. With Demo B, request the same time slot and show the conflict. Cancel Demo A's booking after the demonstration. [Open production CampusHub](https://campushub-alpha-rosy.vercel.app)

## 5. Verify both public origins

Set these shell variables to the actual HTTPS origins shown in the provider dashboards, with no trailing slash:

```sh
read -r RENDER_ORIGIN
read -r VERCEL_ORIGIN
curl --fail-with-body "$RENDER_ORIGIN/api/v1/health"
curl --fail-with-body "$RENDER_ORIGIN/api/v1/resources?type=ROOM"
curl --fail-with-body "$VERCEL_ORIGIN/api/v1/health"
curl --fail-with-body "$VERCEL_ORIGIN/api/v1/resources?type=ROOM"
curl -i "$VERCEL_ORIGIN/api/v1/reservations/me"
```

Expect both health checks to return HTTP 200 with `status: "ok"`. Both resource requests should return HTTP 200 and the seeded room. The tokenless reservation request should return HTTP 401 with `Cache-Control: no-store`. In two browser sessions, book the designated room with student A, request the same slot with student B, and verify the HTTP 409 `DOUBLE_BOOKING` response. Cancel as student A and verify the slot can be rebooked. Cancel the remaining demo booking at the end.

Record the tested public origins, Git revision, check time, status codes, and demo outcome in the [system audit](lab12-system-audit.md). Use the [five-minute outline](lab12-handoff.md#five-minute-screencast-outline) for the production recording.
