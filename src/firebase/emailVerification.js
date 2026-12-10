import { sendEmailVerification } from "firebase/auth";
import { auth } from "./config";

export async function sendFirebaseVerificationEmail(user = auth.currentUser) {
  const targetUser = user || auth.currentUser;
  if (!targetUser) {
    throw new Error("Please sign in first before sending a confirmation email.");
  }

  if (targetUser.emailVerified) {
    return { alreadyVerified: true };
  }

  const actionCodeSettings = {
    url: `${window.location.origin}/confirm-email`,
    handleCodeInApp: false,
  };

  await sendEmailVerification(targetUser, actionCodeSettings);
  return { alreadyVerified: false };
}

export async function refreshAndCheckEmailVerified(user = auth.currentUser) {
  const targetUser = user || auth.currentUser;
  if (!targetUser) return false;

  await targetUser.reload();
  return Boolean(auth.currentUser?.emailVerified);
}