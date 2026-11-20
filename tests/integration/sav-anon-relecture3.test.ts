/**
 * Chantier SAV-ANON-COURRIELS — quatrième passage de l'export anonymisé (intégration D-260), constats d'une relecture
 * indépendante (« à corriger ») corrigés dans `backup/anonymize.ts` :
 * 1. un nom ou un titre écrit juste après une élision (« l’ », « d’ », « qu' »…), collé derrière « _ » ou « - », ou suivi de
 *    « _ », est remplacé ;
 * 2. un titre de partie prenante qui est aussi la personne choisie, dans une autre casse que le nom d'un compte, est relevé ;
 * 3. mineurs : nom de l'exportateur protégé dans un texte ; « 2026/11 » et « 2026–2027 » protégés comme des dates ; lectures
 *    d'un JSON qui n'aboutissent pas comptées dans la borne ; limites constatées (liste de matricules, valeur de structure).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { methodeEssai } from '../fixtures/bao12/methode';
import { PSEUDONYM, anonymizerOver, dump, openSpace, type Space } from './sav-anon-commun';

/** Connexion dont l'identifiant de connexion est `username` et le libellé `label` (relevés par l'export anonymisé). */
const connection = (username: string, label = 'Suivi du lot') => ({
  id: newId(),
  label,
  remote: JSON.stringify({ kind: 'webdav', url: 'https://nuage.exemple.test/dav/suivi.csv', auth: 'basic', username }),
  config: '{}',
  file_path: 'https://nuage.exemple.test/dav/suivi.csv',
  created_by: 'Bernard',
});

/** Sections d'un projet de la méthode d'essai avec des parties prenantes données (titre, champs). */
function parties(list: { title: string; fields?: Record<string, unknown> }[]) {
  const def = methodeEssai();
  const project = { id: newId(), methodKey: def.key, methodVersion: def.version, fields: {} };
  const items = list.map((p) => ({ id: newId(), projectId: project.id, typeKey: 'partie_prenante', title: p.title, fields: p.fields ?? {}, origin: { kind: 'manual' } }));
  return { items, sections: { methods: [{ key: def.key, version: def.version, definition: def } as never], projects: [project as never], items: items as never } };
}

