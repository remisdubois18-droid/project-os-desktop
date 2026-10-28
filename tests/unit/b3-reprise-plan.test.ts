/** B3 étape 1 : plan de reprise, noyau pur (aucune base). */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import type { Divergence } from '../../src/core/contracts/api/documents';
import type { BuiltModel } from '../../src/core/documents/sources';
import {
  applyCarriedValues,
  carryOverEventSuffix,
  carryOverSentence,
  parseCarryOver,
  planFields,
  planSlots,
  REUSE_LIMITS,
  slotsAvailability,
  unsavedCopySentence,
} from '../../src/core/documents/reuse';

const text = (key: string, label = key, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: 'text', ...extra });
const enumDef = (key: string, keys: string[], extra: Partial<FieldDef> = {}): FieldDef => ({ key, label: key, type: 'enum', options: keys.map((k) => ({ key: k, label: k.toUpperCase() })), ...extra });
const line = (lines: { key: string }[], key: string) => lines.find((l) => l.key === key) as ReturnType<typeof planFields>[number];

describe('B3 plan des champs', () => {
  const plan = (target: FieldDef[], source: FieldDef[], values: Record<string, never | string | number | boolean | string[] | null>, current = {}) =>
    planFields({ target, source, sourceValues: values, current });

  it('même clé, même type : « sera repris », avec la valeur normalisée', () => {
    const l = line(plan([text('redacteur', 'Rédacteur')], [text('redacteur')], { redacteur: '  Alice ' }), 'redacteur');
    expect(l.state).toBe('will');
    expect(l.value).toBe('Alice');
    expect(l.carriable).toBe(true);
    expect(l.defaultChecked).toBe(true);
  });

  it('valeur vide à la source ou clé absente du type source : « manque », jamais inventée', () => {
    const lines = plan([text('a'), text('b')], [text('a')], { a: '' });
    expect(line(lines, 'a').state).toBe('missing');
    expect(line(lines, 'b').state).toBe('missing');
    expect(line(lines, 'b').carriable).toBe(false);
    expect(line(lines, 'b').value).toBeNull();
  });

  it('champ obligatoire sans valeur à la source : « manque » avec la mention « obligatoire »', () => {
    const l = line(plan([text('a', 'Auteur', { required: true })], [text('a')], {}), 'a');
    expect(l.state).toBe('missing');
    expect(l.reason).toContain('obligatoire');
  });

  it('champ calculé : jamais repris', () => {
    const calc = text('total', 'Total', { formula: { op: 'literal', value: 1 } as never });
    const l = line(plan([calc], [text('total')], { total: 'x' }), 'total');
    expect(l.state).toBe('cannot');
    expect(l.carriable).toBe(false);
    expect(l.reason).toContain('calculé');
  });

  it('option absente de la cible, hors bornes, type différent : « ne peut pas être repris » avec la phrase du noyau', () => {
    const lines = plan(
      [enumDef('niveau', ['bas']), { key: 'n', label: 'N', type: 'number', max: 10 }, { key: 't', label: 'T', type: 'number' }],
      [enumDef('niveau', ['bas', 'haut']), { key: 'n', label: 'N', type: 'number' }, text('t')],
      { niveau: 'haut', n: 50, t: 'abc' },
    );
    expect(line(lines, 'niveau').state).toBe('cannot');
    expect(line(lines, 'niveau').reason).toContain('option inconnue');
    expect(line(lines, 'n').state).toBe('cannot');
    expect(line(lines, 'n').reason).toContain('≤ 10');
    expect(line(lines, 't').state).toBe('cannot');
    expect(line(lines, 't').carriable).toBe(false);
  });

  it('champ « référence » : jamais repris (voie ii), même ligne quel que soit l’élément désigné', () => {
    const ref = (key: string): FieldDef => ({ key, label: 'Responsable', type: 'reference', refType: 'personne' });
    const lines = (v: string) => plan([ref('resp')], [ref('resp')], { resp: v }).filter((l) => l.key === 'resp');
    const a = lines('vivant-id');
    const b = lines('supprime-id');
    const c = lines('autre-projet-id');
    const d = lines('inconnu');
    for (const x of [b, c, d]) expect(x).toEqual(a);
    expect(a[0]!.state).toBe('cannot');
    expect(a[0]!.carriable).toBe(false);
    expect(JSON.stringify(a)).not.toMatch(/vivant-id|supprime-id|autre-projet-id|inconnu/);
    expect(a[0]!.reason).toContain('choisissez-le vous-même');
  });

  it('la cible a déjà une valeur : « diffère » si autre, « déjà identique » si égale', () => {
    const lines = plan([text('a'), text('b')], [text('a'), text('b')], { a: 'X', b: 'Y' }, { a: 'Z', b: 'Y' });
    expect(line(lines, 'a').state).toBe('differs');
    expect(line(lines, 'a').carriable).toBe(true);
    expect(line(lines, 'a').defaultChecked).toBe(false);
    expect(line(lines, 'b').state).toBe('same');
    expect(line(lines, 'b').carriable).toBe(false);
  });

  it('valeur trop longue : « ne peut pas être repris », jamais tronquée', () => {
    const long = 'x'.repeat(REUSE_LIMITS.valueChars + 1);
    const l = line(plan([{ key: 'l', label: 'L', type: 'longtext' }], [{ key: 'l', label: 'L', type: 'longtext' }], { l: long }), 'l');
    expect(l.state).toBe('cannot');
    expect(l.reason).toContain('trop longue');
    expect(l.value).toBeNull();
  });

  it('au-delà du nombre de valeurs reprises par reprise, les suivantes ne sont pas reprises (et c’est dit)', () => {
    const n = REUSE_LIMITS.values + 3;
    const defs = Array.from({ length: n }, (_, i) => text(`k${i}`));
    const values = Object.fromEntries(defs.map((d) => [d.key, 'v']));
    const lines = plan(defs, defs, values);
    expect(lines.filter((l) => l.carriable)).toHaveLength(REUSE_LIMITS.values);
    expect(lines.filter((l) => l.state === 'cannot' && l.reason.includes(String(REUSE_LIMITS.values)))).toHaveLength(3);
  });
});

