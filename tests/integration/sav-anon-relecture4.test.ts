/**
 * Chantier SAV-ANON-COURRIELS — cinquième passage de l'export anonymisé (intégration D-260) : constats d'une relecture
 * indépendante du quatrième passage (« à corriger ») et décisions de l'orchestrateur (le plus strict, en attendant le
 * propriétaire), dans `backup/anonymize.ts` :
 * 1. élision placée juste après un échappement d'un JSON rangé en texte (« \nl’Association ») ;
 * 2. nom entre apostrophes, ou suivi d'une apostrophe (« ’s » compris) ;
 * 3. nom suivi d'un trait d'union ; un nombre collé à un trait d'union reste ;
 * 4. clé d'un objet qui porte un nom relevé : remplacée par `deep`, deux clés gardées (suffixe) ;
 * 5. nom de plusieurs mots : toutes casses, tous blancs entre les mots, apostrophe U+02BC d'une élision ; une autre casse du
 *    nom d'un compte reçoit le numéro de ce compte ;
 * 6. segment d'un identifiant technique (constat écrit) ;
 * 7. date aaaa_mm_jj ; 8. nom de l'exportateur protégé dans ses autres écritures ; 9. espace gardée entre deux portées qui
 *    se chevauchent ; coût borné sur un long texte.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { methodeEssai } from '../fixtures/bao12/methode';
import { PSEUDONYM, anonymizerOver, dump, openSpace, type Space } from './sav-anon-commun';

const connection = (username: string, label = 'Suivi du lot') => ({
  id: newId(),
  label,
  remote: JSON.stringify({ kind: 'webdav', url: 'https://nuage.exemple.test/dav/suivi.csv', auth: 'basic', username }),
  config: '{}',
  file_path: 'https://nuage.exemple.test/dav/suivi.csv',
  created_by: 'Bernard',
});

function parties(list: { title: string; fields?: Record<string, unknown> }[]) {
  const def = methodeEssai();
  const project = { id: newId(), methodKey: def.key, methodVersion: def.version, fields: {} };
  const items = list.map((p) => ({ id: newId(), projectId: project.id, typeKey: 'partie_prenante', title: p.title, fields: p.fields ?? {}, origin: { kind: 'manual' } }));
  return { items, sections: { methods: [{ key: def.key, version: def.version, definition: def } as never], projects: [project as never], items: items as never } };
}

describe('cinquième passage — élision après un échappement, apostrophes, trait d’union, clés, casse et blancs', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  const base = () => {
    const { items, sections } = parties([{ title: 'Association des riverains' }, { title: 'Octave Lemarchand' }, { title: 'Élus' }, { title: 'Lemarchand' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const [asso, octave, elus, lemarchand] = items.map((i) => a.deep(i).title as string);
    for (const p of [asso, octave, elus, lemarchand]) expect(p).toMatch(PSEUDONYM);
    return { a, asso: asso!, octave: octave!, elus: elus!, lemarchand: lemarchand! };
  };

  it('1 — élision juste après un échappement d’un JSON rangé en texte : le nom est remplacé, le JSON se relit', () => {
    const { a, asso, octave } = base();
    const stored = JSON.stringify({ t: "Bonjour,\nl’Association des riverains\nd’Octave Lemarchand\tqu'Octave Lemarchand" });
    const out = a.text(stored);
    expect(JSON.parse(out)).toEqual({ t: `Bonjour,\nl’${asso}\nd’${octave}\tqu'${octave}` });
    // Apostrophe ouvrante juste après un échappement.
    expect(JSON.parse(a.text(JSON.stringify({ t: "Dossier\n'Octave Lemarchand' clos" })))).toEqual({ t: `Dossier\n'${octave}' clos` });
    // Témoin : hors d'un JSON, « \n » écrit en toutes lettres devant une élision n'est pas un échappement.
    expect(a.text('C:\\nl’Élus')).toBe('C:\\nl’Élus');
  });

  it('2 — nom entre apostrophes, ou suivi d’une apostrophe puis d’un non-mot ou de « s » en fin de mot : remplacé', () => {
    const { a, octave, elus } = base();
    expect(a.text("le dossier 'Octave Lemarchand' est clos")).toBe(`le dossier '${octave}' est clos`);
    expect(a.text('dossier ‘Octave Lemarchand’ clos')).toBe(`dossier ‘${octave}’ clos`);
    expect(a.text("Octave Lemarchand's file")).toBe(`${octave}'s file`);
    expect(a.text('Octave Lemarchand’s')).toBe(`${octave}’s`);
    expect(a.text('l’avis d’Octave Lemarchand’')).toBe(`l’avis d’${octave}’`);
    expect(a.text("('Élus')")).toBe(`('${elus}')`);
    // Témoins : apostrophe précédée d'une lettre (hors élision), ou suivie d'un autre mot que « s » : le nom reste.
    for (const kept of ['prud’Élus', 'aujourd’Élus', "x'Élus", 'Élus’il', "Élus'sa", 'l’Élusive']) expect(a.text(kept), kept).toBe(kept);
  });

  it('3 — nom suivi d’un trait d’union : remplacé ; un nombre relevé collé à un trait d’union reste (dates)', () => {
    const { a, octave, elus, lemarchand } = base();
    expect(a.text('CR-Octave Lemarchand-v2.docx')).toBe(`CR-${octave}-v2.docx`);
    expect(a.text('Octave Lemarchand-Dupuis')).toBe(`${octave}-Dupuis`);
    expect(a.text('Mme Lemarchand-Dupuis')).toBe(`Mme ${lemarchand}-Dupuis`);
    expect(a.text('CR_Élus-locaux')).toBe(`CR_${elus}-locaux`);
    const n = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233', '2026')])]);
    expect(n.text('104233')).toMatch(PSEUDONYM);
    for (const kept of ['2026-11-19', '19-11-2026', '2025-2026', 'REF-104233', '104233-fiche.pdf']) expect(n.text(kept), kept).toBe(kept);
  });

  it('4 — clé d’un objet qui porte un nom relevé : remplacée par `deep` ; deux clés sous le même pseudonyme restent deux clés', () => {
    const { a, octave } = base();
    expect(a.deep({ 'Octave Lemarchand': 'x', k: 1 })).toEqual({ [octave]: 'x', k: 1 });
    expect(a.deep([{ votes: { 'Octave Lemarchand': 2, Autre: 1 } }])).toEqual([{ votes: { [octave]: 2, Autre: 1 } }]);
    // Comme dans un JSON rangé en texte.
    expect(a.text(JSON.stringify({ 'Octave Lemarchand': 'x' }))).toBe(JSON.stringify({ [octave]: 'x' }));
    // Deux clés (et une clé déjà égale au pseudonyme) : aucune n'écrase l'autre, suffixe dans l'ordre des clés.
    const out = a.deep({ 'Octave Lemarchand': 1, 'OCTAVE LEMARCHAND': 2, [octave]: 3 }) as Record<string, number>;
    expect(out).toEqual({ [`${octave} (2)`]: 1, [`${octave} (3)`]: 2, [octave]: 3 });
    expect(Object.keys(out)).toEqual([`${octave} (2)`, `${octave} (3)`, octave]);
  });

  it('5 — nom de plusieurs mots : toutes casses, tous blancs entre les mots, apostrophe U+02BC ; un mot seul garde sa casse exacte', () => {
    const { a, octave, elus, asso } = base();
    for (const written of ['OCTAVE LEMARCHAND', 'octave lemarchand', 'Octave\u00A0Lemarchand', 'Octave\u202FLemarchand', 'Octave  Lemarchand', 'Octave\tLemarchand', 'Octave\nLemarchand', 'Octave \r\n  Lemarchand', 'Octave\\nLemarchand']) {
      expect(a.text(`Avis de ${written} rendu.`), JSON.stringify(written)).toBe(`Avis de ${octave} rendu.`);
    }
    expect(a.text('ASSOCIATION DES\u00A0RIVERAINS')).toBe(asso);
    expect(JSON.parse(a.text(JSON.stringify({ t: 'Avis de Octave\nLemarchand rendu' })))).toEqual({ t: `Avis de ${octave} rendu` });
    expect(a.text('L’avis dʼOctave Lemarchand et lʼÉlus')).toBe(`L’avis dʼ${octave} et lʼ${elus}`);
    // Un mot seul : écriture exacte (limite écrite).
    for (const kept of ['ÉLUS', 'élus', 'Octave et Lemarchand2', 'OctaveLemarchand']) expect(a.text(kept), kept).toBe(kept);
    // Barre oblique échappée devant « n » : ce n'est pas un blanc.
    expect(a.text('Octave\\\\nLemarchand2')).toBe('Octave\\\\nLemarchand2');
  });

  it('5 — une autre casse du nom d’un compte reçoit le numéro de ce compte (texte, champ « personne », titre)', async () => {
    await sp.app.call('access.createAccount', { name: 'Jean DUPONT' });
    await sp.app.call('access.createAccount', { name: 'Dupuis' });
    const { items, sections } = parties([
      { title: 'Jean Dupont', fields: { personne: 'Jean Dupont' } },
      { title: 'Riverain du lot 4', fields: { personne: 'jean dupont' } },
      { title: 'DUPUIS', fields: { personne: 'DUPUIS' } },
    ]);
    const a = anonymizerOver(sp.app, [], sections);
    const compte = a.text('Jean DUPONT');
    expect(compte).toMatch(PSEUDONYM);
    for (const written of ['Jean Dupont', 'jean dupont', 'JEAN DUPONT', 'Jean  dupont']) expect(a.text(written), written).toBe(compte);
    const out = items.map((i) => a.deep(i));
    expect(out[0]!.title).toBe(compte);
    expect(out[0]!.fields.personne).toBe(compte);
    expect(out[1]!.fields.personne).toBe(compte);
    // Nom d'un seul mot : l'autre casse écrite dans une position de personne reçoit le numéro du compte, sous cette écriture exacte.
    const dupuis = a.text('Dupuis');
    expect(dupuis).toMatch(PSEUDONYM);
    expect(out[2]!.title).toBe(dupuis);
    expect(a.text('Voir DUPUIS demain.')).toBe(`Voir ${dupuis} demain.`);
    expect(a.text('Voir dupuis demain.')).toBe('Voir dupuis demain.');
  });

  it('6 — constat écrit : un titre égal à un segment d’un identifiant technique y est remplacé (clé et valeur)', () => {
    const { sections } = parties([{ title: 'people' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const p = a.text('people');
    expect(p).toMatch(PSEUDONYM);
    expect(a.text('people_aliases')).toBe(`${p}_aliases`);
    expect(a.deep({ name: 'people_aliases', columns: ['people_id'], rows: [{ people_id: 1, people: 'x' }] })).toEqual({ name: `${p}_aliases`, columns: [`${p}_id`], rows: [{ [`${p}_id`]: 1, [p]: 'x' }] });
  });

  it('7 — date à « _ » (aaaa_mm_jj, jj_mm_aaaa) : un libellé de quatre chiffres ne l’abîme pas ; hors de ces formes, remplacé', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('bernard.lot', '2026')])]);
    const p = a.text('2026');
    expect(p).toMatch(PSEUDONYM);
    for (const kept of ['export_2026_11_19.json', 'export_19_11_2026.json', '2026_01_05', 'CR_2026_3_7_v2']) expect(a.text(kept), kept).toBe(kept);
    expect(a.text('lot_2026_v2')).toBe(`lot_${p}_v2`);
    expect(a.text('export_2026_13_19.json')).toBe(`export_${p}_13_19.json`);
    expect(a.text('export_2026_11.json')).toBe(`export_${p}_11.json`);
  });

  it('9 — deux portées qui se chevauchent : l’espace entre elles reste', () => {
    const { sections } = parties([{ title: 'Octave Lemarchand' }, { title: 'Lemarchand Vasseur' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const [o, v] = [a.text('Octave Lemarchand'), a.text('Lemarchand Vasseur')];
    expect(o).not.toBe(v);
    // Le second nom commence à l'intérieur du premier : les deux pseudonymes, le blanc qui les sépare gardé.
    expect(a.text('Voir Octave Lemarchand Vasseur demain')).toBe(`Voir ${o} ${v} demain`);
    expect(a.text('Voir OCTAVE Lemarchand Vasseur demain')).toBe(`Voir ${o} ${v} demain`);
    expect(a.text('OCTAVE Lemarchand\u00A0Vasseur')).toBe(`${o}\u00A0${v}`);
    expect(JSON.parse(a.text(JSON.stringify({ t: 'Octave Lemarchand\nVasseur' })))).toEqual({ t: `${o}\n${v}` });
  });

  it('coût : 200 000 caractères avec les formes nouvelles, lus sans délai sensible', () => {
    const { a, octave } = base();
    const unit = `d’OCTAVE  LEMARCHAND, 'Octave Lemarchand', Octave\u00A0Lemarchand-v2, Octave Lemarchand’s, l’Élus ; `;
    const long = unit.repeat(Math.ceil(200_000 / unit.length));
    expect(long.length).toBeGreaterThanOrEqual(200_000);
    let started = Date.now();
    const out = a.text(long);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(out).not.toMatch(/lemarchand/i);
    expect(out.startsWith(`d’${octave}, '${octave}', ${octave}-v2, ${octave}’s, l’`)).toBe(true);
    // Formes qui n'aboutissent pas : premier mot suivi de blancs sans fin, élisions, apostrophes et échappements en série.
    const hostile = [
      `Octave${' '.repeat(200_000)}x`,
      'Octave \t'.repeat(70_000),
      'l’'.repeat(100_000),
      "'".repeat(200_000),
      'Octave Lemarchand-'.repeat(12_000).replace(/Lemarchand/g, 'Lemarchan'),
      JSON.stringify({ t: '\nl’'.repeat(60_000) }),
      JSON.stringify({ t: '\\'.repeat(100_000) + '\nl’Octave' }),
    ];
    for (const h of hostile) {
      started = Date.now();
      a.text(h);
      expect(Date.now() - started, h.slice(0, 20)).toBeLessThan(5_000);
    }
    // Clés : un long objet passe par `deep` sans délai sensible.
    const wide = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i} Octave Lemarchand`, i]));
    started = Date.now();
    const keys = Object.keys(a.deep(wide));
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(keys[0]).toBe(`k0 ${octave}`);
    expect(new Set(keys).size).toBe(20_000);
  });
});

describe('cinquième passage — le compte exportateur garde son nom dans ses autres écritures', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
    const noemie = await sp.app.call('access.createAccount', { name: 'Noémie Durand' });
    const admin = (await sp.app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await sp.app.call('access.assign', { accountId: noemie.id, roleId: admin.id, scope: { kind: 'workspace' } });
    await sp.app.call('access.selectAccount', { accountId: noemie.id });
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('8 — autre casse, autres blancs, apostrophe derrière, échappement devant : le nom reste entier ; ce qui n’est pas protégé', () => {
    const { items, sections } = parties([{ title: 'Durand' }, { title: 'Noémie' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const [d, n] = items.map((i) => a.deep(i).title as string);
    expect(d).toMatch(PSEUDONYM);
    expect(n).toMatch(PSEUDONYM);
    for (const kept of ['Noémie Durand', 'NOÉMIE Durand', 'Noémie DURAND', 'Noémie  Durand', 'Noémie\u00A0Durand', 'Noémie\nDurand', 'Mme Noémie Durand’s', "'Noémie Durand'", 'd’Noémie Durand', 'CR_Noémie Durand_v2']) {
      expect(a.text(kept), JSON.stringify(kept)).toBe(kept);
    }
    expect(a.text("Noémie Durand's Durand")).toBe(`Noémie Durand's ${d}`);
    expect(JSON.parse(a.text(JSON.stringify({ t: 'Relu par\nNoémie Durand, puis Durand' })))).toEqual({ t: `Relu par\nNoémie Durand, puis ${d}` });
    // Ce qui reste non protégé (limites écrites) : collé à un trait d'union, mots dans un autre ordre, un mot seul.
    expect(a.text('Anne-Noémie Durand')).toBe(`Anne-${n} ${d}`);
    expect(a.text('Noémie Durand-Petit')).toBe(`${n} ${d}-Petit`);
    expect(a.text('Durand, Noémie')).toBe(`${d}, ${n}`);
  });

  it('9 — nom de l’exportateur à cheval sur un titre relevé : l’espace reste, le nom n’est protégé que s’il est écrit à part', () => {
    const { sections } = parties([{ title: 'Marie Noémie' }, { title: 'Durand Anne' }, { title: 'Durand' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const [m, da, d] = [a.text('Marie Noémie'), a.text('Durand Anne'), a.text('Durand')];
    for (const p of [m, da, d]) expect(p).toMatch(PSEUDONYM);
    expect(a.text('Marie Noémie Durand')).toBe(`${m} ${d}`);
    expect(a.text('Noémie Durand Anne')).toBe(`Noémie Durand ${da}`);
  });
});
