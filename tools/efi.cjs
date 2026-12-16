// EFI compression decoder for the two hash-pinned GA1xx PCI images.
// The GOP uses the EFI variant with four position-table bits.
'use strict';
const assert = require('node:assert/strict');

module.exports = function unpack(gop) {
  const header = gop.readUInt16LE(0x16);
  const packed = gop.readUInt32LE(header);
  const size = gop.readUInt32LE(header + 4);
  assert.equal(gop.readUInt16LE(0x0c), 1);
  assert.equal(header, 0x50);
  assert(size > 0 && size <= 0x40000 && header + 8 + packed <= gop.length);
  const input = gop.subarray(header + 8, header + 8 + packed);
  const output = Buffer.alloc(size);
  let bit = 0, pos = 0;

  function bits(n) {
    assert(bit + n <= input.length * 8);
    let value = 0;
    while (n-- > 0) {
      value = value * 2 + ((input[bit >>> 3] >>> (7 - bit % 8)) & 1);
      bit++;
    }
    return value;
  }

  function canonical(lengths) {
    const tables = [];
    let code = 0;
    for (let n = 1; n <= 16; n++) {
      code *= 2;
      const table = new Map();
      lengths.forEach((len, i) => {
        if (len === n) table.set(code++, i);
      });
      tables[n] = table;
    }
    assert.equal(code, 65536);
    return () => {
      let value = 0;
      for (let n = 1; n <= 16; n++) {
        value = 2 * value + bits(1);
        if (tables[n].has(value)) return tables[n].get(value);
      }
      throw Error('Bad Huffman code');
    };
  }

  function lengthsTable(width, zeroRun) {
    const count = bits(width);
    if (!count) {
      const constant = bits(width);
      return () => constant;
    }
    const lengths = [];
    while (lengths.length < count) {
      let n = bits(3);
      if (n === 7) while (bits(1)) n++;
      assert(n <= 16);
      lengths.push(n);
      if (zeroRun && lengths.length === 3) lengths.push(...Array(bits(2)).fill(0));
    }
    return canonical(lengths);
  }

  function symbols(decode) {
    const count = bits(9);
    if (!count) {
      const constant = bits(9);
      return () => constant;
    }
    const lengths = [];
    while (lengths.length < count) {
      const value = decode();
      if (value >= 3) lengths.push(value - 2);
      else {
        const run = value === 0 ? 1 : value === 1 ? bits(4) + 3 : bits(9) + 20;
        lengths.push(...Array(run).fill(0));
      }
    }
    return canonical(lengths);
  }

  while (pos < size) {
    let remaining = bits(16);
    assert(remaining);
    const symbol = symbols(lengthsTable(5, true));
    const distance = lengthsTable(4, false);
    while (remaining-- > 0) {
      const value = symbol();
      if (value < 256) {
        assert(pos < size);
        output[pos++] = value;
      } else {
        const n = distance();
        const back = 1 + (n ? (1 << (n - 1)) + bits(n - 1) : 0);
        const count = value - 253;
        assert(back <= pos && pos + count <= size);
        for (let j = 0; j < count; j++, pos++) output[pos] = output[pos - back];
      }
    }
  }
  assert.equal(output.toString('ascii', 0, 2), 'MZ');
  assert.equal(output.readUInt32LE(output.readUInt32LE(60)), 0x4550);
  return output;
};