describe('B3 plan des emplacements', () => {
  const scalar = (slot: string, source: string, label = slot) => ({ kind: 'scalar' as const, slot, source, label });
  const div = (over: Partial<Divergence>): Divergence => ({
    key: over.slot ?? 's', kind: 'document_changed', slot: 's', rowKey: null, column: null, label: 'Objectif', provenance: 'p', source: 'project.fields.objectif', itemId: null,
    documentValue: 'saisi', referenceValue: 'donnée', generatedValue: 'donnée', applicable: true, notApplicableReason: null, ...over,
  });
  const ok = { available: true as const };
  const run = (target: ReturnType<typeof scalar>[], source: ReturnType<typeof scalar>[], divergences: Divergence[], availability: { available: true } | { available: false; reason: string } = ok) =>
    planSlots({ targetBindings: target, sourceBindings: source, divergences, availability });

  it('appariement par source de donnée, pas par nom d’emplacement', () => {
    const r = run([scalar('obj_cible', 'project.fields.objectif')], [scalar('obj_src', 'project.fields.objectif')], [div({ slot: 'obj_src' })]);
    const l = line(r.lines, 'obj_cible');
    expect(l.state).toBe('will');
    expect(l.value).toBe('saisi');
    expect(l.dataValue).toBe('donnée');
  });

  it('écart « both_changed » ou « data_changed » : « diffère » ; valeur identique à la donnée : « déjà identique »', () => {
    const r = run(
      [scalar('a', 'project.fields.a'), scalar('b', 'project.fields.b'), scalar('c', 'project.fields.c')],
      [scalar('a', 'project.fields.a'), scalar('b', 'project.fields.b'), scalar('c', 'project.fields.c')],
      [div({ slot: 'a', source: 'project.fields.a', kind: 'both_changed' }), div({ slot: 'b', source: 'project.fields.b', kind: 'data_changed' })],
    );
    expect(line(r.lines, 'a').state).toBe('differs');
    expect(line(r.lines, 'b').state).toBe('differs');
    expect(line(r.lines, 'b').defaultChecked).toBe(false);
    expect(line(r.lines, 'c').state).toBe('same');
  });

  it('« removed_from_document » : « manque » seulement quand les valeurs d’emplacements sont disponibles', () => {
    const base = [scalar('a', 'project.fields.a')];
    const d = [div({ slot: 'a', source: 'project.fields.a', kind: 'removed_from_document', documentValue: null })];
    expect(line(run(base, base, d).lines, 'a').state).toBe('missing');
    const off = run(base, base, d, { available: false, reason: 'Cette version vient d’un fichier importé.' });
    expect(off.lines.filter((l) => l.kind === 'slot')).toHaveLength(0);
    expect(off.notes.join(' ')).toContain('fichier importé');
  });

  it('seuls les emplacements scalaires « project.* » sont repris ; doc.ref, doc.title, generation.* : jamais, sans ligne', () => {
    const t = [scalar('r', 'doc.ref'), scalar('g', 'generation.date'), scalar('t', 'doc.title')];
    const r = run(t, t, [div({ slot: 'r', source: 'doc.ref' }), div({ slot: 'g', source: 'generation.date' }), div({ slot: 't', source: 'doc.title' })]);
    expect(r.lines).toHaveLength(0);
  });

  it('écart sur un emplacement « doc.fields.<clé> » : ligne « ne peut pas être repris » avec sa raison', () => {
    const b = [scalar('red', 'doc.fields.redacteur', 'Rédacteur')];
    const r = run(b, b, [div({ slot: 'red', source: 'doc.fields.redacteur', label: 'Rédacteur' })]);
    const l = r.lines.find((x) => x.label === 'Rédacteur')!;
    expect(l.state).toBe('cannot');
    expect(l.carriable).toBe(false);
    expect(l.reason).toContain('champ de ce document');
    expect(l.reason).toContain('Reporter dans la donnée');
  });

  it('liste dont la version source porte un écart : une seule ligne par liste', () => {
    const lst = { kind: 'list' as const, slot: 'risques', label: 'Risques' };
    const r = planSlots({
      targetBindings: [lst],
      sourceBindings: [lst],
      availability: ok,
      divergences: [
        div({ slot: 'risques', kind: 'row_added', rowKey: 'R-1', source: null, label: 'Risques — R-1' }),
        div({ slot: 'risques', kind: 'row_removed', rowKey: 'R-2', source: null, label: 'Risques — R-2' }),
        div({ slot: 'risques', kind: 'document_changed', rowKey: 'R-3', column: 'titre', source: 'fields.titre', label: 'Risques — R-3' }),
      ],
    });
    const lists = r.lines.filter((l) => l.kind === 'list');
    expect(lists).toHaveLength(1);
    expect(lists[0]!.state).toBe('cannot');
    expect(lists[0]!.reason).toContain('données du projet');
  });

  it('deux emplacements sources de même donnée mais de valeurs différentes : ambigu, non repris, dit', () => {
    const s = [scalar('a', 'project.fields.x'), scalar('b', 'project.fields.x')];
    const r = run([scalar('t', 'project.fields.x')], s, [div({ slot: 'a', source: 'project.fields.x', documentValue: 'V1' }), div({ slot: 'b', source: 'project.fields.x', documentValue: 'V2' })]);
    const l = line(r.lines, 't');
    expect(l.state).toBe('cannot');
    expect(l.reason).toContain('plusieurs');
    expect(l.carriable).toBe(false);
  });

  it('un emplacement frère resté à la donnée alors que l’autre a été modifié : ambigu aussi', () => {
    const s = [scalar('a', 'project.fields.x'), scalar('b', 'project.fields.x')];
    const r = run([scalar('t', 'project.fields.x')], s, [div({ slot: 'a', source: 'project.fields.x', documentValue: 'V1' })]);
    expect(line(r.lines, 't').state).toBe('cannot');
  });

  it('donnée absente du document d’origine : l’emplacement de la cible reste « manque » (jamais inventé)', () => {
    const r = run([scalar('t', 'project.fields.autre')], [scalar('a', 'project.fields.x')], []);
    expect(line(r.lines, 't').state).toBe('missing');
  });

  it('valeur saisie sur une donnée que le nouveau modèle ne relie pas : dite, non reprise', () => {
    const r = run([scalar('t', 'project.fields.autre')], [scalar('a', 'project.fields.x')], [div({ slot: 'a', source: 'project.fields.x', label: 'Objectif' })]);
    const l = r.lines.find((x) => x.label === 'Objectif')!;
    expect(l.state).toBe('cannot');
    expect(l.reason).toContain('modèle');
  });

  it('valeur d’emplacement trop longue : « valeur trop longue », jamais tronquée', () => {
    const b = [scalar('a', 'project.fields.a')];
    const r = run(b, b, [div({ slot: 'a', source: 'project.fields.a', documentValue: 'x'.repeat(REUSE_LIMITS.valueChars + 1) })]);
    expect(line(r.lines, 'a').state).toBe('cannot');
    expect(line(r.lines, 'a').reason).toContain('trop longue');
    expect(line(r.lines, 'a').value).toBeNull();
  });
});

