
import React, { useState } from "react";
import {
  FileUp,
  Sparkles,
  FileText,
  AlertCircle,
  Loader2,
  RefreshCw,
  Wand2,
  TriangleAlert,
  X,
  ScanText,
} from "lucide-react";

import { extractFileText, isSupportedFile, unsupportedMessage, SUPPORTED_ACCEPT } from "../utils/fileExtractor";
import { generateQuizFromNotes } from "../utils/aiService";
import { useToast } from "./ui/Toast";
import styles from "./NotesStudio.module.css";

const QUESTION_PRESETS = [5, 10, 15, 20];

const MAX_PDF_MB = 50;
const MAX_PDF_PAGES = 500;
const MAX_QUESTIONS = 40;

export default function NotesStudio({ role, onDeckCreated }) {
  const { notify } = useToast();

  const [title, setTitle] = useState("");
  const [notesText, setNotesText] = useState("");
  const [pdfFile, setPdfFile] = useState(null);

  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState("");

  const [questionCount, setQuestionCount] = useState(8);

  const [bloomMix, setBloomMix] = useState(
    "Balanced (Remember, Understand, Apply, Analyze)"
  );

  const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [status, setStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [fallbackNote, setFallbackNote] = useState("");

  const [extractionInfo, setExtractionInfo] = useState(null);

  /**
   * Extract PDF and update progress.
   */
  const readPdf = async (
    file,
    from = startPage,
    to = endPage
  ) => {
    setErrorMsg("");
    setFallbackNote("");
    setReading(true);
    setStatus("Preparing file...");

    try {
      const result = await extractFileText(
        file,
        Number(from) || 1,
        to ? Number(to) : null,
        {
          enableOCR: true,

          onProgress: (current, total, message) => {
            if (total > 0) {
              setStatus(
                `${message}: ${current}/${total} pages`
              );
            } else {
              setStatus(message);
            }
          },
        }
      );

      setNotesText(result.extractedText);

      setExtractionInfo({
        totalPages: result.totalPages,
        extractedPages: result.extractedPages,
        ocrPages: result.ocrPages,
      });

      setStatus(
        `Extracted ${result.extractedPages} pages successfully`
      );

      notify(
        result.ocrPages > 0
          ? `PDF extracted. OCR processed ${result.ocrPages} pages.`
          : "Text extracted successfully.",
        "success"
      );
    } catch (err) {
      setNotesText("");
      setExtractionInfo(null);
      setStatus("");

      setErrorMsg(
        err.message ||
          "Could not extract text from this file."
      );
    } finally {
      setReading(false);
    }
  };

  /**
   * Validate and accept uploaded PDF.
   */
  const acceptFile = async (file) => {
    if (!file) return;

    setErrorMsg("");
    setFallbackNote("");

    if (!isSupportedFile(file)) {
      setErrorMsg(unsupportedMessage(file));
      return;
    }

    const maxBytes = MAX_PDF_MB * 1024 * 1024;

    if (file.size > maxBytes) {
      setErrorMsg(
        `This PDF exceeds ${MAX_PDF_MB} MB. Please compress it or split it into smaller files.`
      );
      return;
    }

    setPdfFile(file);
    setExtractionInfo(null);

    if (!title.trim()) {
      setTitle(file.name.replace(/\.(pdf|docx|txt)$/i, ""));
    }

    await readPdf(file);
  };

  /**
   * Generate the quiz with one AI request for the complete set of notes.
   * This avoids the slow sequence of multiple requests and pauses.
   */
  const handleGenerate = async () => {
    if (!notesText.trim()) {
      setErrorMsg("Please upload a PDF/Word file or enter study notes.");
      return;
    }

    const cleanTitle =
      title.trim() ||
      (pdfFile
        ? pdfFile.name.replace(/\.(pdf|docx|txt)$/i, "")
        : "Lecture Quiz");

    const safeCount = Math.min(
      MAX_QUESTIONS,
      Math.max(1, Number(questionCount) || 8)
    );

    setTitle(cleanTitle);
    setQuestionCount(safeCount);
    setLoading(true);
    setErrorMsg("");
    setFallbackNote("");
    setStatus("Generating quiz from complete notes...");

    try {
      const generated = await generateQuizFromNotes({
        notesText,
        title: cleanTitle,
        questionCount: safeCount,
        bloomMix,
      });

      const finalQuestions = (
        Array.isArray(generated.questions) ? generated.questions : []
      )
        .slice(0, safeCount)
        .map((question, index) => ({
          ...question,
          id: `q-${Date.now()}-${index}`,
        }));

      if (finalQuestions.length === 0) {
        throw new Error(
          "No questions were generated. Please try again."
        );
      }

      const uniqueSummary = [
        ...new Set(
          (Array.isArray(generated.summary) ? generated.summary : [])
            .map((item) => String(item).trim())
            .filter(Boolean)
        ),
      ].slice(0, 8);

      onDeckCreated({
        id: `deck-${Date.now()}`,
        title: cleanTitle,
        creatorRole: role,
        createdAt: new Date().toISOString(),
        summary: uniqueSummary,
        questions: finalQuestions,
      });

      setStatus("Quiz generated successfully");

      if (generated.isFallback) {
        const reason = generated.fallbackReason ? ` Reason: ${generated.fallbackReason}` : "";
        setFallbackNote(
          `The AI service was unavailable, so basic fallback questions were created. Please review them before publishing.${reason}`
        );

        notify(
          `Quiz created with fallback questions.${reason}`,
          "warning",
          12000
        );
      } else if (generated.notesTruncated) {
        notify(
          `Generated ${finalQuestions.length} questions. Your notes were very long, so pages were sampled evenly. Pick a page range for full coverage.`,
          "info",
          9000
        );
      } else {
        notify(
          `Successfully generated ${finalQuestions.length} questions from your notes.`,
          "success",
          6000
        );
      }
    } catch (err) {
      setStatus("");
      setErrorMsg(
        err.message ||
          "Quiz generation failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const removePdf = () => {
    setPdfFile(null);
    setNotesText("");
    setExtractionInfo(null);
    setStatus("");
    setErrorMsg("");
    setFallbackNote("");
  };

  const heading =
    role === "lecturer"
      ? "Lecture Quiz Generator"
      : "Practice Quiz Generator";

  return (
    <div className="card">
      <div
        className="cardHead"
        style={{ marginBottom: "0.4rem" }}
      >
        <div>
          <div className="cardTitle">
            <span className="iconBubble">
              <Wand2 size={18} />
            </span>
            {heading}
          </div>

          <p className="cardSub">
            Upload lecture PDFs, Word files or paste notes to generate
            multiple-choice questions using AI.
          </p>
        </div>

        {status && (
          <span className="badge brand">
            {(reading || loading) && (
              <Loader2 size={12} className="spin" />
            )}
            {status}
          </span>
        )}
      </div>

      <div className={styles.studio}>
        {errorMsg && (
          <div className="alert error">
            <AlertCircle size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        {fallbackNote && (
          <div className="alert warning">
            <TriangleAlert size={18} />
            <span>{fallbackNote}</span>
          </div>
        )}

        <label
          className={`${styles.dropzone} ${
            dragOver ? styles.dropzoneActive : ""
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            acceptFile(e.dataTransfer.files?.[0]);
          }}
        >
          <input
            type="file"
            accept={SUPPORTED_ACCEPT}
            hidden
            disabled={reading || loading}
            onChange={(e) => {
              acceptFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <FileUp
            size={30}
            color="var(--brand-primary)"
          />

          <div style={{ fontWeight: 700 }}>
            {pdfFile
              ? `Loaded: ${pdfFile.name}`
              : "Tap to choose a PDF, Word (.docx) or text file"}
          </div>

          <small style={{ color: "var(--text-muted)" }}>
            PDF, Word (.docx) or .txt · up to {MAX_PDF_MB} MB · PDFs up to{" "}
            {MAX_PDF_PAGES} pages · OCR for scanned PDFs
          </small>
        </label>

        {extractionInfo && (
          <div className="alert">
            <ScanText size={18} />

            <span>
              Extracted {extractionInfo.extractedPages} pages
              from a {extractionInfo.totalPages}-page PDF.
              {extractionInfo.ocrPages > 0 &&
                ` OCR was used on ${extractionInfo.ocrPages} pages.`}
              {" "}All extracted text will be sent together for quiz generation.
            </span>
          </div>
        )}

        <div className={styles.gridRow}>
          <label className={styles.field}>
            Quiz Title

            <input
              placeholder="Enter lecture or quiz title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            Start Page

            <input
              type="number"
              min="1"
              max={MAX_PDF_PAGES}
              value={startPage}
              onChange={(e) => setStartPage(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            End Page

            <input
              type="number"
              min="1"
              placeholder="All"
              value={endPage}
              onChange={(e) => setEndPage(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            Question Count

            <input
              type="number"
              min="1"
              max={MAX_QUESTIONS}
              value={questionCount}
              onChange={(e) => setQuestionCount(e.target.value)}
              onBlur={() =>
                setQuestionCount(
                  Math.min(
                    MAX_QUESTIONS,
                    Math.max(1, Number(questionCount) || 1)
                  )
                )
              }
            />
          </label>

          <label className={styles.field}>
            Difficulty & Cognitive Mix

            <select
              value={bloomMix}
              onChange={(e) => setBloomMix(e.target.value)}
            >
              <option>
                Balanced (Remember, Understand, Apply, Analyze)
              </option>

              <option>
                Foundational (70% Remember, 30% Understand)
              </option>

              <option>
                Exam Rigor (50% Apply, 50% Analyze)
              </option>
            </select>
          </label>
        </div>

        <div className="rowBetween">
          <div className="row">
            <span
              className="small muted"
              style={{ fontWeight: 600 }}
            >
              Presets:
            </span>

            {QUESTION_PRESETS.map((number) => (
              <button
                key={number}
                type="button"
                className={`chip ${
                  Number(questionCount) === number
                    ? "active"
                    : ""
                }`}
                onClick={() => setQuestionCount(number)}
              >
                {number}
              </button>
            ))}
          </div>

          {pdfFile && (
            <div className="row">
              <button
                type="button"
                className="secondaryBtn btnSm"
                disabled={reading || loading}
                onClick={() =>
                  readPdf(pdfFile, startPage, endPage)
                }
              >
                <RefreshCw
                  size={14}
                  className={reading ? "spin" : ""}
                />
                Re-read pages {startPage || 1}–
                {endPage || "end"}
              </button>

              <button
                type="button"
                className="ghostBtn btnSm"
                disabled={reading || loading}
                onClick={removePdf}
              >
                <X size={14} />
                Remove file
              </button>
            </div>
          )}
        </div>

        <label className={styles.field}>
          <span
            className="row"
            style={{ gap: "0.35rem" }}
          >
            <FileText size={15} />
            Lecture Notes
          </span>

          <textarea
            placeholder="Upload a file above or paste lecture notes here..."
            value={notesText}
            onChange={(e) => {
              setNotesText(e.target.value);
              setExtractionInfo(null);
            }}
            disabled={loading || reading}
          />

          <span className={styles.counter}>
            {notesText.length.toLocaleString()} characters
            {" · "}
            Complete notes are sent in one AI request.
          </span>
        </label>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            className="primaryBtn"
            onClick={handleGenerate}
            disabled={
              loading ||
              reading ||
              !notesText.trim()
            }
          >
            {loading ? (
              <Loader2 size={17} className="spin" />
            ) : (
              <Sparkles size={17} />
            )}

            {loading
              ? "Generating Quiz..."
              : "Generate Quiz"}
          </button>
        </div>
      </div>
    </div>
  );
}
