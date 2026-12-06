import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";

import { xlsxSheets } from "@/features/investments/pick-xlsx";
import type { AskAttachment } from "@/lib/ask/gemini";

export type Picked =
  | { kind: "media"; attachment: AskAttachment }
  | { kind: "xlsx"; name: string; sheets: string[][][] };

const MAX_BYTES = 15 * 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export async function pickPhoto(): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.6 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) return null;
  return {
    kind: "media",
    attachment: { mimeType: asset.mimeType ?? "image/jpeg", base64: asset.base64, name: asset.fileName ?? "Photo" },
  };
}

/** Photos, PDFs and Excel reports from Files; Excel stays on the phone and goes through the importer. */
export async function pickFile(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      "image/*",
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/octet-stream",
    ],
    copyToCacheDirectory: true,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const bytes = asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : await new File(asset.uri).bytes();
  if (/\.xlsx$/i.test(asset.name)) return { kind: "xlsx", name: asset.name, sheets: xlsxSheets(bytes) };
  if (bytes.length > MAX_BYTES) throw new Error("That file is over 15 MB.");
  const mimeType = asset.mimeType ?? (/\.pdf$/i.test(asset.name) ? "application/pdf" : "image/jpeg");
  return { kind: "media", attachment: { mimeType, base64: toBase64(bytes), name: asset.name } };
}
