import { auth } from "../firebase/config";

// AI requests are routed through the server so provider secrets never enter the browser bundle.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "");

// Active Gemini models (checked against the Gemini API model list). Override with VITE_GEMINI_MODELS.
const MODEL_CANDIDATES = (
  import.meta.env.VITE_GEMINI_MODELS ||
  "gemini-3.5-flash-lite,gemini-3.8-flash"
)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

// The server already retries and falls back across models, so the browser waits long enough for that.
const REQUEST_TIMEOUT_MS = 240000;

// Notes beyond this size are sampled evenly (the server body limit and Gemini latency both suffer otherwise).
const MAX_NOTES_CHARS = 120000;
const MAX_OUTPUT_TOKENS = 32768;

// The server only answers signed-in users, so every request carries the Firebase ID token.
async function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch { /* the server will answer 401 and the UI shows the fallback */ }
  return headers;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const norm = (v) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const text = (v, fallback = "") => {
  const out = String(v ?? "").trim();
  return out || fallback;
};

/**
 * Work out which option the model meant as the correct one.
 * Handles exact text, "B", "B. text", "(b) text" and a single unambiguous partial match.
 * Returns null when it cannot be resolved, so the question is dropped instead of showing a wrong key.
 */
function resolveCorrectAnswer(options, correct) {
  const target = norm(correct);
  if (!target) return null;

  const exact = options.find((o) => norm(o) === target);
  if (exact) return exact;

  const single = target.match(/^(?:option\s+)?\(?([a-f])\)?$/);
  if (single) return options[single[1].charCodeAt(0) - 97] ?? null;

  const lettered = target.match(/^\(?([a-f])[.):]\s+(.+)$/);
  if (lettered) {
    const byText = options.find((o) => norm(o) === lettered[2]);
    if (byText) return byText;
    return options[lettered[1].charCodeAt(0) - 97] ?? null;
  }

  const partial = options.filter((o) => norm(o).includes(target) || target.includes(norm(o)));
  return partial.length === 1 ? partial[0] : null;
}

/** Clean one AI question. Returns null if it cannot be made safe to show to students. */
function finalizeQuestion(q, { title, index, stamp }) {
  if (!q || typeof q !== "object") return null;
  const question = text(q.question);
  if (!question || !Array.isArray(q.options)) return null;

  let options = q.options.map((o) => text(o)).filter(Boolean);
  // drop "A. " style prefixes only when every option carries one
  if (options.length > 1 && options.every((o) => /^[A-Fa-f][.)]\s+/.test(o))) {
    options = options.map((o) => o.replace(/^[A-Fa-f][.)]\s+/, ""));
  }
  options = options.filter((o, i) => options.findIndex((x) => norm(x) === norm(o)) === i).slice(0, 6);
  if (options.length < 2) return null;

  const correctAnswer = resolveCorrectAnswer(options, q.correctAnswer);
  if (!correctAnswer) return null;

  const explanation = text(q.explanation, "This is the answer supported by your notes.");
  return {
    id: `q-${stamp}-${index}`,
    type: "mcq",
    bloomLevel: text(q.bloomLevel, "Understand"),
    topic: text(q.topic, title),
    question,
    options: shuffleArray(options),
    correctAnswer,
    explanation,
    sourceCitation: text(q.sourceCitation, ""),
    flashcardFront: text(q.flashcardFront, question),
    flashcardBack: text(q.flashcardBack, `${correctAnswer}. ${explanation}`),
  };
}

function explainFailure(status, raw, model) {
  const message = String(raw || "");
  if (/GEMINI_API_KEY is not set/i.test(message)) return { fatal: true, message: "The AI server has no GEMINI_API_KEY. Add it to the server's .env file and restart the server." };
  if (status === 401) return { fatal: true, message: "Your sign-in session is missing or expired. Sign in again, then retry." };
  if (status === 403 || /api key not valid|API_KEY_INVALID|permission denied/i.test(message)) return { fatal: true, message: "Gemini rejected the API key. Check GEMINI_API_KEY on the server." };
  if (status === 413) return { fatal: true, message: "The notes are too large to send in one request. Choose a smaller page range." };
  if (status === 429 || /quota|rate limit|too many requests/i.test(message)) return { fatal: false, message: "Gemini rate limit or free quota reached. Wait a minute and try again." };
  if (status === 503 || /high demand|overloaded|unavailable/i.test(message)) return { fatal: false, message: "Gemini is overloaded right now. Try again in a moment." };
  if (status === 404 || /not found|not supported/i.test(message)) return { fatal: false, message: `Model ${model} is not available for this key.` };
  return { fatal: false, message: `${message || `HTTP ${status}`} (${model})` };
}

