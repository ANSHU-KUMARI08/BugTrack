# BugTrack

BugTrack helps developers reproduce issues, prioritize work and track fixes. Each account sees reports it created and issues currently assigned to it.

![Six sample reports with status totals, priorities and assignments](docs/dashboard.jpg)

[Sign-in and registration](docs/welcome.jpg) · [My profile](docs/profile.jpg) · [Mobile dashboard](docs/mobile.jpg) · [Assignee view](docs/issue.jpg)

Open the avatar in the top-right corner to update your private display name, role and bio, review your reported and assigned issue counts, or sign out. The role is descriptive and grants no permissions. Your sign-in email stays fixed so assignments remain consistent.

## Live Demo

[Visit BugTrack](https://bug-track-roan.vercel.app/)

- Frontend hosted on Vercel
- Backend hosted on Render
- Database hosted on MongoDB Atlas

## Features

- **User Authentication** – Secure registration and login using JWT and bcrypt.
- **User Profiles** – Customize display name, professional role and bio.
- **Issue Management** – Create, view, edit and delete bug reports.
- **Issue Assignment** – Assign issues to registered users through email addresses.
- **Status Tracking** – Track issues across Open, In Progress and Resolved stages.
- **Priority Management** – Categorize issues by High, Medium and Low priority.
- **Dashboard** – View issue counts and status summaries.
- **Search and Filtering** – Find issues by title, priority, status and assignment.
- **Activity History** – Track changes made to individual issues.
- **Access Control** – Restrict issue visibility to reporters and assigned users.
- **Conflict Detection** – Prevent outdated edits from overwriting newer changes.
- **Responsive Design** – Support desktop and mobile screen sizes.

## Tech Stack

| Category | Technologies |
|----------|-------------|
| Frontend | React.js, Vite, Tailwind CSS, CSS3 |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JSON Web Tokens (JWT), bcrypt |
| API Communication | Axios, REST APIs |
| Icons | Lucide React |
| Testing | Node.js Test Runner, Supertest, MongoDB Memory Server |
| Version Control | Git, GitHub |
| Deployment | Vercel, Render |
| AI Development Tools | Code0 VS Code Extension, Codex |

## Try the demo

Use Node.js 22.18 or newer in the 22.x line and npm. From a fresh checkout, run

```sh
npm ci
npm run demo
```

Open [the local demo](http://127.0.0.1:4189), select **Already registered? Sign in** and use `alex@example.org` or `sam@example.org` with the sample password `DemoOnly123`. The demo builds the React client, starts a temporary MongoDB instance and loads six fictional reports. It ignores your Atlas configuration. The first run needs internet access for the MongoDB binary.

1. As Alex, filter by **High** and search for **checkout**. Open the result to see Sam's assignment.
2. In a private browser window, sign in as Sam. Select **Assigned to me** and move the checkout issue to **In progress**.
3. Refresh Alex's dashboard to see the new status and activity. Stop the demo with Ctrl+C. Restarting resets the sample data.

## Development setup

For live reloading and an initially empty tracker, run these commands in the project root.

```sh
npm ci
npm run dev
```

Wait for "API ready" and open the local URL printed by Vite. The first run downloads a MongoDB binary and requires internet access. With no configuration, MongoDB runs temporarily. **Stopping or restarting the API clears all demo data**, including accounts. Use test credentials only.

For persistent storage, copy .env.example to .env. Set MONGODB_URI to a MongoDB connection string including the database name and JWT_SECRET to a random secret of at least 32 characters. Generate one locally with `node -p "require('crypto').randomBytes(32).toString('hex')"`. For Atlas, grant your database user access to the application database and allow your machine's IP address. Restart the API. Keep .env private.

## Walkthrough

1. Create an account. Report a high priority issue titled “Checkout button clipped” with the viewport size in the description.
2. Open the issue, change its status to In progress, then save. Select In progress on the dashboard and search for “checkout”.
3. Choose High in the priority bar. Counts reflect the current status and search, so you can compare priorities without clearing your selection. Choose Low to hide the high priority issue, then Clear filters to restore the full list.
4. Mark it Resolved. Switch to Resolved to see the issue and its activity history. Sign out and sign in to check persistence while the API is running.
5. Delete the test report and check the dashboard counts.

## Assign an issue

Use two test accounts in separate browser sessions. As the reporter, open a report, enter the second account's registered email and save. Refresh the second dashboard and select **Assigned to me**. Change the status and refresh the reporter's dashboard to see the update.

The reporter controls the title, description, priority, assignment and deletion. The assignee can read the full report and activity and change status. Clear the email to unassign or replace it to transfer access. The previous assignee loses API access immediately, but previously loaded content may remain on screen until refresh. Assignment sends no email. Verify the intended account with your teammate before sharing because registration does not verify email ownership.

## How it works

React renders the dashboard and issue dialog. Tailwind CSS handles layout and responsive utilities. Axios sends requests to /api through Vite's development proxy. Express listens on loopback port 3001. Mongoose stores users and issues in MongoDB.

- POST /api/register and /api/login return an eight-hour JWT. Passwords are hashed with bcrypt.
- GET and POST /api/issues list or create reports. PATCH and DELETE /api/issues/:id edit or remove one.
- The API identifies the caller from the signed token, resolves the assignee by email and checks reporter and assignee IDs on each request. The browser stores the token in session storage.

## Verification

To check concurrent edits, open the same test issue in two tabs. Save a status change in the first tab. In the second tab, try deleting the old version. The dashboard should report a conflict and leave the issue intact. Choose **Discard changes and reload** to see the saved status. Copy any unsaved draft text before discarding. The dashboard sends the quoted issue version (`__v`) in `If-Match` for edits and deletes. DELETE requires this header (428 if missing, 409 if stale).

Run `npm test` for Node test runner and Supertest integration tests with a separate temporary MongoDB instance. Run `npm run build` to compile the client into client/dist. The Express process serves the API only.

## Limits and assessment notes

The application currently supports individual assignments
without team directories or password reset.

Search and issue counts operate on the downloaded issue list.
Activity records field changes without timestamps.

The application uses Render's free hosting tier, so the first
request after inactivity may take longer than usual.

Future improvements include authentication rate limiting,
password recovery and team collaboration features.

## AI development experience

Codex assisted with implementation and testing. One Code0 Chat session in VS Code (via OpenRouter) covered three tasks using a short description of BugTrack's behavior. Code0 provided advice. The changes were implemented separately and checked against a temporary MongoDB database.

| Task | Code0 recommendation | Verification and outcome |
| --- | --- | --- |
| Validate issue updates | Require at least one editable field and reject unknown keys. | An empty PATCH initially returned 200. A small allowlist in server/app.js now rejects empty, unknown and mixed updates with 400. Valid title edits still succeed. |
| Test partial writes | Send a valid title and an unrelated field together, then check storage. | The Supertest regression in server/app.test.js reads the report back and compares the entire document with the original, including its version and history. No partial change persisted. |
| Improve title feedback | Trim titles and link an accessible error to the input. | A browser check confirmed that a spaces-only title kept the dialog open, focused Title and displayed an alert. Correcting the title saved one issue. API tests also confirmed trimming and rejection of blank titles. |
