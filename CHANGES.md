# Changes in this update

## Bugs fixed
| Area | Problem | Fix |
|---|---|---|
| Firestore rules | `threads`, `threads/{id}/messages` and `feedback` had no rules, so Messages and Feedback were denied | Added participant-only rules for threads/messages and owner/admin rules for feedback |
| Landing | "Get started" button was navy on navy (invisible) | Dedicated white CTA button |
| Animations | CSS Modules scoped away global `@keyframes` (`pulseDot`, `fadeUp`), so AI "thinking" dots and the timer warning never animated; `classic.css` also disabled most animation with `!important` | Keyframes defined inside each module; old override layer removed |
| Feedback page | Breadcrumb received strings instead of `[link, label]` pairs | Correct crumbs |
| Quiz feedback form | Flags for questions without an `id` used the wrong index | Map first, then filter |
| Flashcards | Next card's answer flashed during the flip-back | Card snaps back without animation after rating |
| AI assistant | Follow-up questions had no history | Chat history is now sent |
| Registration | Auth listener could sign out a new lecturer before the approval request was saved | `qm_registering` guard |
| Dark mode | Chat bubbles and active tabs used the light-blue text colour as a background | Separate `--accent` token |
| Welcome text | "Welcome, Prof." | Honorifics are skipped |
| Docs | README referenced a missing `.env.example` | Added |

## Security / hardening
* `/api/ai` requires a valid Firebase ID token (cached 5 min), has timeouts, JSON error responses and basic security headers.
* `.env` is no longer shipped; `.env.example` added.
* Leaderboards are shown only for quizzes the student has taken.

## UI / UX
* One design-token file (navy + teal, refined dark mode), consolidated from four conflicting stylesheets.
* Grouped sidebar navigation (scrolling tab strip on mobile) replaces the 11-button wrap.
* Calmer navbar (icon buttons with tooltips), hero banners with actions, balanced home layouts, "Recent results" card.
* Subtle motion only: page fade-up, staggered grids, hover lift, animated progress bars and score ring, toast/modal/drawer transitions. Honours `prefers-reduced-motion`.
* In-app confirm dialog instead of `window.confirm`.
* Skip-to-content link, `aria-modal` on dialogs, no theme flash on load, SEO/social meta tags, brand-coloured favicon.

## Removed
* Decorative blobs, shapes and confetti markup; unused assets (`hero.png`, `react.svg`, `vite.svg`, `icons.svg`); `classic.css`/`extras.css` conflicts; "PB Projects-2026" pill; personal-name placeholder; "J.A.R.V.I.S." branding (now "Quizmania AI").

## Added
* Practice decks persist per account on the device.
* `SideNav`, `useConfirm`, `firstNameOf` helpers.

## Admin controls and quiz sharing update

- Added dedicated admin routes for overview, student management, lecturer management, lecturer approval requests, and admin settings.
- Added the automatic lecturer approval setting (`settings/platform/autoApproveLecturers`).
- Added enable/disable account status enforcement through Firestore security rules.
- Added profile removal controls with an explicit warning that Firebase Authentication deletion needs a trusted Admin SDK backend.
- Added lecturer quiz share links and QR codes, plus a login-to-quiz-code redirect for students.
- Kept the existing CSS files, performance page, mistake notebook, leaderboards, and other existing features unchanged.


## Console-error fixes

- Fixed Firestore `accountActive()` rules so legacy user documents without a `status` field are treated as active; disabled accounts remain blocked.
- Updated the default Gemini model fallback list from retired Gemini 2.5 / preview IDs to `gemini-3.5-flash-lite` and `gemini-3.8-flash`.
- Added setup/troubleshooting notes for publishing Firestore rules, checking deck/result ownership fields, running the API server, and distinguishing upstream Gemini 404/503 responses from a missing Express route.
- No existing CSS files or theme styling were changed.


## Maximum quiz attempts

- Added lecturer-configurable maximum attempts (1–50; 0 = unlimited).
- Added student attempt checks and attempt counts on student/lecturer results.
- Added transactional Firestore attempt counters and updated security rules.
- Existing CSS files are unchanged. See `ATTEMPT_LIMIT_SETUP.md` for Firebase deployment steps.


## J.A.R.V.I.S, mobile polish and QR downloads

- Rebranded the in-app AI assistant as **J.A.R.V.I.S** in its welcome message, drawer, chat labels and system instruction.
- Improved sign-in error guidance and allowed same-origin `/api/ai` requests when `VITE_API_BASE_URL` is blank; added a Vite development proxy for the Node API.
- Kept the project's configured Gemini 3.5 Flash Lite / 3.8 Flash fallback order; both remain configurable with `VITE_GEMINI_MODELS`.
- Made the assistant drawer full-screen and safe-area aware on mobile, improved chat scrolling and input sizing, and added global narrow-screen overflow/layout safeguards.
- Added a **Download QR** action for published quizzes, saving the QR image as a PNG when the image provider permits browser download; opens the image as a saveable fallback otherwise.

## Quiz generation + mobile fixes
- AI client detects when `/api/ai` returns a web page (static host / `vite preview`) and says so instead of silently using fallback questions; vercel.json no longer rewrites `/api`.
- Fallback reason is now shown to the user; invalid/cut-off JSON moves on to the next model; answers like "B" or "B. text" are resolved, unresolvable questions are dropped (no more bogus option inserted).
- `[Page N]` markers are kept so source citations are real; very long notes are sampled evenly (120k chars); server body limit 8 MB; server no longer retries after a Gemini timeout.
- PDF reader uses the pdf.js legacy build (works on older phones); Firestore save strips `undefined` fields.
- Mobile: 16px inputs (no iOS zoom), 44px touch targets, sticky scrollable tab strip, safe-area padding, dvh heights, toasts above home bar, Vite exposed on LAN (`host: true`), added `.env.example`.
