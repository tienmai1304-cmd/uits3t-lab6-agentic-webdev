import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { fixture } from '../test/fixtures.js';
import { findHiddenContent } from './hiddenContent.js';
import { sniffImageType } from './magicBytes.js';

const latin1 = (s: string) => Buffer.from(s, 'latin1');

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([latin1(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** A valid PNG of random pixels: like a detailed photo, its bytes hold every short marker by chance. */
function noisePng(side: number, seed: number): Buffer {
  const rows = Buffer.alloc(side * (side * 3 + 1));
  let state = seed;
  for (let i = 0; i < rows.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    rows[i] = i % (side * 3 + 1) === 0 ? 0 : state >>> 24;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr.set([8, 2], 8); // 8 bits per channel, RGB
  return Buffer.concat([fixture('plain.png').subarray(0, 8), pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(rows)), pngChunk('IEND', Buffer.alloc(0))]);
}

function pe(): Buffer {
  const b = Buffer.alloc(0x100);
  b.write('MZ', 0, 'latin1');
  b.writeUInt32LE(0x80, 0x3c);
  b.write('PE\0\0', 0x80, 'latin1');
  return b;
}
const ELF = latin1('\x7fELF\x02\x01\x01\0\0\0\0\0\0\0\0\0');
const MACH_O = Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0x0c, 0, 0, 1, 0, 0, 0, 0]);

/** The smallest archive readers accept: one directory entry and the end record. */
function zip(comment = ''): Buffer {
  const directory = Buffer.alloc(46);
  directory.write('PK\x01\x02', 0, 'latin1');
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([directory, end, latin1(comment)]);
}

/** A JPEG comment segment directly after the start marker: the image still opens normally. */
function withJpegComment(payload: string): Buffer {
  const jpg = fixture('plain.jpg');
  const head = Buffer.from([0xff, 0xfe, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), head, latin1(payload), jpg.subarray(2)]);
}
function withPngText(payload: string): Buffer {
  const png = fixture('plain.png');
  const afterIhdr = 8 + 25;
  return Buffer.concat([png.subarray(0, afterIhdr), pngChunk('tEXt', latin1(`Comment\0${payload}`)), png.subarray(afterIhdr)]);
}

describe('ordinary images are accepted', () => {
  it.each(['plain.jpg', 'progressive.jpg', 'plain.png', 'lossy.webp', 'lossless.webp'])('%s', (name) => {
    expect(findHiddenContent(fixture(name))).toBeNull();
  });

  it.each(['metadata.jpg', 'metadata.png', 'metadata.webp'])('%s with real XMP and EXIF', (name) => {
    const file = fixture(name);
    expect(file.includes('<?xpacket begin=')).toBe(true);
    expect(file.includes('<x:xmpmeta')).toBe(true);
    expect(file.includes('Model MZ-1')).toBe(true);
    expect(findHiddenContent(file)).toBeNull();
  });

  it('a 750 KB image that contains "MZ" and "<?" by chance', () => {
    const file = noisePng(500, 42);
    expect(file.length).toBeGreaterThan(100 * 1024);
    expect(file.includes('MZ')).toBe(true);
    expect(file.includes('<?')).toBe(true);
    expect(sniffImageType(file)).toBe('image/png');
    expect(findHiddenContent(file)).toBeNull();
  });

  it('extra bytes after the end of the image, as some phones write them', () => {
    const jpg = fixture('plain.jpg');
    expect(findHiddenContent(Buffer.concat([jpg, Buffer.alloc(64)]))).toBeNull();
    expect(findHiddenContent(Buffer.concat([jpg, fixture('metadata.jpg')]))).toBeNull();
  });
});

describe('a valid image header with something else inside', () => {
  const after = (payload: Buffer | string, name = 'plain.jpg') => Buffer.concat([fixture(name), Buffer.from(payload as string, 'latin1')]);
  it.each([
    ['PHP in a JPEG comment', withJpegComment('<?php system($_GET["c"]); ?>'), 'a script'],
    ['script in a JPEG comment', withJpegComment('*/=1;</style><SCRIPT>alert(1)</SCRIPT>'), 'a script'],
    ['script in PNG text', withPngText('<script src=//evil.example></script>'), 'a script'],
    ['PHP after a WebP', after('<?PHP\nphpinfo();', 'lossy.webp'), 'a script'],
    ['shell script after a JPEG', after('\n#!/bin/sh\nrm -rf /tmp/x\n'), 'a script'],
    ['HTML page after a PNG', after('<!DOCTYPE html><title>x</title>', 'plain.png'), 'HTML'],
    ['iframe in a JPEG comment', withJpegComment('<iframe src="//evil.example">'), 'HTML'],
    ['Windows program after a PNG', after(pe(), 'plain.png'), 'a program'],
    ['Linux program after a JPEG', after(ELF), 'a program'],
    ['macOS program after a WebP', after(MACH_O, 'lossless.webp'), 'a program'],
    ['JAR after a JPEG', after(zip()), 'a ZIP or JAR archive'],
    ['ZIP with a comment after a PNG', after(zip('hello'), 'plain.png'), 'a ZIP or JAR archive'],
  ] as const)('%s', (_name, file, found) => {
    expect(sniffImageType(file)).not.toBeNull();
    expect(findHiddenContent(file)).toBe(found);
  });

  it('finds a payload deep inside a large image', () => {
    const big = noisePng(500, 42);
    expect(findHiddenContent(Buffer.concat([big.subarray(0, 400_000), pe(), big.subarray(400_000)]))).toBe('a program');
  });
});

describe('magic bytes without the structure behind them are not enough', () => {
  it.each([
    ['MZ alone', latin1('MZ')],
    ['MZ with an offset outside the file', Buffer.concat([latin1('MZ'), Buffer.alloc(0x3a), Buffer.from([0xff, 0x0f, 0, 0])])],
    ['MZ with an offset to other data', Buffer.concat([latin1('MZ'), Buffer.alloc(0x3a), Buffer.from([0x40, 0, 0, 0]), latin1('none')])],
    ['ELF with an impossible class', latin1('\x7fELF\x09\x01\x01')],
    ['ELF cut off', latin1('\x7fELF')],
    ['a ZIP end record that is not at the end', Buffer.concat([zip(), Buffer.from([0])])],
  ])('%s', (_name, bytes) => {
    expect(findHiddenContent(Buffer.concat([fixture('plain.jpg'), bytes]))).toBeNull();
  });
});
