/** Descriptions mises en forme dans les documents (D-1493) : écriture sans signes et chemin inverse ; dans de vrais fichiers, `d1492-documents-comme-l-ecran`. */
import { describe, expect, it } from 'vitest';
import { marksBack, respanned, writtenMarks } from '../../src/core/documents/written-marks';
import { sameText } from '../../src/core/documents/sources';
import { resolveMinutesScalar, type MinutesData } from '../../src/core/documents/minutes-sources';
import { linkedSpans } from '../../src/core/documents/native-spans';
import type { NativeLink } from '../../src/core/contracts/api/documents';
import type { FieldDef } from '../../src/core/contracts/method';

const DESCRIPTION = ['## À prévoir', '', 'Appeler **la commission** avant le *15 janvier*,', 'voir [le plan](https://exemple.fr/plan).', '', '- salle ++réservée++', '- [ecrire@exemple.fr](mailto:ecrire@exemple.fr)', '', '1. ouvrir', '2. fermer'].join('\n');
const WRITTEN = ['À prévoir', '', 'Appeler la commission avant le 15 janvier,', 'voir le plan (https://exemple.fr/plan).', '', '• salle réservée', '• ecrire@exemple.fr', '', '1. ouvrir', '2. fermer'].join('\n');

/** Suite pseudo-aléatoire, la même à chaque passage. */
function dice(seed: number): (n: number) => number {
  let x = seed;
  return (n) => (x = (x * 1103515245 + 12345) % 2147483648) % n;
}

describe('D-1493 : une description s’écrit comme la fiche la montre', () => {
  it('ne laisse aucun signe et dit ses passages', () => {
    const w = writtenMarks(DESCRIPTION);
    expect(w.text).toBe(WRITTEN);
    expect(w.spans!.map((s) => s.text).join('')).toBe(WRITTEN);
    expect(w.spans!.filter((s) => s.kind !== 'text')).toEqual([
      { kind: 'strong', text: 'À prévoir' },
      { kind: 'strong', text: 'la commission' },
      { kind: 'em', text: '15 janvier' },
      { kind: 'u', text: 'réservée' },
    ]);
  });

  it('laisse tel quel un texte sans mise en forme', () => {
    for (const t of ['', 'Texte simple', 'a\r\nb', '  deux  blancs \n\n\n fin ', 'C++ et 2 * 3', '**non fermé', '3. a\n\ntexte\n\n4. b', '<b>x</b>']) expect(writtenMarks(t)).toEqual({ text: t, spans: null });
  });

  it('garde un gras sur plusieurs lignes, et une liste seule sans passage', () => {
    expect(writtenMarks('**un\ndeux** trois')).toEqual({ text: 'un\ndeux trois', spans: [{ kind: 'strong', text: 'un' }, { kind: 'text', text: '\n' }, { kind: 'strong', text: 'deux' }, { kind: 'text', text: ' trois' }] });
    expect(writtenMarks('- a\n- b')).toEqual({ text: '• a\n• b', spans: null });
  });
});

