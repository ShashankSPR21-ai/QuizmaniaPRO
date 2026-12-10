# Quizmania – Maximum Quiz Attempts

## What was added

- Lecturers can set **Maximum Attempts** on the existing Publish & Rules page.
- Values `1` to `50` limit the number of submitted attempts per student. `0` means unlimited.
- Students see attempts used/remaining on the Find Quiz screen (when the quiz requires unlocking), and their result includes the attempt number.
- Lecturers see each student's attempt number in Student Results and the CSV export.
- Submission writes use a Firestore transaction and a per-student/per-quiz counter document in `quiz_attempts`.
- New quiz drafts default to 3 attempts. Existing published quizzes without `rules.maxAttempts` retain their old behaviour: `allowMultipleAttempts: false` means one attempt; otherwise unlimited.
- Existing CSS files were not changed.

## Source files updated

1. `src/components/LecturerDashboard.jsx` – stores the lecturer's attempt-limit setting in the quiz rules.
2. `src/pages/lecturer/PublishRules.jsx` – adds the Maximum Attempts input.
3. `src/components/StudentDashboard.jsx` – checks completed attempts, blocks starting when the limit is reached, and includes attempt metadata in results.
4. `src/App.jsx` – writes results and the `quiz_attempts` counter atomically with a Firestore transaction.
5. `src/pages/student/FindQuiz.jsx` – shows the student's attempt allowance.
6. `src/pages/student/TakeQuiz.jsx` – shows the attempt number and hides Re-attempt when no attempts remain.
7. `src/pages/student/Results.jsx` – adds the attempt column to student result history.
8. `src/pages/student/StudentHome.jsx` – shows the attempt number in recent results.
9. `src/pages/lecturer/StudentResults.jsx` – adds the attempt column to lecturer results.
10. `firestore.rules` – protects the attempt counter and requires the matching result and counter to be written together.

## Firebase changes required

1. Open **Firebase Console → Firestore Database → Rules**.
2. Replace the rules with the complete `firestore.rules` file included in this ZIP.
3. Click **Publish** and wait for deployment to finish.
4. No new collection needs to be created manually. Firestore creates `quiz_attempts` automatically when the first student submits a quiz.
5. No Storage changes or additional Firestore index are expected for this feature.

## Important

- A new result is counted when the student submits it. Merely opening a quiz and leaving without submitting does not consume an attempt.
- The lecturer must click **Publish Quiz** or **Update & Republish** after changing the limit.
- If a lecturer lowers the limit below a student's already completed attempts, that student cannot submit any additional attempts.
- Existing quiz results remain unchanged. New submissions include `attemptNumber` and `maxAttempts`.
- Test with one lecturer account and one student account before using this with a real class.

## Run locally

```bash
npm install
npm run dev:all
```

If `dev:all` is not suitable for your setup, run `npm run dev` and `npm run server` in separate terminals.