describe('B3 disponibilité d’après la lignée', () => {
  const v = (version: number, source: 'generated' | 'imported' | 'external') => ({ version, source });
  it('cible générée, ou externe suivant une générée : disponibles', () => {
    expect(slotsAvailability([v(1, 'generated')], 1, true).available).toBe(true);
    expect(slotsAvailability([v(1, 'generated'), v(2, 'external')], 2, true).available).toBe(true);
  });
  it('cible importée, ou externe issue d’une importée, ou aucune générée : non disponibles avec une phrase', () => {
    const a = slotsAvailability([v(1, 'generated'), v(2, 'imported')], 2, true);
    expect(a.available).toBe(false);
    expect('reason' in a && a.reason).toContain('importé');
    expect(slotsAvailability([v(1, 'imported')], 1, true).available).toBe(false);
    expect(slotsAvailability([v(1, 'generated'), v(2, 'imported'), v(3, 'external')], 3, true).available).toBe(false);
  });
  it('format qui ne se relit pas : non disponibles', () => {
    expect(slotsAvailability([v(1, 'generated')], 1, false).available).toBe(false);
  });
  it('une génération postérieure à la cible n’entre pas dans la lignée', () => {
    expect(slotsAvailability([v(1, 'imported'), v(2, 'generated')], 1, true).available).toBe(false);
  });
});

