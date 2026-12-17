export function downloadReportFile(content: BlobPart, filename: string, type: string) {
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

/** Small uncompressed ZIP for the three actual browser-generated exports. */
export function reportZip(files: { name: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder(),
    chunks: Uint8Array<ArrayBuffer>[] = [],
    central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const header = (length: number) => new Uint8Array(length);
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  for (const file of files) {
    const name = encoder.encode(file.name),
      body = encoder.encode(file.text),
      crc = crc32(body),
      local = header(30),
      directory = header(46);
    const lv = new DataView(local.buffer),
      dv = new DataView(directory.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, body.length, true);
    lv.setUint16(26, name.length, true);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint32(16, crc, true);
    dv.setUint32(20, body.length, true);
    dv.setUint32(24, body.length, true);
    dv.setUint16(28, name.length, true);
    dv.setUint32(42, offset, true);
    chunks.push(local, name, body);
    central.push(directory, name);
    offset += local.length + name.length + body.length;
  }
  const directorySize = central.reduce((sum, chunk) => sum + chunk.length, 0),
    end = header(22),
    ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  const result = header(offset + directorySize + end.length);
  let position = 0;
  for (const chunk of [...chunks, ...central, end]) {
    result.set(chunk, position);
    position += chunk.length;
  }
  return result;
}
