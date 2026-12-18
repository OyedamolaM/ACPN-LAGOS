import { readSheet } from "read-excel-file/node";

export async function parseMemberWorkbook(buffer: Buffer) {
  if (buffer.length > 2_000_000) throw new Error("Excel file exceeds 2 MB.");
  // Bound expanded ZIP size before XML parsing, including highly compressed workbooks.
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50 && i + 22 + buffer.readUInt16LE(i + 20) === buffer.length) { end = i; break; }
  }
  if (end < 0) throw new Error("Invalid Excel workbook.");
  const entries = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  let expanded = 0;
  if (entries > 1000) throw new Error("Workbook has too many internal files.");
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid Excel archive.");
    expanded += buffer.readUInt32LE(offset + 24);
    if (expanded > 20_000_000) throw new Error("Workbook is too large when expanded. Remove unused sheets and columns.");
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  const sheet = await readSheet(buffer, 1);
  if (sheet.length < 2 || sheet.length > 10001 || sheet.some(row => row.length > 50)) throw new Error("The first sheet must contain a header row and 1–10,000 member rows, with at most 50 columns.");
  const headers = sheet[0].map((value, i) => String(value ?? "").trim() || `Column ${i + 1}`);
  const rows = sheet.slice(1).map(row => headers.map((_, i) => String(row[i] ?? "").trim().slice(0, 500)));
  if (JSON.stringify({ headers, rows }).length > 3_000_000) throw new Error("Member data exceeds the import preview limit. Remove unrelated columns or split the workbook.");
  return { headers, rows };
}
