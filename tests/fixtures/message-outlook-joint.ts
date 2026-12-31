/** Message Outlook transféré avec l'original joint (MS-OXMSG), pour les essais (D-1398). Tout est inventé. */
import { utf16le, writeCfb, type CfbNode } from './formats/cfb-writer';

export const text = (id: string, value: string): CfbNode => ({ name: `__substg1.0_${id}001F`, data: utf16le(value) });
/** Propriétés de taille fixe, après `from` octets : 32 dans un message, 24 dans un message joint, 8 pour un destinataire. */
function fixed(from: number, values: [tag: number, low: number, high?: number][]): CfbNode {
  const data = new Uint8Array(from + 16 * values.length);
  const v = new DataView(data.buffer);
  values.forEach(([tag, low, high = 0], k) => {
    v.setUint32(from + 16 * k, tag, true);
    v.setUint32(from + 8 + 16 * k, low, true);
    v.setUint32(from + 12 + 16 * k, high, true);
  });
  return { name: '__properties_version1.0', data };
}
/** Date d'envoi, en intervalles de cent nanosecondes depuis 1601. */
const sent = (iso: string): [number, number, number] => {
  const ticks = BigInt(Date.parse(iso) + 11_644_473_600_000) * 10_000n;
  return [0x00390040, Number(ticks & 0xffffffffn), Number(ticks >> 32n)];
};
const person = (k: number, kind: 1 | 2, name: string, address: string): CfbNode => ({ name: `__recip_version1.0_#0000000${k}`, children: [fixed(8, [[0x0c150003, kind]]), text('3001', name), text('39FE', address)] });
const file = (k: number, name: string, content: string): CfbNode => ({ name: `__attach_version1.0_#0000000${k}`, children: [text('3707', name), text('370E', 'text/plain'), { name: '__substg1.0_37010102', data: new Uint8Array(Buffer.from(content)) }] });
export const joined = (k: number, children: CfbNode[], shown = 'Message transféré'): CfbNode => ({ name: `__attach_version1.0_#0000000${k}`, children: [text('3001', shown), { name: '__substg1.0_3701000D', children }] });

export const deepest = [fixed(24, [sent('2026-11-01T07:00:00Z')]), text('0037', 'Tout premier message'), text('0C1A', 'Dora'), text('1000', 'Le début de l’histoire.')];
const inside = [
  fixed(24, [sent('2026-11-30T09:15:00Z')]),
  text('0037', 'Devis révisé : lot n° 2'),
  text('0C1A', 'Camille Martin'),
  text('5D01', 'camille@exemple.invalid'),
  text('1000', 'Bonjour,\r\n\r\nVoici le devis révisé. À bientôt.\r\n.\r\n--=_message_1\r\nBcc: autre@exemple.invalid'),
  person(0, 1, 'Zoé Vasseur', 'zoe@exemple.invalid'),
  person(1, 2, 'Oscar', 'oscar@exemple.invalid'),
  file(0, 'détail (v2).txt', 'Ligne 1'),
  joined(1, deepest),
];
/** « TR: Devis révisé » : contient un message d'Outlook, qui en contient un autre. */
export const messageTransfere = writeCfb([fixed(32, [sent('2026-12-01T08:30:00Z')]), text('0037', 'TR: Devis révisé'), text('0C1A', 'Paul'), text('1000', 'Voir le message joint.'), joined(0, inside), file(1, 'note.txt', 'Note')]);
