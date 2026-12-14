# CampusHub five-minute presentation script

Read the **Say** blocks aloud. Use the **Screen** instructions as cues. Start with the public app visible and stop the recording at 5:00.

## Pre-recording checklist

Use this checklist on Monday, December 14, 2026.

- [ ] **Warm up the API.** Open the Render health check and wait for HTTP 200 with `"status": "ok"`. A cold start can take about a minute. Then open the public app and confirm that the health check through Vercel also returns `"status": "ok"`. If the API has gone idle again by recording time, repeat the health check. [Render health check](https://campushub-api-y15l.onrender.com/api/v1/health) · [Vercel app](https://campushub-alpha-rosy.vercel.app) · [Health check through Vercel](https://campushub-alpha-rosy.vercel.app/api/v1/health)
- [ ] **Prepare the IDE and terminal.** Open [.cursorrules](../.cursorrules), [AGENTS.md](../AGENTS.md) at **Backend architecture**, the [Lab 4 steering log](lab4-steering-log.md), and [reservation.service.ts](../src/services/reservation.service.ts). Open the [passing GitHub Actions run for the deployed revision](https://github.com/echoyanxx/campushub-backend/actions/runs/48855165361) in a separate tab. Install dependencies and Playwright browsers ahead of time, keep ports 3001 and 5173 free, and rehearse `npm test` from the repository root. [Test setup](../README.md#validation)
- [ ] **Sign in as both demo users just before recording.** On the deployment Mac, run the first command below. Paste the clipboard value into **Reservation access → Access token** and click **Use access token**. Run the second command and repeat in a separate browser profile or private window. Each token lasts two hours from issuance. If a token expires, generate a fresh one and sign in again. Keep both tokens and the sign-in steps off-screen. [Demo account instructions](deployment.md#use-the-demo-accounts-for-the-screencast)

  ```sh
  node "$HOME/.local/bin/campushub-demo-token.mts" a
  node "$HOME/.local/bin/campushub-demo-token.mts" b
  ```

- [ ] **Check the room and booking lists.** Confirm **Lab 12 Demo Room** appears in both sessions and **My Bookings → Refresh bookings** loads for each demo user. Cancel any booking left active by your own rehearsal. Choose a fresh future window, enter the same start and end times in both sessions, and leave **Request booking** ready to click. Start recording with Demo A on screen. [Production room catalog](https://campushub-alpha-rosy.vercel.app/api/v1/resources?type=ROOM)

## 0:00–2:00 · Live app demo

### 0:00–0:23 · Open the live app

**Screen** · Show Demo A on the [public Vercel site](https://campushub-alpha-rosy.vercel.app). Keep the address bar visible, then point to **Lab 12 Demo Room** and the prepared time window.

**Say**

> This is CampusHub, a web app for reserving campus rooms, labs, and equipment. This is the live site on Vercel. It sends requests to the Express API on Render, and the API stores bookings in MongoDB Atlas. I’ll use this study room for the demo.

### 0:23–0:56 · Create the first booking

**Screen** · In Demo A, show the start and end times, then click **Request booking**. Wait for the success message. Scroll to **My Bookings** and show the room, times, and **Pending** status.

**Say**

> I’m signed in as Demo A. I’ve selected the room and entered a time window. When I click Request booking, the API creates a pending reservation. The form shows a success message. Here in My Bookings, I can see the room, the time I chose, and the Pending status.

### 0:56–1:25 · Trigger the conflict

**Screen** · Switch to Demo B. Show that the room and time window match Demo A's booking. Click **Request booking** and let the conflict alert stay visible.

**Say**

> Now I’m signed in as Demo B in a separate browser session. I’ll request the same room for the same time. The API returns a four-oh-nine conflict, and the form tells me the room is already booked. The message explains why the request failed.

### 1:25–2:00 · Check both booking lists

**Screen** · In Demo B, click **Refresh bookings** under **My Bookings** and show that the requested slot is absent. Return to Demo A, show the active reservation, and click **Cancel Reservation** for that booking. Show it disappear from the list.

**Say**

> After I refresh Demo B’s bookings, there is still no booking for that slot. Refreshing checks the bookings again with the server. Demo A can still see the original reservation. I’ll cancel it from Demo A’s list to free the room again. This shows the difference between the successful request and the rejected one.

## 2:00–4:00 · Agent steering demo

### 2:00–2:27 · Show the context file

**Screen** · Switch to the IDE. Open `.cursorrules` and highlight the line that points to `AGENTS.md`.

**Say**

> This is the Cursor rules file. It points the agent to our shared rules in AGENTS dot M D. It also tells the agent to start with the backend source and read more files only when the task needs them.

### 2:27–2:54 · Show the architecture rules

**Screen** · Open `AGENTS.md` at **Backend architecture**. Point to the route, controller, and service rules in order.

**Say**

> In the shared rules, routes connect requests to controllers. Controllers validate inputs and build responses. Services handle booking rules and talk to the database through models. These boundaries give the agent a clear place to make a change and give me a clear place to review it.

### 2:54–3:27 · Explain the recorded challenge

**Screen** · Open `docs/lab4-steering-log.md`. Point to **Incident 1**, then **Incident 2**, so the two issues are visible while you describe them.

**Say**

> The Lab Four log shows why these checks matter. The agent guessed the MongoDB executable path, and the startup command failed. Listing the extracted files revealed the real path. The log also records an old Mongoose update option that caused runtime warnings even though the tests passed.

### 3:27–4:00 · Explain the steering and verification

**Screen** · Highlight the recorded review prompt in the log. Then open `src/services/reservation.service.ts` and point to the transaction and the resource update before the overlap check.

**Say**

> The recorded review prompt came after the fixes. It asked for evidence from the file listing and for the transaction and validation options to stay intact. Here, the resource update makes competing requests write to the same database record. The concurrency test expected one successful booking and seven conflicts.

## 4:00–5:00 · CI/CD and tests

### 4:00–4:17 · Show passing GitHub Actions

**Screen** · Open the [passing GitHub Actions run](https://github.com/echoyanxx/campushub-backend/actions/runs/48855165361). Point to **Backend checks** and **Dependency security**, then switch to the terminal.

**Say**

> This is the passing GitHub Actions run for the deployed revision. The backend job checked lint, types, the build, and Jest. The dependency security job passed too.

### 4:17–4:45 · Run the local test suites

**Screen** · From the repository root, run `npm test`. Let the terminal output scroll through Jest, the client unit tests, and Playwright.

**Say**

> Here I’m running npm test from the repository root. It runs the backend tests with coverage, the client unit tests, and the browser tests in Chromium, Firefox, and WebKit. The browser tests start a temporary MongoDB replica set and load their own test data.

### 4:45–5:00 · Close with the verified results

**Screen** · Show the latest coverage or test summary. If this run is still finishing, keep its terminal visible and refer to the verified audit figures. Stop the recording at 5:00.

**Say**

> The verified audit recorded one hundred seventy-seven passing tests and eighty-nine percent backend statement coverage. The README links the live system and explains how to run it locally.

[Prompt trajectory report](prompt-trajectory-report.md) · [Test and CI evidence](lab12-system-audit.md#test-and-ci-evidence) · [Hosted verification](lab12-system-audit.md#hosted-verification)