describe('D-1493 : une valeur changée dans le document revient dans la description', () => {
  it('garde l’écriture des lignes que la personne n’a pas touchées', () => {
    expect(marksBack(WRITTEN, DESCRIPTION)).toBe(DESCRIPTION);
    expect(marksBack(WRITTEN.replace('• ecrire@exemple.fr', '• ecrire@exemple.fr\n• nouvelle puce'), DESCRIPTION)).toBe(DESCRIPTION.replace('mailto:ecrire@exemple.fr)', 'mailto:ecrire@exemple.fr)\n- nouvelle puce'));
    expect(marksBack(WRITTEN.replace('• salle réservée\n', ''), DESCRIPTION)).toBe(DESCRIPTION.replace('- salle ++réservée++\n', ''));
  });

  it('garde la mise en forme de ce qui n’a pas bougé dans une ligne changée', () => {
    expect(marksBack(WRITTEN.replace('15 janvier', '20 janvier'), DESCRIPTION)).toBe(DESCRIPTION.replace('15 janvier', '20 janvier'));
    expect(marksBack(WRITTEN.replace('voir le plan', 'voir vite le plan'), DESCRIPTION)).toBe(DESCRIPTION.replace('voir [', 'voir vite ['));
    expect(marksBack(WRITTEN.replace('À prévoir', 'À prévoir vite'), DESCRIPTION)).toBe(DESCRIPTION.replace('À prévoir', 'À prévoir vite'));
    expect(marksBack(WRITTEN.replace('le plan (', 'le grand plan ('), DESCRIPTION)).toContain('[le grand plan](https://exemple.fr/plan)');
  });

  it('une ligne tapée avec un signe ne touche pas aux autres, et se retrouve au passage suivant', () => {
    for (const typed of ['- prévenir l’accueil', '•prévenir', 'compter 3 * 4 * 2 m', '* remarque *', '## Titre tapé', '**important**', 'a ** b']) {
      const doc = `${WRITTEN}\n${typed}`;
      const back = marksBack(doc, DESCRIPTION);
      expect(back, typed).toBe(`${DESCRIPTION}\n${typed.replace('•', '- ')}`);
      expect(marksBack(doc, back), typed).toBe(back);
    }
    // Un signe ouvert dans un paragraphe : seul ce paragraphe perd sa mise en forme.
    const open = WRITTEN.replace('Appeler la commission', 'Appeler ** la commission');
    expect(marksBack(open, DESCRIPTION)).toContain('## À prévoir\n\nAppeler ** ');
    expect(marksBack(open, DESCRIPTION)).toContain('- salle ++réservée++\n- [ecrire@exemple.fr](mailto:ecrire@exemple.fr)');
  });

  it('deux changements dans une ligne, ou une espace insécable, gardent le reste', () => {
    expect(marksBack('Joindre la commission avant le 15 janvier matin, voir le plan', 'Appeler **la commission** avant le *15 janvier*, voir le plan')).toBe('Joindre **la commission** avant le *15 janvier* matin, voir le plan');
    expect(marksBack('Attention : relire le dossier lundi', 'Attention\u00a0: **relire** le  *dossier* demain')).toBe('Attention\u00a0: **relire** le  *dossier* lundi');
  });

  it('un document d’avant, avec ses signes, revient dans la description', () => {
    expect(marksBack(DESCRIPTION, DESCRIPTION)).toBe(DESCRIPTION);
    expect(marksBack(DESCRIPTION.replace('la commission', 'le jury'), DESCRIPTION)).toBe(DESCRIPTION.replace('la commission', 'le jury'));
    expect(marksBack('**a\nb** c', '**a\nb** c')).toBe('**a\nb** c');
  });

  it('retrouve toujours le texte du document, quel que soit le changement', () => {
    const roll = dice(7);
    const bits = ['Appeler', '**la commission**', '*demain*', '++vite++', '[le plan](https://exemple.fr/plan)', ' ', ' ', '\n', '\n- ', '\n1. ', '\n## ', '\n\n', 'é', '😀', '*', '**', 'fin.'];
    for (let n = 0; n < 3000; n++) {
      const before = Array.from({ length: 1 + roll(14) }, () => bits[roll(bits.length)]!).join('');
      const w = writtenMarks(before);
      expect(w.text.split('\n').length).toBe(before.split('\n').length);
      if (w.spans) expect(w.spans.map((s) => s.text).join('')).toBe(w.text);
      expect(sameText(writtenMarks(marksBack(w.text, before)).text, w.text), before).toBe(true);
      // Des mots ajoutés ou retirés : le texte de la description, écrit de nouveau, est celui du document.
      const at = roll(w.text.length + 1);
      const changed = w.text.slice(0, at) + ['mot', ' mot ', '\nligne', ''][roll(4)]! + w.text.slice(at + roll(4));
      const again = marksBack(changed, before);
      expect(marksBack(changed, again), JSON.stringify([before, changed])).toBe(again);
      const back = writtenMarks(again).text;
      if (!/[*+#[\]]/.test(changed) && !/(^|\n)\s*(•|\d+\.)/.test(changed)) expect(sameText(back, changed), JSON.stringify([before, changed, back])).toBe(true);
    }
  });

  it('un texte entièrement récrit ne garde aucune mise en forme ; un mot changé, celle du passage', () => {
    const plain = (text: string) => ({ kind: 'text', text });
    const spans = [plain('Appeler '), { kind: 'strong', text: 'la commission' }, plain(' avant midi')];
    expect(respanned(spans, 'Rien à signaler, tout est prêt', plain).every((s) => s.kind === 'text')).toBe(true);
    expect(respanned(spans, 'Joindre la petite commission avant le soir', plain)).toEqual([plain('Joindre '), { kind: 'strong', text: 'la petite commission' }, plain(' avant le soir')]);
    expect(respanned(spans, 'Appeler la\u00a0commission avant midi', plain)[1]).toEqual({ kind: 'strong', text: 'la\u00a0commission' });
  });

  it('ne coupe pas un signe écrit sur deux unités', () => {
    const out = respanned([{ kind: 'strong', text: 'a😀b' }], 'a😁b', (text) => ({ kind: 'text', text }));
    expect(out).toEqual([{ kind: 'strong', text: 'a😁b' }]);
  });
});

describe('D-1493 : ailleurs que dans une fiche', () => {
  it('un compte rendu écrit la description de la réunion sans ses signes', () => {
    const fieldDefs = [{ key: 'description', label: 'Description', type: 'longtext' }, { key: 'notes', label: 'Notes', type: 'longtext' }] as FieldDef[];
    const data = { version: { sections: [] }, meeting: { fields: { description: 'Voir **la salle**\n- un', notes: '**x**' }, fieldDefs, marked: 'description' } } as unknown as MinutesData;
    expect(resolveMinutesScalar('reunion.fields.description', data)).toMatchObject({ text: 'Voir la salle\n• un', spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'strong', text: 'la salle' }, { kind: 'text', text: '\n• un' }] });
    expect(resolveMinutesScalar('reunion.fields.notes', data).text).toBe('**x**');
  });

  it('une valeur reprise des données ne montre pas l’ancien texte', () => {
    const link: NativeLink = { key: 'a', text: 'Rien de pressé', missing: false, spans: [{ kind: 'strong', text: 'Urgent' }] };
    expect(linkedSpans('Objet : Rien de pressé', [link])).toEqual([{ kind: 'text', text: 'Objet : Rien de pressé' }]);
  });
});