describe('B3 application au modèle de rendu', () => {
  const built = (): BuiltModel => ({
    model: { scalars: { a: { text: null, label: 'A' }, b: { text: 'donnée', label: 'B' } }, lists: {} },
    values: {
      a: { text: null, raw: null, source: 'project.fields.a', provenance: 'p', itemId: null, label: 'A', reason: 'Valeur absente' },
      b: { text: 'donnée', raw: 'donnée', source: 'project.fields.b', provenance: 'p', itemId: null, label: 'B', reason: null },
    },
    rows: {},
    missing: [{ slot: 'a', rowKey: null, column: null, label: 'A', reason: 'Valeur absente' }],
  });
  it('remplace le texte, retire l’entrée des valeurs absentes, laisse `values` à la donnée', () => {
    const src = built();
    const out = applyCarriedValues(src, { a: 'saisi A', b: 'saisi B' });
    expect(out.model.scalars.a!.text).toBe('saisi A');
    expect(out.model.scalars.b!.text).toBe('saisi B');
    expect(out.missing).toHaveLength(0);
    expect(out.values).toEqual(src.values);
    expect(src.model.scalars.a!.text).toBeNull();
  });
  it('ignore un emplacement inconnu du modèle', () => {
    const out = applyCarriedValues(built(), { zz: 'x' });
    expect(out.model.scalars.zz).toBeUndefined();
  });
});

describe('B3 trace de la reprise', () => {
  const trace = { fromRef: 'DOC-3', fromVersion: 2, values: [{ key: 'obj', label: 'Objectif', kind: 'slot' as const }, { key: 'echeance', label: 'Échéance', kind: 'field' as const }] };
  it('garde stricte : la trace valide passe telle quelle', () => {
    expect(parseCarryOver({ carryOver: trace })).toEqual(trace);
  });
  it.each([
    ['report absent', null],
    ['report non objet', 'texte'],
    ['carryOver absent', {}],
    ['référence non textuelle', { carryOver: { ...trace, fromRef: 42 } }],
    ['référence trop longue', { carryOver: { ...trace, fromRef: 'D'.repeat(500) } }],
    ['numéro de version faux', { carryOver: { ...trace, fromVersion: -1 } }],
    ['numéro non entier', { carryOver: { ...trace, fromVersion: 1.5 } }],
    ['entrée de type faux', { carryOver: { ...trace, values: [{ key: 1, label: 'x', kind: 'slot' }] } }],
    ['genre inconnu', { carryOver: { ...trace, values: [{ key: 'a', label: 'x', kind: 'autre' }] } }],
    ['libellé d’un Mo', { carryOver: { ...trace, values: [{ key: 'a', label: 'x'.repeat(1_000_000), kind: 'slot' }] } }],
    ['10 000 entrées', { carryOver: { ...trace, values: Array.from({ length: 10_000 }, (_, i) => ({ key: `k${i}`, label: 'x', kind: 'slot' })) } }],
    ['champ en plus', { carryOver: { ...trace, texte: 'valeur' } }],
    ['entrée avec un champ en plus', { carryOver: { ...trace, values: [{ key: 'a', label: 'x', kind: 'slot', value: 'secret' }] } }],
    ['aucune entrée', { carryOver: { ...trace, values: [] } }],
  ])('garde stricte : %s → null', (_n, raw) => {
    expect(parseCarryOver(raw)).toBeNull();
  });

  it('phrases : accord par `plural`, aucun « (s) », aucun texte de valeur', () => {
    const s = carryOverSentence(trace);
    expect(s).toBe('2 valeurs reprises du document DOC-3 (version 2) : Objectif, Échéance.');
    const one = carryOverSentence({ ...trace, values: [trace.values[0]!] });
    expect(one).toBe('1 valeur reprise du document DOC-3 (version 2) : Objectif.');
    const suffix = carryOverEventSuffix(trace);
    expect(suffix).toContain('2 valeurs reprises');
    expect(suffix).toContain('DOC-3');
    for (const x of [s, one, suffix]) expect(x).not.toMatch(/\(s\)/);
    const many = carryOverSentence({ ...trace, values: Array.from({ length: 14 }, (_, i) => ({ key: `k${i}`, label: `L${i}`, kind: 'slot' as const })) });
    expect(many).toContain('et 4 autres');
    expect(many.length).toBeLessThan(400);
  });

  it('phrase de la copie de travail non enregistrée : celle du bouton « Enregistrer comme version N »', () => {
    expect(unsavedCopySentence(4)).toContain('Enregistrer comme version 4');
  });
});
