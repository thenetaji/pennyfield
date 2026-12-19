import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { strFromU8, unzipSync } from "fflate";

import { parseCsv } from "@/lib/csv/csv";
import { readXlsxRows } from "@/lib/investments/xlsx";

export interface PickedReports {
  books: string[][][][];
  names: string[];
}

/** Picks one or more .xlsx files and returns each workbook as sheets of string rows; null when cancelled. */
export async function pickXlsxWorkbooks(): Promise<PickedReports | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/octet-stream",
      "text/csv",
      "application/csv",
    ],
    copyToCacheDirectory: true,
    multiple: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const books: string[][][][] = [];
  const names: string[] = [];
  for (const asset of result.assets) {
    const bytes = asset.file
      ? new Uint8Array(await asset.file.arrayBuffer())
      : await new File(asset.uri).bytes();
    books.push(reportSheets(bytes, asset.name));
    names.push(asset.name);
  }
  return { books, names };
}

/** A workbook's sheets as rows of strings. */
export function xlsxSheets(bytes: Uint8Array): string[][][] {
  const entries = unzipSync(bytes, {
    filter: (f) => f.name === "xl/sharedStrings.xml" || f.name.startsWith("xl/worksheets/sheet"),
  });
  const files: Record<string, string> = {};
  for (const [name, data] of Object.entries(entries)) files[name] = strFromU8(data);
  return readXlsxRows(files);
}

/** Reports shared by other apps arrive as XLSX or CSV files. */
export function reportSheets(bytes: Uint8Array, name: string): string[][][] {
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(strFromU8(bytes));
    // The Wint parser uses the provider title to distinguish otherwise similar tables.
    if (/wint/i.test(name) && !rows.slice(0, 2).some((r) => r.some((c) => /wint wealth/i.test(c))))
      rows.unshift(["Wint Wealth"]);
    return [rows];
  }
  if (/\.xlsx$/i.test(name) || /\.xlsm$/i.test(name) ||
      (bytes[0] === 0x50 && bytes[1] === 0x4b)) return xlsxSheets(bytes);
  throw new Error("Share an Excel or CSV bond report.");
}
