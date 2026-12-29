/** D-930 à D-932 : ce que devient un dépôt, sans écran (choix d'avance, description, champs demandés, reprise après un refus). */
import { describe, expect, it } from 'vitest';
import { DROPPED_FILES_MAX, DROPPED_TOO_BIG, readDropped, type DroppedMail } from '../../src/core/documents/dropped';
import { parseRichText } from '../../src/core/domain/rich-text';
import { chosenFirst, DROP_FOLDER, DROP_UNREADABLE, mailDescription, partsOf, placeParts, readDrop, taskFieldKeys, taskTypes, TEXT_CUT, titleOf, type DropCall } from '../../src/renderer/components/drop/drop-plan';
import { simpleMethod_1_18_0 } from '../../src/core/methods/builtin/simple-1.18.0';
import { courrielGlisse } from '../fixtures/courriel-glisse';

const file = (name: string, content: Buffer | string = 'x', over: object = {}) => {
  const b = new Uint8Array(Buffer.from(content));
  return { name, size: b.length, folder: false, arrayBuffer: () => Promise.resolve(b.buffer), ...over };
};
const reading = ((_m: string, p: { fileName: string; bytes: Uint8Array }) => Promise.resolve(readDropped(p.fileName, p.bytes))) as unknown as DropCall;
const mail = (over: Partial<DroppedMail> = {}): DroppedMail => ({ subject: 'Devis', from: 'Camille', to: '', sentAt: null, text: 'Bonjour', cut: false, pieces: [], more: 0, ...over });

describe('lecture d’un dépôt', () => {
  it('dossier, fichier trop gros, fichier disparu et programme : dits, sans arrêter les autres', async () => {
    let asked = 0;
    const got = await readDrop(
      [file('Dossier', '', { folder: true }), file('film.mp4', 'x', { size: 200 * 1024 * 1024, arrayBuffer: () => (asked++, Promise.reject(new Error('lu'))) }), file('parti.pdf', 'x', { arrayBuffer: () => Promise.reject(new Error('disparu')) }), file('a.exe'), file('Note.txt')],
      reading,
    );
    expect(got.map((f) => f.problem)).toEqual([DROP_FOLDER, DROPPED_TOO_BIG, DROP_UNREADABLE, expect.stringContaining('programme'), null]);
    expect(asked).toBe(0);
    expect(partsOf(got).map((p) => p.fileName)).toEqual(['Note.txt']);
    expect(await readDrop(Array.from({ length: 30 }, (_, n) => file(`${n}.txt`)), reading)).toHaveLength(DROPPED_FILES_MAX);
  });

  it('courriel : tout est choisi, sauf l’image du texte et le programme ; titre tiré de l’objet', async () => {
    const got = await readDrop([file('Devis.eml', courrielGlisse())], reading);
    const parts = partsOf(got);
    expect(chosenFirst(parts).map((k) => parts.find((p) => p.key === k)!.fileName)).toEqual(['Devis.eml', 'devis.pdf', 'lots.csv', 'message-5.eml']);
    expect(titleOf(got[0]!.read)).toBe('Devis à valider');
  });
});

describe('tâche', () => {
  it('le texte reçu ne cache pas d’adresse sous un autre texte', () => {
    const text = mailDescription(mail({ text: 'Voir [https://banque.exemple](https://autre.exemple) ici', cut: true }), '01/12/2026 08:30');
    expect(text).toBe(`Courriel de Camille, envoyé le 01/12/2026 08:30\nObjet : Devis\n\nVoir [https://banque.exemple] (https://autre.exemple) ici\n\n${TEXT_CUT}`);
    expect(JSON.stringify(parseRichText(text))).not.toContain('"link"');
  });

  it('responsable, échéance, puis ce que la méthode exige ; rien sans le droit sur les tâches', () => {
    const def = simpleMethod_1_18_0;
    const [type] = taskTypes(def, {});
    expect(taskFieldKeys(def, type!)).toEqual([type!.roles!.assignee, type!.roles!.due]);
    const strict = { ...type!, fields: [...type!.fields, { key: 'lot', label: 'Lot', type: 'text' as const, required: true }] };
    expect(taskFieldKeys({ ...def, objectTypes: def.objectTypes.map((t) => (t.key === strict.key ? strict : t)) }, strict)).toContain('lot');
  });

  it('un refus n’arrête pas les autres pièces, et un nouvel essai ne refait pas ce qui est entré', async () => {
    const files = await readDrop([file('a.txt'), file('b.txt'), file('c.txt')], reading);
    const sent: string[] = [];
    let broken = true;
    const place = ((_m: string, p: { fileName: string }) => {
      sent.push(p.fileName);
      return p.fileName === 'b.txt' && broken ? Promise.reject(new Error('refus')) : Promise.resolve({ fileName: p.fileName, document: null });
    }) as unknown as DropCall;
    const done = new Map<string, string | null>();
    const go = () => placeParts(files, partsOf(files), () => ({ kind: 'item', itemId: 'i' }), done, place, (e) => (e as Error).message);
    expect((await go()).map((f) => [f.part.fileName, f.why])).toEqual([['b.txt', 'refus']]);
    broken = false;
    expect(await go()).toEqual([]);
    expect(sent).toEqual(['a.txt', 'b.txt', 'c.txt', 'b.txt']);
  });
});
