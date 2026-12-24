/**
 * Looks for a second format hidden inside a file that has a valid image header (a "polyglot").
 * The whole file is searched, because a payload can sit in a comment, in metadata, in the
 * pixel data or after the end of the image.
 *
 * Compressed pixels are random bytes, so a short marker turns up by chance: "MZ" is expected
 * about 80 times in a 5 MB photo. Therefore text markers are at least 6 bytes long including
 * the character that must follow, and binary formats must also have a plausible structure.
 *
 * This is one layer, not a proof: compressed or encoded payloads are not found. The other
 * layers are the fixed image Content-Type and `nosniff`.
 */
export type HiddenContent = 'HTML' | 'a script' | 'a program' | 'a ZIP or JAR archive';

/** "<?xpacket" and "<x:xmpmeta" start the XMP metadata of ordinary photos, so "<?" alone is no marker. */
const TEXT_MARKERS: readonly (readonly [HiddenContent, RegExp])[] = [
  ['a script', /<script[\s>/]|<\?php\s|#!\/(?:usr\/)?bin\//i],
  ['HTML', /<!doctype html|<html[\s>]|<body[\s>]|<iframe[\s>]/i],
];

/** Every position of `magic` for which the bytes around it also look like the real format. */
function hasStructure(buf: Buffer, magic: Buffer, plausible: (at: number) => boolean): boolean {
  for (let at = buf.indexOf(magic); at !== -1; at = buf.indexOf(magic, at + 1)) if (plausible(at)) return true;
  return false;
}

/** Windows: "MZ", and the offset stored at 0x3c leads to "PE\0\0". */
const isPe = (buf: Buffer) =>
  hasStructure(buf, Buffer.from('MZ'), (at) => {
    if (at + 0x40 > buf.length) return false;
    const header = buf.readUInt32LE(at + 0x3c);
    return header >= 0x40 && header <= 0x1000 && buf.toString('latin1', at + header, at + header + 4) === 'PE\0\0';
  });

/** Linux: "\x7fELF", then class 32/64 bit, byte order little/big, version 1. */
const isElf = (buf: Buffer) =>
  hasStructure(buf, Buffer.from('\x7fELF', 'latin1'), (at) => [1, 2].includes(buf[at + 4] ?? 0) && [1, 2].includes(buf[at + 5] ?? 0) && buf[at + 6] === 1);

/** macOS, 64 bit little endian: the magic number, then an x86-64 or arm64 CPU type. */
const isMachO = (buf: Buffer) =>
  hasStructure(buf, Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), (at) => [0x01000007, 0x0100000c].includes(at + 8 <= buf.length ? buf.readUInt32LE(at + 4) : 0));

/**
 * ZIP readers (and `java -jar`) start at the end of the file: the end record must reach exactly
 * to the last byte, and the central directory it describes must sit right in front of it.
 */
function isZip(buf: Buffer): boolean {
  const END_RECORD = 22;
  const MAX_COMMENT = 0xffff;
  const tail = buf.subarray(Math.max(0, buf.length - END_RECORD - MAX_COMMENT));
  const base = buf.length - tail.length;
  return hasStructure(tail, Buffer.from('PK\x05\x06', 'latin1'), (i) => {
    const at = base + i;
    if (at + END_RECORD > buf.length || at + END_RECORD + buf.readUInt16LE(at + 20) !== buf.length) return false;
    const directory = at - buf.readUInt32LE(at + 12);
    return directory >= 0 && directory < at && buf.toString('latin1', directory, directory + 4) === 'PK\x01\x02';
  });
}

export function findHiddenContent(buf: Buffer): HiddenContent | null {
  const text = buf.toString('latin1');
  const marker = TEXT_MARKERS.find(([, pattern]) => pattern.test(text));
  if (marker) return marker[0];
  if (isPe(buf) || isElf(buf) || isMachO(buf)) return 'a program';
  return isZip(buf) ? 'a ZIP or JAR archive' : null;
}
