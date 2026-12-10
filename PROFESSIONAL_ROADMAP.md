# Making Quizmania production-ready

## 1. Trust and security (highest priority)
* **Grade on the server.** Students currently receive `correctAnswer` with each quiz and quiz passwords are compared in the browser. Move quiz unlock and scoring to Cloud Functions; send questions without answers.
* **Lock the server down:** run it on HTTPS only, keep secrets in the host's secret manager, add Firebase App Check.
* **Role changes** only through an admin-only Cloud Function with an audit log.

## 2. Product features users will expect
* Classes / cohorts so a lecturer assigns quizzes to a roster instead of sharing a code.
* Question types beyond MCQ (multi-select, short answer, image-based) and a question editor with preview.
* Quiz scheduling, reminders and email/notification digests.
* Printable / PDF result reports and a proper gradebook export.
* Accessibility: full keyboard focus trap in dialogs, screen-reader audit (WCAG 2.2 AA), captions for any media.
* Multi-language UI and time-zone-aware deadlines.
* Profile page, password change, account deletion and data export.

## 3. Quality and operations
* Unit tests for scoring, SM-2 and CSV export; component tests; a few Playwright end-to-end tests.
* CI on every push: lint, test, build, deploy preview.
* Error monitoring (e.g. Sentry) and basic analytics (privacy-respecting).
* Firestore indexes and pagination for large result sets; backups.
* Staging and production Firebase projects.

## 4. Legal and trust pages
Privacy policy, terms of use, cookie/consent notice if you add analytics, a contact/support page, and a data-retention policy for student results.