describe('quatrième passage — élision, « _ », « - », titre qui est la personne choisie, dates, borne des lectures', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('1 — nom ou titre après une élision, ou collé à « _ » ou « - » : remplacé, l’élision reste écrite', () => {
    const { items, sections } = parties([{ title: 'Association des riverains' }, { title: 'Octave Lemarchand' }, { title: 'Élus' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const [asso, octave, elus] = items.map((i) => a.deep(i).title);
    for (const p of [asso, octave, elus]) expect(p).toMatch(PSEUDONYM);
    // Les cinq exemples de la relecture.
    expect(a.text('Écrire à l’Association des riverains.')).toBe(`Écrire à l’${asso}.`);
    expect(a.text('Avis d’Octave Lemarchand')).toBe(`Avis d’${octave}`);
    expect(a.text("Dire qu'Octave Lemarchand vient.")).toBe(`Dire qu'${octave} vient.`);
    expect(a.text('Réunion avec l’Élus')).toBe(`Réunion avec l’${elus}`);
    expect(a.text('CR_Octave Lemarchand.docx')).toBe(`CR_${octave}.docx`);
    // Toutes casses, les deux apostrophes, mots en « qu’ », « - ».
    expect(a.text("L'Association des riverains")).toBe(`L'${asso}`);
    expect(a.text('QU’Octave Lemarchand')).toBe(`QU’${octave}`);
    expect(a.text('Jusqu’Octave Lemarchand, puis lorsqu’Octave Lemarchand')).toBe(`Jusqu’${octave}, puis lorsqu’${octave}`);
    for (const e of ['l', 'd', 'j', 'm', 'n', 's', 't', 'c', 'qu']) expect(a.text(`${e}’Élus`), e).toBe(`${e}’${elus}`);
    expect(a.text('note-Octave Lemarchand.docx')).toBe(`note-${octave}.docx`);
    // Suivi de « _ » : remplacé lui aussi (nom de fichier).
    expect(a.text('2026-11-19_CR_Élus_v2')).toBe(`2026-11-19_CR_${elus}_v2`);
    expect(a.text('Octave Lemarchand_CR.docx')).toBe(`${octave}_CR.docx`);
    // Témoins : une apostrophe qui n'est pas une élision n'ouvre pas le mot ; suivi d'une lettre, le nom reste.
    expect(a.text('prud’Élus')).toBe('prud’Élus');
    expect(a.text('l’Élusive')).toBe('l’Élusive');
    // Cinquième passage (décision de l'orchestrateur) : suivi de « - », le nom est remplacé lui aussi.
    expect(a.text('CR_Élus-locaux')).toBe(`CR_${elus}-locaux`);
  });

  it('1 — nombre relevé : remplacé après « _ » ; jamais après « - » (date à tirets, plage : limite écrite)', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233', '2026')])]);
    const p = a.text('104233');
    expect(p).toMatch(PSEUDONYM);
    expect(a.text('fiche_104233.pdf')).toBe(`fiche_${p}.pdf`);
    expect(a.text('104233_fiche.pdf')).toBe(`${p}_fiche.pdf`);
    for (const kept of ['19-11-2026', '2025-2026', 'REF-104233', '2026-11-19']) expect(a.text(kept), kept).toBe(kept);
  });

  it('2 — titre qui est aussi la personne choisie, dans une autre casse que le nom d’un compte : titre, champ et événement remplacés', async () => {
    await sp.app.call('access.createAccount', { name: 'Jean DUPONT' });
    const { items, sections } = parties([{ title: 'Jean Dupont', fields: { personne: 'Jean Dupont' } }]);
    const item = items[0]!;
    const event = { id: newId(), entityKind: 'label', entityId: item.id, action: 'label.attached', actorName: 'Bernard', changes: [], data: { ref: 'PP-1', title: 'Jean Dupont', summary: 'PP-1 : étiquette posée' } };
    const a = anonymizerOver(sp.app, [], { ...sections, events: [event as never] });
    const compte = a.text('Jean DUPONT');
    expect(compte).toMatch(PSEUDONYM);
    const out = a.deep(item);
    // Cinquième passage : l'autre casse reçoit le numéro du compte.
    expect(out.title).toBe(compte);
    expect(out.fields.personne).toBe(out.title);
    expect(a.deep(event).data.title).toBe(out.title);
    expect(a.text('Voir Jean Dupont demain.')).toBe(`Voir ${out.title} demain.`);
    // Le champ « personne » seul (sans titre), dans une autre casse que le compte : relevé lui aussi.
    const seul = parties([{ title: 'Riverain du lot 4', fields: { personne: 'jean dupont' } }]);
    const b = anonymizerOver(sp.app, [], seul.sections);
    expect(b.text('Jean DUPONT')).toMatch(PSEUDONYM);
    expect(b.deep(seul.items[0]!).fields.personne).toBe(b.text('Jean DUPONT'));
  });

  it('3 — « 2026/11 » (aaaa/mm) et « 2026–2027 » (tiret demi-cadratin) : la date reste entière ; hors de ces formes, remplacé', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('bernard.lot', '2026')])]);
    const p = a.text('2026');
    expect(p).toMatch(PSEUDONYM);
    for (const kept of ['2026/11', 'Version 2026/11.', 'Bilan 2026/3 remis', '2026–2027', 'Exercice 2026–2027.', 'Exercice 2025–2026 clos']) expect(a.text(kept), kept).toBe(kept);
    expect(a.text('Voir /dav/2026/11/suivi.csv')).toBe(`Voir /dav/${p}/11/suivi.csv`);
    expect(a.text('Lot 2026/13')).toBe(`Lot ${p}/13`);
    expect(a.text('Postes 2026–3100')).toBe(`Postes ${p}–3100`);
    expect(a.text('Postes 3100–2026')).toBe(`Postes 3100–${p}`);
  });

  it('3 — limite écrite : « 104233,12 » dans une liste de matricules est pris pour un montant, le matricule reste', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    expect(a.text('104233')).toMatch(PSEUDONYM);
    expect(a.text('Matricules : 104233,12, 15')).toBe('Matricules : 104233,12, 15');
  });

  it('3 — objet JSON écrit dans un texte : les lectures qui n’aboutissent pas comptent dans la borne des 200 essais', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    const p = a.text('104233');
    // Sous la borne : l'objet est lu comme un JSON, le nombre nu reste.
    expect(a.text(`${'{ '.repeat(150)}{"size":104233}`)).toBe(`${'{ '.repeat(150)}{"size":104233}`);
    // Au-delà de 200 accolades ouvertes jamais refermées : la lecture s'arrête, le reste est un texte libre (remplacé).
    expect(a.text(`${'{ '.repeat(300)}{"size":104233}`)).toBe(`${'{ '.repeat(300)}{"size":${p}}`);
    // Coût borné : un long texte d'accolades ouvertes est lu sans délai sensible.
    const started = Date.now();
    expect(a.text(`${'{'.repeat(60_000)} 104233`)).toBe(`${'{'.repeat(60_000)} ${p}`);
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it('3 — constat : toute chaîne est traitée quelle que soit sa clé, valeur de structure comprise ; cinquième passage : la clé aussi', () => {
    const { sections } = parties([{ title: 'people' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const p = a.text('people');
    expect(p).toMatch(PSEUDONYM);
    expect(a.deep({ name: 'people', columns: ['id', 'people'], state: 'people', people: 'x' })).toEqual({ name: p, columns: ['id', p], state: p, [p]: 'x' });
  });
});

describe('quatrième passage — le compte exportateur garde son nom, même si un titre est un mot de ce nom', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
    const noemie = await sp.app.call('access.createAccount', { name: 'Noémie Durand' });
    const admin = (await sp.app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await sp.app.call('access.assign', { accountId: noemie.id, roleId: admin.id, scope: { kind: 'workspace' } });
    await sp.app.call('access.selectAccount', { accountId: noemie.id });
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('titre « Durand », exportateur « Noémie Durand » : le nom entier reste, le titre seul est remplacé', () => {
    const { items, sections } = parties([{ title: 'Durand' }]);
    const a = anonymizerOver(sp.app, [], sections);
    const p = a.deep(items[0]!).title;
    expect(p).toMatch(PSEUDONYM);
    expect(a.text('Noémie Durand')).toBe('Noémie Durand');
    expect(a.deep({ exportedBy: { name: 'Noémie Durand' } })).toEqual({ exportedBy: { name: 'Noémie Durand' } });
    expect(a.text('Rapport de Noémie Durand, relu par Durand.')).toBe(`Rapport de Noémie Durand, relu par ${p}.`);
    expect(a.text('CR_Noémie Durand_v2.docx, avis d’Noémie Durand')).toBe('CR_Noémie Durand_v2.docx, avis d’Noémie Durand');
    expect(a.text(JSON.stringify({ by: 'Noémie Durand', pour: 'Durand' }))).toBe(JSON.stringify({ by: 'Noémie Durand', pour: p }));
    // Cinquième passage : une autre casse du nom est protégée elle aussi. Limite écrite : collé derrière « - », il ne l'est pas.
    expect(a.text('NOÉMIE Durand')).toBe('NOÉMIE Durand');
    expect(a.text('Anne-Noémie Durand')).toBe(`Anne-Noémie ${p}`);
  });
});
