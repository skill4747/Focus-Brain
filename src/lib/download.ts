/** Save generated content as a file in the browser. */
export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Write a simple table to an .xlsx file (header row in bold). */
export async function downloadXlsx(name: string, header: string[], rows: string[][], wide: string[] = []) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  await writeXlsxFile(
    [header.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((v) => ({ value: v })))],
    { columns: header.map((h) => ({ width: wide.includes(h) ? 60 : 22 })) },
  ).toFile(name);
}
