import { extractPdfText } from "./pdfExtractor";

const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
const isDocx = (f) =>
  f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(f.name || "");
const isTxt = (f) => f.type === "text/plain" || /\.txt$/i.test(f.name || "");

export const SUPPORTED_ACCEPT =
  ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

export function isSupportedFile(file) {
  return Boolean(file) && (isPdf(file) || isDocx(file) || isTxt(file));
}

export function unsupportedMessage(file) {
  if (/\.doc$/i.test(file?.name || "") || file?.type === "application/msword") {
    return "Old .doc files are not supported. In Word choose File > Save As > .docx (or PDF) and upload that.";
  }
  return "Please choose a PDF, Word (.docx) or text (.txt) file.";
}

/** Reads a PDF, Word (.docx) or .txt file and returns the same shape as extractPdfText. */
export async function extractFileText(file, startPage = 1, endPage = null, options = {}) {
  const { onProgress = () => {} } = options;
  if (!file) throw new Error("Please select a file.");

  if (isPdf(file)) return extractPdfText(file, startPage, endPage, options);

  let text = "";
  if (isDocx(file)) {
    onProgress(0, 0, "Reading Word document");
    const buffer = await file.arrayBuffer();
    const mod = await import("mammoth/mammoth.browser.js");
    const mammoth = mod.default || mod;
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    text = result.value || "";
  } else if (isTxt(file)) {
    onProgress(0, 0, "Reading text file");
    text = await file.text();
  } else {
    throw new Error(unsupportedMessage(file));
  }

  text = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("No readable text was found in this file.");

  onProgress(1, 1, "File read");
  return {
    totalPages: 1,
    extractedPages: 1,
    ocrPages: 0,
    pages: [{ pageNumber: 1, text, source: "text" }],
    extractedText: text,
  };
}