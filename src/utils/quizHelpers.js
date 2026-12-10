export function isPastDeadline(rules) {
  if (!rules?.deadlineAt) return false;
  const ms = new Date(rules.deadlineAt).getTime();
  return !Number.isNaN(ms) && Date.now() > ms;
}

export const LETTERS = ["A", "B", "C", "D", "E", "F"];

export const formatTimer = (sec) =>
  sec == null ? "" : `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

// the answer key must never be sent to the AI while a graded quiz is running
export const stripAnswers = ({ correctAnswer, explanation, flashcardBack, ...safe }) => safe; // eslint-disable-line no-unused-vars

// "Prof. Ananya Rao" -> "Ananya", "Dr Sam Lee" -> "Sam": first name without a leading honorific.
export function firstNameOf(fullName = "") {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  while (parts.length > 1 && /^(prof|professor|dr|mr|mrs|ms|miss|mx|sir)\.?$/i.test(parts[0])) parts.shift();
  return parts[0] || "";
}
