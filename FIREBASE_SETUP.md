# Firebase changes you need to make

Open the [Firebase console](https://console.firebase.google.com) → project **quizmania-2026**.

## 1. Authentication → Sign-in method
Enable **Email/Password** and **Google**.
Authentication → Settings → **Authorized domains**: make sure `localhost` (and your deployed domain) are listed.

## 2. Firestore Database
Create the database if you haven't (production mode is fine – the rules below control access).

## 3. Publish the new security rules  ← important
Firestore → **Rules** → paste the contents of `firestore.rules` → **Publish**.
(Or run `firebase deploy --only firestore:rules` if you use the Firebase CLI.)

Why: the old app read *entire* `quiz_results` and `decks` collections for everyone, so any student could
download every classmate's marks. The app now queries only what a role may see, and these rules enforce it.

## 4. Data shape (new / changed fields)
| Collection | Change |
|---|---|
| `decks/{id}` | new `ownerUid`, `ownerName`; drafts are now saved too (`published:false`) |
| `quiz_results/{id}` | new `studentUid`, `lecturerUid`, `answers` (per-question choices, used for analytics) |
| `users/{uid}/flashcards/{deckId}` | **new** – `progress` (SM-2 per card), `examDate` |

Queries used (all single-field, so **no composite index is required**):
`decks where ownerUid ==`, `decks where published ==`, `quiz_results where studentUid ==`, `quiz_results where lecturerUid ==`.

## 5. Existing data
* Old decks without `ownerUid` will not show for lecturers. Re-publish them (open the sample/other deck → Publish) or add an `ownerUid` field in the console.
* A stale deck you previously hid with the title hack ("Unit 3: Computer Networks & TCP/IP") can now simply be deleted from the dashboard or the console.
* Old results lacking `studentUid` / `lecturerUid` become unreadable by the rules – add the fields in the console if you need them.

## 6. Secrets – rotate these now
Your `.env` was inside the zip. Treat the following as leaked and regenerate them:
* **Gemini API key** (Google AI Studio → API keys → delete & create a new one)
* **Gmail App Password** (Google Account → Security → App passwords → revoke & create a new one)
* **Firebase service account key**, if one was ever shared (Firebase Console → Project settings → Service accounts → delete the key & generate a new one)

Then put them under the **server-only** names (`GEMINI_API_KEY`, `GMAIL_APP_PASSWORD`, `FIREBASE_SERVICE_ACCOUNT`) – see `.env.example` and **VERCEL_DEPLOY.md**.
Confirmation emails are sent through your Gmail with Nodemailer; confirmations are recorded server-side in the Firestore `email_confirmations` collection (browsers may only read their own record; `firestore.rules` blocks writes).
The Firebase *web* config values are public by design; protect them with the rules above (and optionally API-key restrictions in Google Cloud Console → Credentials).

## 7. Known limits of a client-only design
* Quiz answers and the quiz password are stored in the deck document, so a technical student could read them via dev-tools. The robust fix is a **Cloud Function / server endpoint** that grades submissions and checks passwords.
* Sign-up is Google -> emailed confirmation link -> create password. `firestore.rules` only lets a profile be created after the server has recorded the confirmation, so it cannot be skipped from the browser.
* Lecturer access is now granted through an admin-reviewed request and Firestore rules. The first administrator must be bootstrapped manually as described below.


## QuizMania 2.0 security and admin setup

### Lecturer approval

New lecturer registrations now create a `lecturer_requests/{uid}` record. They do not create a lecturer profile and cannot enter the lecturer portal until an administrator approves the request. Publish the updated `firestore.rules` before testing this flow.

### Bootstrap the first administrator

For the first administrator only, create or update a document in Firestore Console at `users/{FIREBASE_AUTH_UID}` with these fields:

- `uid`: the exact Firebase Authentication UID
- `name`: administrator display name
- `email`: administrator email
- `role`: `admin`
- `otpVerified`: `true`

Do this manually in the trusted Firebase Console. Public registration rules do not allow users to assign themselves `admin` or `lecturer` roles. Once the first admin exists, they can approve lecturer requests in the Admin portal.

### QuizMania 2.0 collections

- `lecturer_requests`: pending lecturer access applications
- `question_bank`: lecturer-owned reusable question records
- `users/{uid}/study_tasks`: private study planner tasks
- `leaderboards`: lecturer-published snapshots containing display names and percentages

Leaderboard snapshots are public to signed-in users. Obtain appropriate consent before publishing student names.

### AI API key

Set `GEMINI_API_KEY` only as a server environment variable. Do not create `VITE_GEMINI_API_KEY`; Vite-prefixed variables are exposed to browser code. Set `VITE_API_BASE_URL` to the deployed server URL.

### Important production limitation

The current quiz document model still includes answer keys in published quiz documents because the existing client-side grading flow depends on them. Firestore rules cannot hide individual fields in a readable document. Before using high-stakes or confidential assessments, migrate answer keys and grading to a trusted authenticated server endpoint or Cloud Function, then publish only question content to students. Do not treat client-side quiz scores as tamper-proof.

## Quizmania account controls and shared quiz links (December 2026 update)

After updating to this version, publish the included `firestore.rules` in Firebase Console → Firestore Database → Rules. The new rules support the `settings/platform` document used by the administrator's **Automatically approve new lecturers** switch and enforce `users/{uid}.status == "disabled"` as an access block. Existing profiles without a `status` field continue to be treated as active. This is important: the rules use a default value of `active` when the field is absent, so older student/lecturer/admin profiles are not accidentally locked out.

### Admin account controls

- The admin pages are available at `/admin`, `/admin/students`, `/admin/lecturers`, `/admin/requests`, and `/admin/settings`.
- Disable/Enable updates the user's Firestore profile status. The included Firestore rules block disabled profiles from using protected application data.
- **Remove** removes the user's Firestore profile. It does not permanently delete the Firebase Authentication identity. Permanent Auth deletion requires a trusted backend using Firebase Admin SDK credentials; never put a service-account key in Vite/browser environment variables. Configure a protected Admin SDK endpoint before treating Remove as permanent account deletion.

### Lecturer sharing

After publishing a quiz, the lecturer's Publish & Rules page shows a share link and QR code. The QR image is generated by the external `api.qrserver.com` image service, so an internet connection is required to display it. The link routes students through Quizmania sign-in and then opens Find Quiz with the published quiz code filled automatically. Existing quiz password protection still applies.

### Existing feature preservation

The update keeps the existing student performance, mistake notebook, leaderboards, quiz history, lecturer analytics, quiz creation, messaging, AI tutor, flashcards, study planner, question bank, and existing dashboards/routes. Existing CSS files and theme tokens were not changed; new controls reuse the current class names and visual components.


## Troubleshooting the December 2026 console errors

### Firestore: `Missing or insufficient permissions` for decks/results

1. Open Firebase Console → Firestore Database → Rules.
2. Replace the rules with the complete `firestore.rules` file included in this ZIP and click **Publish**.
3. Confirm the signed-in account has a `users/{uid}` profile whose `role` is correct. The rules now treat a missing `status` field as `active`; only `status: "disabled"` blocks access.
4. Confirm each lecturer-owned `decks/{deckId}` document has `ownerUid` equal to that lecturer's Firebase Auth UID. Student-visible quizzes must have `published: true`.
5. Results must have `studentUid` equal to the submitting student's UID. For lecturer results, include `lecturerUid` equal to the quiz owner's UID. Older records missing these fields will not appear in the corresponding filtered query.

Do not solve permission errors by allowing all authenticated users to read every deck/result. That would expose private assessment and student-result data.

### AI API: `/api/ai` returns 404 or 503

The Node server in this project already defines `POST /api/ai`. It forwards the request to Gemini and returns Gemini's HTTP status. Therefore a 404 in the browser can be a retired/unavailable Gemini model ID, not a missing Express route. The default model list has been updated to `gemini-3.5-flash-lite` followed by `gemini-3.8-flash`; both can still be subject to account eligibility and provider availability. A 503 generally means temporary provider overload or unavailability; retry later.

For local development:

- Set `VITE_API_BASE_URL=http://localhost:5000` in the frontend `.env`, or leave it blank to use the Vite `/api` development proxy.
- Start both processes with `npm run dev:all`, or start `npm run dev` and `npm run server` in separate terminals.
- Ensure the server `.env` contains `GEMINI_API_KEY` and `FIREBASE_WEB_API_KEY` (or the server can read `VITE_FIREBASE_API_KEY`). Restart the server after changing `.env`.
- Check `http://localhost:5000/api/health`; it should return `{"ok":true}`.
- If `/api/health` works but AI still fails, check the server terminal for the provider response and verify the model is available to the API key in Google AI Studio.

### Other console messages

- React DevTools prompt: informational only.
- React Router future-flag messages: migration warnings, not runtime failures; they do not explain Firestore or AI errors.
- PDF.js `TT: undefined function` / `invalid function id`: PDF font/parser warnings. Test the extracted text and rendered output for the specific PDF; these messages do not by themselves prove the whole PDF feature failed.
