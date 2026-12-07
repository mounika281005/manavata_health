import { parseCsv } from "@/lib/location-utils";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function columnNumber(reference: string): number {
  let value = 0;
  for (const letter of reference.toUpperCase()) {
    if (letter < "A" || letter > "Z") break;
    value = value * 26 + letter.charCodeAt(0) - 64;
  }
  return Math.max(0, value - 1);
}

function xmlText(node: Element): string {
  return Array.from(node.getElementsByTagName("t")).map((part) => part.textContent ?? "").join("");
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress Excel files. Save the worksheet as CSV and import that file instead.");
  try {
    const raw = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw" as CompressionFormat));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    throw new Error("This Excel file uses compression this browser cannot read. Save the first worksheet as CSV and import that file instead.");
  }
}

async function unzipTextFiles(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  let endOffset = -1;
  for (let offset = buffer.byteLength - 22; offset >= Math.max(0, buffer.byteLength - 65_557); offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error("This is not a valid .xlsx workbook.");
  const entryCount = view.getUint16(endOffset + 10, true);
  const directoryOffset = view.getUint32(endOffset + 16, true);
  if (entryCount > 1000) throw new Error("This workbook contains too many compressed entries to import safely.");
  const files = new Map<string, string>();
  let expandedBytes = 0;
  let offset = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("The Excel workbook has a damaged ZIP directory.");
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    expandedBytes += uncompressedSize;
    if (expandedBytes > 25 * 1024 * 1024) throw new Error("This Excel file expands beyond the 25 MB import safety limit.");
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, fileNameLength));
    offset += 46 + fileNameLength + extraLength + commentLength;
    if (name.endsWith("/")) continue;
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("The Excel workbook contains an invalid file entry.");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = new Uint8Array(buffer, dataOffset, compressedSize);
    const bytes = method === 0 ? compressed : method === 8 ? await inflateRaw(compressed) : null;
    if (!bytes) throw new Error(`The Excel workbook uses an unsupported compression method (${method}).`);
    files.set(name, decoder.decode(bytes));
  }
  return files;
}

function normalizeWorksheetPath(target: string): string {
  const initial = target.startsWith("/") ? target.slice(1).split("/") : (target.startsWith("xl/") ? target : `xl/${target}`).split("/");
  const segments: string[] = [];
  for (const segment of initial) {
    if (segment === "..") segments.pop();
    else if (segment && segment !== ".") segments.push(segment);
  }
  return segments.join("/");
}

function workbookSheets(files: Map<string, string>): Array<{ name: string; path: string }> {
  const workbook = files.get("xl/workbook.xml");
  const relationships = files.get("xl/_rels/workbook.xml.rels");
  if (!workbook || !relationships) return [{ name: "Sheet1", path: "xl/worksheets/sheet1.xml" }];
  const workbookXml = new DOMParser().parseFromString(workbook, "application/xml");
  const relationXml = new DOMParser().parseFromString(relationships, "application/xml");
  const relationshipsById = new Map(Array.from(relationXml.getElementsByTagName("Relationship")).map((item) => [item.getAttribute("Id") ?? "", item.getAttribute("Target") ?? ""]));
  return Array.from(workbookXml.getElementsByTagName("sheet")).flatMap((sheet) => {
    const relationId = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = relationId ? relationshipsById.get(relationId) : "";
    return target ? [{ name: sheet.getAttribute("name") ?? `Sheet ${sheet.getAttribute("sheetId") ?? ""}`, path: normalizeWorksheetPath(target) }] : [];
  });
}

function sheetRows(xml: string, sharedStrings: string[]): string[][] {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error("The first worksheet XML could not be read.");
  return Array.from(document.getElementsByTagName("row")).map((rowElement) => {
    const row: string[] = [];
    Array.from(rowElement.getElementsByTagName("c")).forEach((cell) => {
      const column = columnNumber(cell.getAttribute("r") ?? "A");
      const type = cell.getAttribute("t");
      const value = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      const text = type === "s" ? (sharedStrings[Number(value)] ?? "") : type === "inlineStr" ? xmlText(cell) : value;
      row[column] = text;
    });
    return row.map((cell) => cell ?? "");
  });
}

