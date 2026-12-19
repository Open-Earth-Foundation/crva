export function downloadFile(content: BlobPart, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function downloadJson(value: unknown, filename: string) {
  downloadFile(JSON.stringify(value, null, 2), filename, "application/json");
}
