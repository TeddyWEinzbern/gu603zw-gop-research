// Offline comparison for two specific inputs. No hardware or output image.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const unpack = require('./efi.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest();
const hex = n => '0x' + n.toString(16);
const samples = [
  ['3070ti-120W-GU603ZW.rom', '1a5833592c559e4a7d961495d49135479c22a7ddc8fefefadc3da7b64d435fb0'],
  ['3070ti-150W-GX650RW.rom', 'f514c46f5e95a710e81439b01cd964ab3eeb87f74f66dc4f094317564bd7a1a5']
];
const [stock, donor] = samples.map(([name, digest]) => {
  const r = fs.readFileSync(path.join(__dirname, '../samples', name));
  assert.equal(sha(r).toString('hex'), digest, 'Unexpected sample ' + name);
  return r;
});
const gop = r => r.subarray(0x19200, 0x2da00);
const modulus = r => r.subarray(0x5e6c, 0x5fec);
assert.deepEqual(modulus(stock), modulus(donor));
const publicKey = crypto.createPublicKey({format:'jwk', key:{
  kty:'RSA', e:'AQAB', n:modulus(stock).toString('base64url')
}});
function verifies(image, signer) {
  const message = Buffer.concat([sha(gop(image)), signer.subarray(0x90fc, 0x9118)]);
  return crypto.verify('sha256', message, {
    key:publicKey, padding:crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength:32
  }, signer.subarray(0x9118, 0x9298));
}
function directory(r) {
  const parts = [r.subarray(0x75d0, 0x7650)];
  const mismatch = [], counts = {};
  for (let i = 0x7650; i <= 0x8d78; i += 52) {
    const group = hex(r[i+13] << 8);
    counts[group] = (counts[group] || 0) + 1;
    if (i === 0x8d78) break;
    parts.push(r.subarray(i, i + 20));
    const base = ({0x4e:r[i+1] === 3 ? 0x5200 : 0, 3:0x19200,
      0xe0:0x2da00, 0x70:0xc0e00, 0:0x9400})[r[i+11]];
    const start = base + r.readUInt32LE(i+4);
    const end = start + r.readUIntLE(i+8, 3);
    assert(start >= 0 && end <= r.length);
    if (!sha(r.subarray(start, end)).equals(r.subarray(i+20, i+52))) mismatch.push(hex(i));
  }
  parts.push(r.subarray(0x8d78, 0x8da4));
  assert.equal(Buffer.concat(parts).length, 2452);
  assert.deepEqual(sha(Buffer.concat(parts)), r.subarray(0x8da4, 0x8dc4));
  console.log('Directory digest OK. Record counts by group', counts);
  console.log('Raw region mismatches', mismatch);
  return mismatch;
}
const code = [stock, donor].map((r, i) => {
  console.log('\n' + samples[i][0]);
  const image = gop(r);
  assert.equal(image.length, image.readUInt16LE(2) * 512);
  assert.equal(image.reduce((sum, b) => (sum + b) & 255, 0), 0);
  assert.deepEqual(sha(image), r.subarray(0x7e50, 0x7e70));
  assert.equal(r.readUInt32LE(0x5fec), 65537);
  assert(verifies(r, r));
  assert(!verifies(r, i ? stock : donor));
  console.log('GOP signature accepted, other signature rejected. GOP SHA-256', sha(image).toString('hex'));
  const pe = unpack(image);
  const version = hex(image.readUInt32LE(76));
  assert(pe.includes('VER:' + version));
  console.log('GOP', version, pe.length, 'bytes. PE SHA-256', sha(pe).toString('hex'));
  console.log('Build metadata', pe.toString('latin1').match(/(?:DAT|CHG|VER):[ -~]+/g));
  console.log('Code at PE file offset 0x129c1', pe.subarray(0x129c1,0x129c1+(i?48:32)).toString('hex'));
  const power = 0x2da00 + r.readUInt32LE(0x855c);
  const entry = power + r[power+1] + 2*r[power+2];
  console.log('Power record', hex(entry), [2,6,10].map(k => r.readUInt32LE(entry+k)), 'mW');
  assert.deepEqual(directory(r), i ? ['0x7684','0x8d44'] : []);
  return pe;
});
for (const [start,end] of [[0xed49,0xed51],[0xee95,0xee99],[0x10dbb,0x18800]]) {
  assert.deepEqual(stock.subarray(start,end),donor.subarray(start,end));
}
const pattern = Buffer.from('817f1438c10100','hex');
assert.equal(code[0].indexOf(pattern), -1);
assert.equal(code[1].indexOf(pattern), 0x129cd);
console.log('\nComparison immediate', pattern.readUInt32LE(3));
for (const hz of [60,240]) console.log(hz,'Hz at 2720 x 1800 total',2720*1800*hz/1e6,'MHz');
console.log('Only the GOP signature was independently verified. No GPU or flash access.');
