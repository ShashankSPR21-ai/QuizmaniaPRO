# Quizmania

AI notes-to-quiz studio: PDF/notes → Bloom-tagged quizzes, instant-feedback practice, SM-2 flashcards, lecturer analytics.

## Run
```bash
npm install
cp .env.example .env      # fill in values (see FIREBASE_SETUP.md)
npm run dev:all           # web on :5173 + mail/AI server on :5000
```
`npm run dev` starts only the web app; the server is needed for sign-up confirmation emails (sent from your Gmail) and for the AI proxy. On Vercel there is no separate server: the `api/` folder runs as serverless functions. See **VERCEL_DEPLOY.md**.

## Roles
* **Student** – take lecture quizzes with a code, practise from own notes, review flashcards, see own results.
* **Lecturer** – generate & publish quizzes with rules, see live analytics, export CSV.

See **FIREBASE_SETUP.md** for the Firebase console steps and `firestore.rules`.


## Multi-page layout (v2)

The app now uses React Router (`react-router-dom`), so every feature has its own page.

- `/` landing page, `/login` sign in / register (`?role=lecturer&mode=register` pre-selects the form)
- Student: `/student`, `/student/find`, `/student/quiz`, `/student/practice`, `/student/flashcards`, `/student/results`, `/student/tutor`
- Lecturer: `/lecturer`, `/lecturer/create`, `/lecturer/questions`, `/lecturer/publish`, `/lecturer/analytics`, `/lecturer/results`

Theme tokens live in `src/styles/tokens.css`, animations and shared page styles in `src/styles/extras.css`.
`public/_redirects` and `vercel.json` make refreshes on deep links work on Netlify/Vercel.

## QuizMania 2.0 additions

This update adds:
- Student performance overview with score trends, pass rate and weak-topic summaries.
- Automatic mistake notebook based on submitted quiz answers.
- Lecturer-owned question bank with the ability to add saved questions to the selected quiz.
- Lecturer-published class leaderboard snapshots and a student leaderboard page.
- A Firestore-backed personal study planner.
- Admin control centre for lecturer approval and account overview.
- Modern Classic navy/teal styling, refined cards, focus states, subtle motion and mobile layouts.
- Restricted public role assignment: public sign-up can create student profiles only; lecturer accounts require admin approval.
- AI requests now require the server proxy; do not expose Gemini keys in Vite client variables.

### Important setup after updating

1. Publish the updated `firestore.rules` in Firebase Console.
2. Bootstrap the first admin manually by creating `users/{AUTH_UID}` with `uid`, `name`, `email`, `role: "admin"`, and `emailVerified: true`. See `FIREBASE_SETUP.md`.
3. Configure `GEMINI_API_KEY` on the Node server and `VITE_API_BASE_URL` in the frontend environment.
4. Install dependencies with `npm ci`, then run `npm run dev:all` for local development.
5. See `FIREBASE_SETUP.md` for the answer-key limitations that still require a trusted Admin SDK backend before high-stakes production use.

## Latest update: UI refresh, fixes and hardening

See **CHANGES.md** for the full list and **PROFESSIONAL_ROADMAP.md** for what to build next.

Things you must do after pulling this update:

1. **Publish the new `firestore.rules`.** Messages (`threads`) and Feedback (`feedback`) had no rules before, so they were silently denied.
2. **Add the new server settings** from `.env.example`. The AI endpoint now answers signed-in users only: it verifies the Firebase token using `FIREBASE_WEB_API_KEY` (defaults to `VITE_FIREBASE_API_KEY`). Behind a proxy such as Render/Railway also set `TRUST_PROXY=1`.
3. **Rotate any keys that were ever stored in a shared `.env`** (Gemini key, Gmail app password, Firebase service account).
