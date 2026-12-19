import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { strFromU8, unzipSync } from "fflate";

import { parseCsv } from "@/lib/csv/csv";
import { readXlsxRows } from "@/lib/investments/xlsx";

export interface PickedReports {
  books: string[][][][];
  names: string[];
  failed: { name: string; message: string }[];
}

type ReportAsset = Pick<DocumentPicker.DocumentPickerAsset, "name" | "uri" | "file">;

async function readAssetBytes(asset: ReportAsset): Promise<Uint8Array> {
  const uri = asset.uri;
  try {
    if (asset.file) return new Uint8Array(await asset.file.arrayBuffer());
  } catch {
    // Fall through to the native file APIs below.
  }
  const uris = [uri];
  try {
    uris.push(decodeURIComponent(uri));
  } catch {
    // A provider can return an unescaped percent sign in a filename.
  }
  for (const value of new Set(uris)) {
    try {
      const bytes = await new File(value).bytes();
      if (bytes.length > 0) return bytes;
    } catch {
      // Try the next way to read the picked file.
    }
  }
  try {
    const response = await fetch(uri);
    if (response.ok) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 0) return bytes;
    }
  } catch {
    // Report the common error below.
  }
  throw new Error("The file could not be opened. Copy it into Files on this phone and try again.");
}

export async function readReportFiles(
  files: ReportAsset[],
): Promise<PickedReports> {
  const picked: PickedReports = { books: [], names: [], failed: [] };
  for (const asset of files) {
    try {
      picked.books.push(reportSheets(await readAssetBytes(asset), asset.name));
      picked.names.push(asset.name);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not read this file.";
      picked.failed.push({ name: asset.name, message });
    }
  }
  return picked;
}

export function reportReadError(picked: PickedReports): string | null {
  const count = picked.failed.length;
  if (!count) return null;
  if (!picked.books.length) return "Couldn’t open the reports. Choose an Excel or CSV file.";
  return count === 1 ? "One report couldn’t be opened." : `${count} reports couldn’t be opened.`;
}

/** Picks one or more .xlsx files and returns each workbook as sheets of string rows; null when cancelled. */
export async function pickXlsxWorkbooks(): Promise<PickedReports | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
    multiple: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  return readReportFiles(result.assets);
}

/** A workbook's sheets as rows of strings. */
export function xlsxSheets(bytes: Uint8Array): string[][][] {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    if (bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)
      throw new Error("This is an old .xls file. Export it as .xlsx and try again.");
    throw new Error("This is not a valid Excel workbook.");
  }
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
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return xlsxSheets(bytes);
  throw new Error("Share an Excel or CSV bond report.");
}
