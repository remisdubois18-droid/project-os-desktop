/** B4 étape 1 : reprise depuis un autre projet, noyau pur (aucune base). */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import {
  carryOverEventSuffix,
  carryOverSentence,
  checkOtherProjectSource,
  OTHER_PROJECT_NOTE,
  parseCarryOver,
  planFields,
  REFERENCE_FIELD_REASON,
  REUSE_LIMITS,
  type CarryOverTrace,
} from '../../src/core/documents/reuse';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const text = (key: string, label = key, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: 'text', ...extra });
const enumDef = (key: string, keys: string[]): FieldDef => ({ key, label: key, type: 'enum', options: keys.map((k) => ({ key: k, label: k.toUpperCase() })) });
const line = (lines: { key: string }[], key: string) => lines.find((l) => l.key === key) as ReturnType<typeof planFields>[number];
const trace = (over: Record<string, unknown> = {}) => ({
  kind: 'other_project', fromVersion: 3, values: [{ key: 'auteur', label: 'Auteur', kind: 'field' }, { key: 'echeance', label: 'Échéance', kind: 'field' }], source: { projectId: A, documentId: B }, ...over,
});

describe('B4 (a) plan des champs entre deux versions de méthode (caractérisation : planFields inchangé)', () => {
  const plan = (target: FieldDef[], source: FieldDef[], values: Record<string, never | string | number | boolean | string[] | null>, current = {}) => planFields({ target, source, sourceValues: values, current });

  it('même clé et même type → « sera repris » ; clé absente du type source → « manque »', () => {
    const lines = plan([text('auteur'), text('nouveau')], [text('auteur')], { auteur: 'Alice', nouveau: 'x' });
    expect(line(lines, 'auteur').state).toBe('will');
    expect(line(lines, 'nouveau').state).toBe('missing');
  });

  it('option disparue de la cible, type différent → « ne peut pas être repris »', () => {
    const lines = plan([enumDef('niveau', ['bas']), { key: 't', label: 'T', type: 'number' }], [enumDef('niveau', ['bas', 'haut']), text('t')], { niveau: 'haut', t: 'abc' });
    expect(line(lines, 'niveau').state).toBe('cannot');
    expect(line(lines, 'niveau').reason).toContain('option inconnue');
    expect(line(lines, 't').state).toBe('cannot');
  });

  it('champ calculé et champ « référence » : phrase identique quel que soit l’élément désigné', () => {
    const ref: FieldDef = { key: 'resp', label: 'Responsable', type: 'reference', refType: 'personne' };
    const calc = text('total', 'Total', { formula: { op: 'literal', value: 1 } as never });
    const a = plan([ref, calc], [ref, text('total')], { resp: 'id-autre-projet', total: 'x' });
    const b = plan([ref, calc], [ref, text('total')], { resp: 'inconnu', total: 'x' });
    expect(a).toEqual(b);
    expect(line(a, 'resp').reason).toBe(REFERENCE_FIELD_REASON);
    expect(line(a, 'total').state).toBe('cannot');
    expect(JSON.stringify(a)).not.toContain('id-autre-projet');
  });

  it('valeur de 10 001 signes : jamais tronquée ; cible déjà renseignée par une autre valeur : « diffère » décochée', () => {
    const long = 'x'.repeat(REUSE_LIMITS.valueChars + 1);
    const l = line(plan([text('l')], [text('l')], { l: long }), 'l');
    expect(l.state).toBe('cannot');
    expect(l.value).toBeNull();
    const d = line(plan([text('a')], [text('a')], { a: 'X' }, { a: 'Z' }), 'a');
    expect(d.state).toBe('differs');
    expect(d.defaultChecked).toBe(false);
  });
});

describe('B4 (b) refus purs', () => {
  const ok = { targetMethodKey: 'm', sourceMethodKey: 'm', sourceProject: { deletedAt: null }, documentDeleted: false };

  it('même méthode, projet clôturé ou archivé : accepté', () => {
    expect(checkOtherProjectSource(ok)).toBeNull();
    expect(checkOtherProjectSource({ ...ok, sourceProject: { deletedAt: null, status: 'closed', archivedAt: 'x' } as never })).toBeNull();
  });

  it('méthodes différentes : phrase fixe, sans nom de méthode ni de projet', () => {
    const r = checkOtherProjectSource({ ...ok, sourceMethodKey: 'autre-methode-secrete' });
    expect(r).toEqual({ code: 'VALIDATION', message: 'Ce document appartient à un projet d’une autre méthode : la reprise entre méthodes différentes n’existe pas.' });
    expect(JSON.stringify(r)).not.toContain('secrete');
  });

  it('document supprimé : phrase de B3', () => {
    expect(checkOtherProjectSource({ ...ok, documentDeleted: true })).toEqual({ code: 'IMMUTABLE', message: 'Le document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.' });
  });

  it('projet supprimé : refus seulement si le champ existe et porte une date', () => {
    expect(checkOtherProjectSource({ ...ok, sourceProject: {} })).toBeNull();
    expect(checkOtherProjectSource({ ...ok, sourceProject: { deletedAt: null } })).toBeNull();
    expect(checkOtherProjectSource({ ...ok, sourceProject: { deletedAt: '2026-01-01T00:00:00Z' } })).toEqual({
      code: 'IMMUTABLE',
      message: 'Le projet du document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.',
    });
  });

  it('ordre : document supprimé, puis projet supprimé, puis méthode', () => {
    const all = { targetMethodKey: 'm', sourceMethodKey: 'x', sourceProject: { deletedAt: 'd' }, documentDeleted: true };
    expect(checkOtherProjectSource(all)?.message).toContain('Le document d’origine');
    expect(checkOtherProjectSource({ ...all, documentDeleted: false })?.message).toContain('Le projet du document');
    expect(checkOtherProjectSource({ ...all, documentDeleted: false, sourceProject: {} })?.message).toContain('autre méthode');
  });
});