async function callGeminiWithFallback(contents, generationConfig = undefined, systemInstruction = null, parse = (t) => t) {
  let lastError = "Unknown Gemini API error";

  for (const model of MODEL_CANDIDATES) {
    try {
      const payload = { contents };
      if (systemInstruction) payload.systemInstruction = { parts: [{ text: systemInstruction }] };
      if (generationConfig) payload.generationConfig = generationConfig;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      let res;
      let raw;
      try {
        res = await fetch(`${API_BASE}/api/ai`, {
          method: "POST",
          headers: await authHeaders(),
          body: JSON.stringify({ model, payload }),
          signal: controller.signal,
        });
        raw = await res.text();
      } finally {
        clearTimeout(timeout);
      }

      let data = null;
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = null; }

      // A static host answers /api/ai with index.html (HTTP 200). That is a setup problem, not a model problem.
      if (data === null) {
        const looksLikePage = /^\s*</.test(raw || "");
        throw Object.assign(
          new Error(
            looksLikePage || res.ok
              ? "The AI endpoint returned a web page instead of JSON. Start the API server (npm run dev:all) or set VITE_API_BASE_URL to your deployed server."
              : `AI server error (HTTP ${res.status}).`
          ),
          { fatal: true }
        );
      }

      if (!res.ok) {
        const rawError = data?.error?.message || data?.error || `HTTP ${res.status} on ${model}`;
        const info = explainFailure(res.status, typeof rawError === "string" ? rawError : JSON.stringify(rawError), model);
        lastError = info.message;
        if (info.fatal) throw Object.assign(new Error(info.message), { fatal: true });
        if (res.status === 429) await sleep(1500);
        continue; // try the next model
      }

      if (data?.promptFeedback?.blockReason) {
        throw Object.assign(new Error(`Gemini blocked this request (${data.promptFeedback.blockReason}). Try different notes.`), { fatal: true });
      }

      const candidate = data?.candidates?.[0];
      const reply = candidate?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text)
        .filter(Boolean)
        .join("\n")
        .trim();

      if (!reply) {
        lastError = candidate?.finishReason && candidate.finishReason !== "STOP"
          ? `${model} stopped early (${candidate.finishReason}). Try fewer questions or a smaller page range.`
          : `Empty response returned by ${model}`;
        continue;
      }

      try {
        return parse(reply);
      } catch (parseErr) {
        lastError = parseErr.message; // bad JSON etc.: give the next model a chance
        continue;
      }
    } catch (err) {
      if (err.fatal) throw err;
      lastError = err.name === "AbortError"
        ? `Request to ${model} timed out`
        : (err.message === "Failed to fetch" || err instanceof TypeError)
          ? "Cannot reach the AI server. Is it running, and is this site's address in CLIENT_ORIGIN?"
          : err.message || `Network failure on ${model}`;
    }
  }

  throw new Error(lastError);
}

function parseJsonLoose(raw) {
  const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try { return JSON.parse(cleaned); } catch { /* try to cut out the object below */ }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* fall through */ }
  }
  throw new Error("The AI reply was not valid JSON (it may have been cut off). Try fewer questions.");
}

/** Keep very large notes within a safe size by sampling pages evenly, preserving order. */
function fitNotesToLimit(notes, limit = MAX_NOTES_CHARS) {
  if (notes.length <= limit) return { text: notes, truncated: false };
  const byPage = notes.split(/(?=\[Page \d+\])/).filter(Boolean);
  const pieces = byPage.length > 1 ? byPage : notes.match(/[\s\S]{1,4000}/g) || [notes];
  const avg = notes.length / pieces.length;
  const keep = Math.max(1, Math.floor(limit / avg));
  const step = pieces.length / keep;
  const picked = [];
  for (let i = 0; i < keep; i++) picked.push(pieces[Math.floor(i * step)]);
  return { text: picked.join("\n\n").slice(0, limit), truncated: true };
}