export async function readSpreadsheetWorkbook(file: File): Promise<Array<{ name: string; rows: string[][] }>> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose a file smaller than 10 MB.");
  const lower = file.name.toLocaleLowerCase();
  if (lower.endsWith(".csv")) {
    const text = await file.text();
    if (text.includes("\0")) throw new Error("This file is not readable CSV text.");
    return [{ name: file.name.replace(/\.csv$/i, ""), rows: parseCsv(text) }];
  }
  if (!lower.endsWith(".xlsx")) throw new Error("Choose a .csv or .xlsx file.");
  const workbook = await file.arrayBuffer();
  if (workbook.byteLength < 4 || new DataView(workbook).getUint32(0, true) !== 0x04034b50) throw new Error("This file does not contain a valid Excel XLSX workbook.");
  const files = await unzipTextFiles(workbook);
  const stringsXml = files.get("xl/sharedStrings.xml");
  const sharedStrings = stringsXml ? Array.from(new DOMParser().parseFromString(stringsXml, "application/xml").getElementsByTagName("si")).map(xmlText) : [];
  const sheets = workbookSheets(files).map(({ name, path }) => {
    const sheetXml = files.get(path);
    if (!sheetXml) throw new Error(`Worksheet “${name}” could not be read from this file.`);
    return { name, rows: sheetRows(sheetXml, sharedStrings) };
  });
  if (!sheets.length) throw new Error("The Excel workbook has no readable worksheets.");
  return sheets;
}

export async function readSpreadsheet(file: File): Promise<string[][]> {
  const sheets = await readSpreadsheetWorkbook(file);
  if (!sheets[0]?.rows.length) throw new Error("The spreadsheet is empty.");
  return sheets[0].rows;
}

function xmlEscape(value: unknown): string {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function columnName(index: number): string {
  let value = index + 1;
  let output = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    output = String.fromCharCode(65 + remainder) + output;
    value = Math.floor((value - 1) / 26);
  }
  return output;
}

function worksheetXml(rows: unknown[][]): string {
  const rowXml = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStored(files: Array<[string, string]>): Blob {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let localOffset = 0;
  for (const [name, content] of files) {
    const fileName = encoder.encode(name);
    const data = encoder.encode(content);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + fileName.length + data.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true); localView.setUint16(4, 20, true); localView.setUint16(6, 0, true); localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true); localView.setUint16(12, 0x21, true); localView.setUint32(14, checksum, true); localView.setUint32(18, data.length, true); localView.setUint32(22, data.length, true);
    localView.setUint16(26, fileName.length, true); localView.setUint16(28, 0, true); local.set(fileName, 30); local.set(data, 30 + fileName.length); locals.push(local);
    const central = new Uint8Array(46 + fileName.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true); centralView.setUint16(4, 20, true); centralView.setUint16(6, 20, true); centralView.setUint16(8, 0, true); centralView.setUint16(10, 0, true); centralView.setUint16(12, 0, true); centralView.setUint16(14, 0x21, true);
    centralView.setUint32(16, checksum, true); centralView.setUint32(20, data.length, true); centralView.setUint32(24, data.length, true); centralView.setUint16(28, fileName.length, true); centralView.setUint16(30, 0, true); centralView.setUint16(32, 0, true); centralView.setUint16(34, 0, true); centralView.setUint16(36, 0, true); centralView.setUint32(38, 0, true); centralView.setUint32(42, localOffset, true);
    central.set(fileName, 46); centrals.push(central); localOffset += local.length;
  }
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true); endView.setUint16(4, 0, true); endView.setUint16(6, 0, true); endView.setUint16(8, files.length, true); endView.setUint16(10, files.length, true); endView.setUint32(12, centralSize, true); endView.setUint32(16, localOffset, true); endView.setUint16(20, 0, true);
  const parts = [...locals, ...centrals, end].map((bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return new Blob(parts, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function createXlsxWorkbook(sheets: Array<{ name: string; rows: unknown[][] }>): Blob {
  const safeSheets = sheets.slice(0, 20);
  const sheetTags = safeSheets.map((sheet, index) => `<sheet name="${xmlEscape(sheet.name.slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("");
  const relations = safeSheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("");
  const overrides = safeSheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  const files: Array<[string, string]> = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations}</Relationships>`],
  ];
  safeSheets.forEach((sheet, index) => files.push([`xl/worksheets/sheet${index + 1}.xml`, worksheetXml(sheet.rows)]));
  return zipStored(files);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