describe('B4 (c) parseCarryOver', () => {
  const parse = (carryOver: unknown) => parseCarryOver({ carryOver });

  it('forme de B3 : rendue inchangée', () => {
    const b3 = { fromRef: 'DOC-3', fromVersion: 2, values: [{ key: 'a', label: 'A', kind: 'slot' }] };
    expect(parse(b3)).toEqual(b3);
  });

  it('forme other_project valide : rendue', () => {
    const t = parse(trace()) as Extract<CarryOverTrace, { kind: 'other_project' }>;
    expect(t.kind).toBe('other_project');
    expect(t.source).toEqual({ projectId: A, documentId: B });
    expect(t.values).toHaveLength(2);
  });

  it('formes hostiles : null, sans lever', () => {
    const bad: unknown[] = [
      trace({ source: { projectId: '../x', documentId: B } }),
      trace({ source: { projectId: '/etc/passwd', documentId: B } }),
      trace({ source: { projectId: 'x'.repeat(10_000), documentId: B } }),
      trace({ source: { projectId: 12, documentId: B } }),
      trace({ source: { projectId: {}, documentId: B } }),
      trace({ source: { projectId: A, documentId: B, extra: 1 } }),
      trace({ source: { projectId: A } }),
      trace({ source: { projectId: A, documentId: A } }),
      trace({ source: null }),
      trace({ extra: true }),
      trace({ fromRef: 'DOC-3' }),
      trace({ kind: 'inconnu' }),
      trace({ values: [] }),
      trace({ values: Array.from({ length: 10_000 }, () => ({ key: 'a', label: 'A', kind: 'field' })) }),
      trace({ fromVersion: 1.5 }),
      trace({ fromVersion: 0 }),
      trace({ values: [{ key: 'a', label: 'A', kind: 'slot' }] }),
      { fromRef: 'DOC-3', fromVersion: 2, values: [{ key: 'a', label: 'A', kind: 'field' }], kind: 'other_project' },
      { fromRef: 'DOC-3', fromVersion: 2, values: [{ key: 'a', label: 'A', kind: 'field' }], kind: 'autre' },
    ];
    for (const b of bad) expect(parse(b)).toBeNull();
    const noKind = trace();
    delete (noKind as Record<string, unknown>).kind;
    expect(parse(noKind)).toBeNull();
  });
});

describe('B4 (d) phrases', () => {
  const t = parseCarryOver({ carryOver: trace() })!;

  it('ligne de compte rendu et suffixe de l’événement : accords et contenu', () => {
    expect(carryOverSentence(t)).toBe('2 valeurs reprises d’un document d’un autre projet de la même méthode (version 3) : Auteur, Échéance.');
    expect(carryOverEventSuffix(t)).toBe(' — 2 valeurs reprises d’un document d’un autre projet de la même méthode (version 3)');
    const one = parseCarryOver({ carryOver: trace({ values: [{ key: 'a', label: 'Auteur', kind: 'field' }] }) })!;
    expect(carryOverSentence(one)).toContain('1 valeur reprise d’un document');
    expect(carryOverSentence(one)).not.toContain('(s)');
  });

  it('aucune référence, aucun titre, aucun nom de projet, aucune valeur, aucun identifiant', () => {
    const s = carryOverSentence(t) + carryOverEventSuffix(t);
    expect(s).not.toMatch(/DOC-|11111111|22222222|[()]s\b/);
    expect(s).not.toContain('(s)');
  });

  it('plus de 10 libellés : « , et N autres »', () => {
    const values = Array.from({ length: 13 }, (_, i) => ({ key: `k${i}`, label: `L${i}`, kind: 'field' }));
    const many = parseCarryOver({ carryOver: trace({ values }) })!;
    expect(carryOverSentence(many)).toContain(', et 3 autres.');
    expect(carryOverSentence(many)).toContain('13 valeurs reprises');
  });

  it('la forme de B3 garde ses phrases', () => {
    const b3 = parseCarryOver({ carryOver: { fromRef: 'DOC-3', fromVersion: 2, values: [{ key: 'a', label: 'A', kind: 'field' }] } })!;
    expect(carryOverSentence(b3)).toBe('1 valeur reprise du document DOC-3 (version 2) : A.');
    expect(carryOverEventSuffix(b3)).toBe(' — 1 valeur reprise du document DOC-3 (version 2)');
  });
});

describe('B4 (e) aucun mot interne dans les phrases neuves', () => {
  it('ni « slot », « binding », « empreinte », « divergence », « méthode » au sens du code', () => {
    const t = parseCarryOver({ carryOver: trace() })!;
    const all = [carryOverSentence(t), carryOverEventSuffix(t), OTHER_PROJECT_NOTE].join(' | ');
    expect(all).not.toMatch(/slot|binding|empreinte|divergence|emplacement|undefined|\[object/i);
    expect(OTHER_PROJECT_NOTE).toBe('Seuls les champs du document sont repris : ni les données de l’autre projet, ni les valeurs saisies dans son fichier, ni les champs qui désignent un élément.');
  });
});