export async function generateQuizFromNotes({
  notesText,
  title,
  questionCount = 6,
  bloomMix = "Balanced (Remember, Understand, Apply, Analyze)",
}) {
  const fullNotes = String(notesText || "").trim();
  const plainLength = fullNotes.replace(/\[Page \d+\]\s*/g, "").trim().length;

  if (plainLength < 25) {
    throw new Error(
      "Not enough readable text found in the notes. Please paste your lecture notes or upload a text-selectable PDF."
    );
  }

  const wanted = Math.max(1, Math.min(Number(questionCount) || 6, 40));
  const { text: cleanNotes, truncated } = fitNotesToLimit(fullNotes);
  const prompt = `
You are Quizmania's academic assessment engine. Carefully read the lecture notes on "${title}" below and generate a high-quality JSON quiz.
Strict Anti-Guessing & Fairness Rules:
- Every question and all 4 options MUST be strictly about the subject matter in the notes ("${title}").
- Randomize the position of the correct answer across options A, B, C, and D. Do NOT place the correct answer first most of the time.
- Make all 4 options roughly similar in length, detail, and phrasing style so the correct answer cannot be identified just because it is longer or more detailed.
- Avoid obvious giveaway phrases like "All of the above" or "None of the above".
- "correctAnswer" MUST match one of the strings in "options" character-for-character. Do not prefix options with letters.
- The notes contain page markers such as [Page 3]. Use them for "sourceCitation" (for example "Page 3"). If there are no markers, name the section.

Return ONLY valid JSON with this exact structure:
{
  "summary": ["4 concise key takeaways from the notes"],
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "bloomLevel": "Remember | Understand | Apply | Analyze",
      "topic": "Specific sub-topic from notes",
      "question": "Clear, well-formed academic question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact matching option string",
      "explanation": "Clear, concise explanation of why this option is correct",
      "sourceCitation": "Page number or section",
      "flashcardFront": "Concise concept or question",
      "flashcardBack": "Concise definition or answer"
    }
  ]
}

Generate exactly ${wanted} questions using Bloom distribution: ${bloomMix}.

LECTURE NOTES:
${cleanNotes}
`;

  try {
    const stamp = Date.now();
    // Parsing and validation happen inside the model loop, so one bad reply moves on to the next model.
    const result = await callGeminiWithFallback(
      [{ parts: [{ text: prompt }] }],
      { responseMimeType: "application/json", maxOutputTokens: MAX_OUTPUT_TOKENS },
      null,
      (reply) => {
        const parsed = parseJsonLoose(reply);
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
        const questions = list
          .map((q, i) => finalizeQuestion(q, { title, index: i, stamp }))
          .filter(Boolean)
          .slice(0, wanted);
        if (questions.length === 0) throw new Error("Gemini returned no usable questions.");
        return {
          summary: (Array.isArray(parsed?.summary) ? parsed.summary : []).map((s) => text(s)).filter(Boolean),
          questions,
        };
      }
    );
    return { ...result, notesTruncated: truncated };
  } catch (err) {
    const fallback = buildTopicSmartFallback(fullNotes, title, questionCount);
    return {
      ...fallback,
      isFallback: true,
      fallbackReason: err.message,
      notesTruncated: truncated,
    };
  }
}

export async function askQuizmaniaAssistant({ userQuery, contextData, role, history = [] }) {
  const systemInstruction = `You are Quizmania AI, the study assistant for the Quizmania platform, a clear, intelligent, and well-organized AI assistant for a ${role || "student"}.

Formatting & Layout Rules:
- Always structure your response cleanly using Markdown headings (###), short paragraphs (2–3 sentences max), and concise bullet points (*). Never output a dense wall of text.
- When explaining a quiz question or why an option is right or wrong, use this clean layout:
  ### Concept Overview
  Brief explanation of the core idea in plain language.

  ### Option Breakdown
  * **Why it fits / doesn't fit:** Clear reasoning tied to the study notes.
  * **Key distinction:** What separates the right concept from distractors.

  ### Quick Takeaway
  One short summary line or guiding check-in question.
- When giving a "hint" on an active question, keep it structured into **Clue**, **What to Check**, and **Try It** without spoiling the final answer.
- For general questions (coding, science, study tips, or notes breakdowns), use crisp headings and bullets tailored to the question.`;

  const contextSection =
    contextData && Object.keys(contextData).length > 0
      ? `\n\nActive Study Context:\n${JSON.stringify(contextData)}`
      : "";

  const fullPrompt = `${contextSection}\n\nUser: ${userQuery}`;

  try {
    const past = history
      .filter((m) => m && m.text)
      .slice(-8)
      .map((m) => ({ role: m.sender === "user" ? "user" : "model", parts: [{ text: String(m.text).slice(0, 2000) }] }));
    while (past.length && past[0].role !== "user") past.shift();
    return await callGeminiWithFallback(
      [...past, { role: "user", parts: [{ text: fullPrompt }] }],
      undefined,
      systemInstruction
    );
  } catch (err) {
    return buildConversationalFallback(userQuery, contextData, err.message);
  }
}

