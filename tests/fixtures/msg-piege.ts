/** Message Outlook fabriqué (D-931) : `pieces` pièces jointes qui montrent toutes les mêmes `size` octets du fichier, déclarés chacun à `declared`. */
export function msgPiege(pieces: number, size: number, declared = size): Uint8Array {
  const S = 512;
  const END = 0xfffffffe;
  const entries: { name: string; type: number; right: number; child: number; start: number; size: number }[] = [
    { name: 'Root Entry', type: 5, right: -1, child: 1, start: END, size: 0 },
    { name: '__substg1.0_0037001E', type: 2, right: pieces ? 2 : -1, child: -1, start: 0, size: 0 },
  ];
  for (let n = 0; n < pieces; n += 1) {
    entries.push({ name: `__attach_version1.0_#${n.toString(16).padStart(8, '0')}`, type: 1, right: n + 1 < pieces ? 4 + n * 2 : -1, child: 3 + n * 2, start: 0, size: 0 });
    entries.push({ name: '__substg1.0_37010102', type: 2, right: -1, child: -1, start: 0, size: declared });
  }
  const data = Math.ceil(size / S);
  const dir = Math.ceil((entries.length * 128) / S);
  let fat = 1;
  while (fat * 128 < data + dir + fat) fat += 1;
  const out = new Uint8Array(S * (1 + data + dir + fat));
  const v = new DataView(out.buffer);
  out.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  v.setUint16(0x1e, 9, true);
  v.setUint16(0x20, 6, true);
  v.setUint32(0x30, data, true);
  v.setUint32(0x38, 0, true); // aucun mini-flux
  v.setUint32(0x3c, END, true);
  v.setUint32(0x44, END, true);
  for (let k = 0; k < 109; k += 1) v.setUint32(0x4c + k * 4, k < fat ? data + dir + k : 0xffffffff, true);
  entries.forEach((e, n) => {
    const o = S * (1 + data) + n * 128;
    [...e.name].forEach((c, k) => v.setUint16(o + k * 2, c.charCodeAt(0), true));
    v.setUint16(o + 0x40, (e.name.length + 1) * 2, true);
    v.setUint8(o + 0x42, e.type);
    v.setInt32(o + 0x44, -1, true);
    v.setInt32(o + 0x48, e.right, true);
    v.setInt32(o + 0x4c, e.child, true);
    v.setUint32(o + 0x74, e.start, true);
    v.setUint32(o + 0x78, e.size, true);
  });
  const table = S * (1 + data + dir);
  for (let k = 0; k < fat * 128; k += 1) v.setUint32(table + k * 4, k === data - 1 || k === data + dir - 1 ? END : k < data + dir ? k + 1 : 0xffffffff, true);
  return out;
}
