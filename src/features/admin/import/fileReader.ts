import Papa from 'papaparse';

export interface ParsedSheet {
  headers: string[];
  rows: unknown[][];
}

export const ACCEPTED_EXTENSIONS = ['.csv', '.xlsx'];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Read a CSV or XLSX file into headers + data rows (first sheet for XLSX). */
export async function readSpreadsheet(file: File): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_FILE_BYTES) throw new Error('The file is larger than 10 MB. Please split it into smaller files.');

  let matrix: unknown[][];
  if (name.endsWith('.csv')) {
    const text = await file.text();
    const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' });
    if (result.errors.length && !result.data.length) throw new Error(`Could not read the CSV file: ${result.errors[0].message}`);
    matrix = result.data;
  } else if (name.endsWith('.xlsx')) {
    const { default: readXlsxFile } = await import('read-excel-file/browser');
    const sheets = await readXlsxFile(file);
    if (!sheets.length) throw new Error('The workbook contains no sheets.');
    matrix = sheets[0].data as unknown[][];
  } else if (name.endsWith('.xls')) {
    throw new Error('Legacy .xls files are not supported. In Excel choose File → Save As → Excel Workbook (.xlsx) or CSV.');
  } else {
    throw new Error('Unsupported file type. Upload a .xlsx or .csv file.');
  }

  const [headerRow, ...rows] = matrix;
  if (!headerRow || !headerRow.some((h) => String(h ?? '').trim())) throw new Error('The first row must contain column headers.');
  return { headers: headerRow.map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`), rows };
}