function shortenText(str = "", maxLen = 110) {
  const cleaned = String(str).replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trim()}...`;
}

function buildConversationalFallback(userQuery, contextData, apiReason) {
  const query = String(userQuery || "").trim();
  const lower = query.toLowerCase();

  if (contextData?.question) {
    const wantsHint =
      lower === "hint" ||
      lower.includes("hint") ||
      lower.includes("clue") ||
      lower.includes("socratic");

    if (wantsHint) {
      return (
        `### Clue\nLook closely at **${contextData.topic || "this question"}** in ${contextData.sourceCitation || "your lecture notes"}.\n\n` +
        `### What to Check\n* Compare how each option handles the core mechanism or definition.\n* Rule out choices that contradict your notes.\n\n` +
        `### Try It\nWhich choice best matches that core idea?\n\n` +
        `*(AI offline: ${apiReason})*`
      );
    }

    return (
      `### Concept Overview\n${contextData.explanation || "This matches the concept covered in your study notes."}\n\n` +
      `### Option Breakdown\n* **Correct choice:** **${contextData.correctAnswer}** (${contextData.sourceCitation || "Lecture Notes"}).\n\n` +
      `### Quick Takeaway\nReview why the other options differ from **${contextData.correctAnswer}**.\n\n` +
      `*(AI offline: ${apiReason})*`
    );
  }

  return (
    `### Quizmania AI is temporarily offline\nI couldn't get a live reply for "${query}": ${apiReason}\n\n` +
    `### Next Step\n* Fix the issue above, then send your question again.`
  );
}

function buildTopicSmartFallback(notesText, title, count) {
  const cleanText = notesText.replace(/\[Page \d+\]\s*/g, "").trim();
  const lines = cleanText
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 30 && s.includes(" "));

  const blooms = ["Remember", "Understand", "Apply", "Analyze"];
  const total = Math.max(1, Math.min(Number(count) || 6, 40));
  const stamp = Date.now();

  const questions = Array.from({ length: total }).map((_, idx) => {
    const rawSentence =
      lines[idx % Math.max(1, lines.length)] || `${title} core concept ${idx + 1}`;
    const completeAnswer = shortenText(rawSentence, 120);
    const subjectCue = shortenText(rawSentence.split(":")[0].split(" ").slice(0, 5).join(" "), 45);
    const bloom = blooms[idx % blooms.length];

    const rawDistractors = [];
    for (let k = 1; k <= lines.length && rawDistractors.length < 3; k++) {
      const candidate = shortenText(lines[(idx + k) % lines.length] || "", 120);
      if (candidate && candidate !== completeAnswer && !rawDistractors.includes(candidate)) {
        rawDistractors.push(candidate);
      }
    }
    while (rawDistractors.length < 3) {
      rawDistractors.push(`None of the notes on ${title} support this statement (${rawDistractors.length + 1}).`);
    }

    const draft = {
      type: "mcq",
      bloomLevel: bloom,
      topic: `${title} — Concept ${idx + 1}`,
      question: `Which statement accurately describes ${subjectCue} in ${title}?`,
      options: [completeAnswer, ...rawDistractors],
      correctAnswer: completeAnswer,
      explanation: `From your notes: ${rawSentence}`,
      sourceCitation: `Section ${idx + 1}`,
      flashcardFront: `${title}: ${subjectCue}`,
      flashcardBack: rawSentence,
    };
    return finalizeQuestion(draft, { title, index: idx, stamp }) || { ...draft, id: `q-${stamp}-${idx}` };
  });

  return {
    summary: lines.slice(0, 4).map((s) => shortenText(s, 130)),
    questions,
  };
}