// Proper CSV escaping (the old export broke on commas/quotes and was open to spreadsheet formula injection).
function escapeCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // neutralise formulas like =HYPERLINK(...)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadCsv(filename, rows) {
  const csv = "\uFEFF" + rows.map((r) => r.map(escapeCell).join(",")).join("\r\n"); // BOM so Excel reads UTF-8
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
