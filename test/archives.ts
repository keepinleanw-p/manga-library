// Arma ZIP y RAR mínimos, sin comprimir, para las pruebas.
import { crc32 } from "node:zlib";

export type Files = [name: string, data: Buffer][];
const u16 = (...values: number[]) => Buffer.concat(values.map((value) => { const b = Buffer.alloc(2); b.writeUInt16LE(value); return b; }));
const u32 = (...values: number[]) => Buffer.concat(values.map((value) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b; }));

export function zip(files: Files, encrypted = false): Buffer {
  const flags = encrypted ? 1 : 0;
  const body: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    // el cifrado clásico antepone 12 bytes
    const data = encrypted ? Buffer.concat([Buffer.alloc(12), content]) : content;
    const shared = Buffer.concat([u16(20, flags, 0, 0, 0x21), u32(crc32(content), data.length, content.length), u16(name.length, 0)]);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), shared, Buffer.from(name), data]);
    index.push(Buffer.from("PK\x01\x02"), u16(20), shared, u16(0, 0, 0), u32(0, offset), Buffer.from(name));
    body.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(index);
  return Buffer.concat([...body, directory, Buffer.from("PK\x05\x06"), u16(0, 0, files.length, files.length), u32(directory.length, offset), u16(0)]);
}

export function rar(files: Files, encrypted = false): Buffer {
  const block = (header: Buffer) => Buffer.concat([u16(crc32(header) & 0xffff), header]);
  const parts: Buffer[] = [Buffer.from("Rar!\x1a\x07\x00", "latin1"), block(Buffer.concat([Buffer.from([0x73]), u16(0, 13), Buffer.alloc(6)]))];
  for (const [name, data] of files) {
    const header = Buffer.concat([
      Buffer.from([0x74]), u16(encrypted ? 0x8004 : 0x8000, 32 + name.length), u32(data.length, data.length),
      Buffer.from([3]), u32(crc32(data), 0x210000), Buffer.from([29, 0x30]), u16(name.length), u32(0o100644), Buffer.from(name),
    ]);
    parts.push(block(header), data);
  }
  parts.push(Buffer.from([0xc4, 0x3d, 0x7b, 0, 0x40, 7, 0]));
  return Buffer.concat(parts);
}
