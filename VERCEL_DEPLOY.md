# Deploying Quizmania on Vercel only (Google sign-up confirmation email + AI assistant)

Everything runs on Vercel: the React site **and** the API (`/api/send-confirmation`, `/api/confirm-email`, `/api/ai`, `/api/health`)
as serverless functions from the `api/` folder. No Render, no separate server.

## 0. What you need once
1. **Gmail App Password** (sends the sign-up confirmation emails)
   - Google Account -> Security -> turn on **2-Step Verification**
   - Google Account -> Security -> **App passwords** -> create one named "Quizmania" -> copy the 16 characters.
2. **Firebase service account** (lets the server verify Google sign-ins and record email confirmations)
   - Firebase Console -> Project settings -> **Service accounts** -> **Generate new private key** -> download the JSON.
   - Keep it secret. Never commit it.
3. **Gemini API key** from Google AI Studio.

## 1. Publish the Firestore rules
Publish the updated `firestore.rules` (new accounts now need a server-written `email_confirmations` record).

## 2. Push the project to GitHub, then import it in Vercel
Framework preset: **Vite** (build `npm run build`, output `dist`) - auto-detected.

## 3. Add environment variables (Project -> Settings -> Environment Variables)
| Name | Value |
|---|---|
| `GMAIL_USER` | your full Gmail address (old name `OTP_GMAIL_USER` still works) |
| `GMAIL_APP_PASSWORD` | the 16-character app password (old name `OTP_GMAIL_APP_PASSWORD` still works) |
| `APP_URL` | your site address, e.g. `https://your-project.vercel.app` (used in the email link) |
| `FIREBASE_SERVICE_ACCOUNT` | the **whole** JSON file contents, pasted as one value |
| `GEMINI_API_KEY` | your Gemini key |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | from your Firebase web app config |

Leave `VITE_API_BASE_URL` **empty**. Then **Deploy** (or redeploy after changing variables - they only apply to new deployments).

## 4. Firebase Auth: allow your Vercel domain
Firebase Console -> Authentication -> Settings -> **Authorized domains** -> add `your-project.vercel.app` (needed for Google sign-in).

## 5. Test
- `https://your-project.vercel.app/api/health` -> `{"ok":true}`
- Create Account -> Sign up with Google -> a confirmation email arrives from your Gmail -> click it -> create a password -> sign in later with email + password.
- Use the AI assistant while signed in.

## Local development
```bash
npm install
# create .env with GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_SERVICE_ACCOUNT (required: the server verifies Google sign-ins)
npm run dev:all          # site on :5173, local API on :5000 (Vite proxies /api)
```

## Limits and good-to-know
- **Gmail sending limits**: a personal Gmail account can send roughly 500 emails/day. Plenty for a class project; not for thousands of users.
  Emails come from your own Gmail address and may land in spam the first time - ask testers to check.
- **Request size**: Vercel accepts request bodies up to 4.5 MB by default. AI requests are text only, so this is normally fine;
  very large notes should use a smaller page range.
- **Time limit**: `vercel.json` gives the AI function 60 s. If Gemini is slower, the app shows a "took too long" message instead of crashing.
- Rotate any key that was ever shared or committed (Gmail app password, Gemini key, service account).
