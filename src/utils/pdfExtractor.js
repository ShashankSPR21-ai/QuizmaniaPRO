
// The legacy build runs on older mobile browsers (iOS < 17.4, older Android Chrome).
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const MAX_PAGES_PER_OPERATION = 500;
const MIN_SELECTABLE_TEXT = 40;
const OCR_SCALE = 1.5;

/**
 * Extract text from a PDF.
 *
 * - Supports selectable-text PDFs.
 * - Uses OCR for scanned/image-based pages.
 * - Processes pages sequentially to control memory usage.
 * - Preserves page numbers.
 *
 * @param {File} file
 * @param {number} startPage
 * @param {number|null} endPage
 * @param {object} options
 */
export async function extractPdfText(
  file,
  startPage = 1,
  endPage = null,
  options = {}
) {
  if (!file) {
    throw new Error("Please select a PDF file.");
  }

  if (
    file.type !== "application/pdf" &&
    !/\.pdf$/i.test(file.name || "")
  ) {
    throw new Error("The selected file is not a PDF.");
  }

  const {
    onProgress = () => {},
    enableOCR = true,
  } = options;

  let pdf;
  let ocrWorker;

  try {
    onProgress(0, 0, "Loading PDF");

    const arrayBuffer = await file.arrayBuffer();

    pdf = await pdfjsLib.getDocument({
      data: arrayBuffer,
      isEvalSupported: false,
    }).promise;

    const totalPages = pdf.numPages;
    const firstPage = Math.max(1, Number(startPage) || 1);

    if (firstPage > totalPages) {
      throw new Error(
        `Start page ${firstPage} exceeds the PDF's ${totalPages} pages.`
      );
    }

    const requestedEnd = endPage
      ? Math.min(Number(endPage), totalPages)
      : totalPages;

    if (requestedEnd < firstPage) {
      throw new Error("End page must be greater than or equal to start page.");
    }

    const selectedPageCount = requestedEnd - firstPage + 1;

    if (selectedPageCount > MAX_PAGES_PER_OPERATION) {
      throw new Error(
        `You selected ${selectedPageCount} pages. Process a maximum of ${MAX_PAGES_PER_OPERATION} pages at a time by selecting a smaller page range.`
      );
    }

    const pages = [];
    let ocrPages = 0;

    for (let pageNumber = firstPage; pageNumber <= requestedEnd; pageNumber++) {
      onProgress(
        pageNumber - firstPage + 1,
        selectedPageCount,
        "Extracting selectable text"
      );

      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      let lastY = null;
      const chunks = [];

      for (const item of content.items) {
        const str = item.str?.trim();

        if (!str) continue;

        const currentY = item.transform?.[5];

        if (
          lastY !== null &&
          currentY !== undefined &&
          Math.abs(currentY - lastY) > 6
        ) {
          chunks.push("\n");
        } else if (
          chunks.length > 0 &&
          chunks[chunks.length - 1] !== "\n"
        ) {
          chunks.push(" ");
        }

        chunks.push(str);

        if (currentY !== undefined) {
          lastY = currentY;
        }
      }

      let extractedText = chunks
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{2,}/g, "\n")
        .trim();

      // Scanned pages usually have no selectable text.
      // OCR is loaded only when a page actually needs it.
      if (enableOCR && extractedText.length < MIN_SELECTABLE_TEXT) {
        onProgress(
          pageNumber - firstPage + 1,
          selectedPageCount,
          `Running OCR on page ${pageNumber}`
        );

        if (!ocrWorker) {
          const { createWorker } = await import("tesseract.js");
          ocrWorker = await createWorker("eng");
        }

        const baseViewport = page.getViewport({ scale: 1 });

        const scale = Math.min(
          OCR_SCALE,
          3000 / Math.max(baseViewport.width, baseViewport.height)
        );

        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", {
          willReadFrequently: true,
        });

        if (!context) {
          throw new Error("Could not create the PDF OCR canvas.");
        }

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        await page.render({
          canvasContext: context,
          viewport,
        }).promise;

        const result = await ocrWorker.recognize(canvas);
        const ocrText = result.data.text?.trim() || "";

        if (ocrText.length > extractedText.length) {
          extractedText = ocrText;
        }

        if (ocrText.length > 0) {
          ocrPages++;
        }

        // Release page image memory before processing the next page.
        canvas.width = 0;
        canvas.height = 0;
      }

      if (extractedText.length > 0) {
        pages.push({
          pageNumber,
          text: extractedText,
          source: ocrPages > 0 ? "text-or-ocr" : "text",
        });
      }

      page.cleanup();
    }

    if (pages.length === 0) {
      throw new Error(
        "No readable text was found. Check the PDF quality or try another document."
      );
    }

    const extractedText = pages
      .map(
        (page) => `[Page ${page.pageNumber}]\n${page.text}`
      )
      .join("\n\n");

    onProgress(
      selectedPageCount,
      selectedPageCount,
      "PDF extraction complete"
    );

    return {
      totalPages,
      extractedPages: pages.length,
      ocrPages,
      pages,
      extractedText,
    };
  } catch (error) {
    if (error.message) {
      throw error;
    }

    throw new Error("Unable to read this PDF. Please try another file.");
  } finally {
    if (ocrWorker) {
      await ocrWorker.terminate().catch(() => {});
    }

    if (pdf) {
      await pdf.destroy().catch(() => {});
    }
  }
}
