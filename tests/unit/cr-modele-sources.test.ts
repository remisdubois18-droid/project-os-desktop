/**
 * CR-MODELE étape 1 (UC-32, UC-23, UC-25 ; contrat v3, D-282, CH-312) — liste de sources FERMÉE d'un modèle de compte rendu,
 * logique pure (`src/core/documents/minutes-sources.ts`) : source d'élément refusée dans un modèle de compte rendu ; `cr.*`
 * refusée dans un modèle ordinaire ; participants pris dans la version publiée ; texte sur plusieurs lignes ; marque déduite
 * (C-d) ; champ de réunion de type `reference` jamais lu ; modèle neutre de la bibliothèque.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import type { MeetingDetail, MinutesVersion } from '../../src/core/contracts/api/meetings';
import type { FieldDef } from '../../src/core/contracts/method';
import { libraryTemplate, previewLibrary } from '../../src/core/documents/library';
import { libraryBindings, MINUTES_LIBRARY_KEY } from '../../src/core/documents/library-minutes';
import {
  buildMinutesRenderModel,
  isMinutesTemplate,
  minutesDataOf,
  minutesSourceCatalog,
  reservedMinutesIssues,
  resolveMinutesScalar,
  validateMinutesBindings,
} from '../../src/core/documents/minutes-sources';

const scalar = (slot: string, source: string): Binding => ({ slot, kind: 'scalar', source, label: source });
const slot = (s: string, kind: 'scalar' | 'list' = 'scalar', columns: string[] = []): TemplateSlot => ({ slot: s, kind, columns, occurrences: 1 });
const errors = (issues: { severity: string; slot: string | null; message: string }[]) => issues.filter((i) => i.severity === 'error');

const FIELDS: FieldDef[] = [
  { key: 'lieu', label: 'Lieu', type: 'text' },
  { key: 'participants', label: 'Participants', type: 'longtext' },
  { key: 'action_liee', label: 'Action liée', type: 'reference' } as FieldDef,
];

function version(n: number, participants: string, faits: string): MinutesVersion {
  return {
    id: `v${n}`,
    meetingId: 'm1',
    version: n,
    meetingType: 'generique',
    sections: [
      { key: 'participants', kind: 'participants', title: 'Participants', body: participants },
      { key: 'faits', kind: 'facts', title: 'Faits et échanges', body: faits },
    ],
    publishedAt: '2026-11-03T10:00:00.000Z',
    publishedBy: 'Léa',
    reason: n > 1 ? 'Correction' : null,
    checksum: 'x',
  };
}

function detail(): MeetingDetail {
  return {
    meeting: { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Revue', state: 'planifiee', fields: { lieu: 'Salle A', participants: 'LISTEVIVANTE', action_liee: 'item-secret' } },
    meetingType: { key: 'generique', label: 'Réunion', sections: [] },
    date: '2026-11-02',
  } as unknown as MeetingDetail;
}

const data = (v = version(2, 'Alice (présente)\nBob (excusé)', 'Ligne 1\nLigne 2')) =>
  minutesDataOf(detail(), v, { project: { name: 'Projet P', code: 'PP' }, fieldDefs: FIELDS, stateLabel: 'Planifiée' });

describe('liste fermée : validation', () => {
  it('source d’élément refusée dans un modèle de compte rendu (valeur, champ du projet, donnée dérivée, liste d’éléments)', () => {
    const bindings: Binding[] = [
      scalar('a', 'cr.version'),
      scalar('b', 'doc.title'),
      scalar('c', 'project.fields.objectif'),
      scalar('d', 'stats.open'),
      { slot: 'e', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: [{ column: 'ref', source: 'ref', label: 'Réf.' }] },
    ];
    const issues = errors(validateMinutesBindings(bindings, [slot('a'), slot('b'), slot('c'), slot('d'), slot('e', 'list', ['ref'])], { format: 'docx' }));
    expect(issues.map((i) => i.slot).sort()).toEqual(['b', 'c', 'd', 'e']);
    expect(issues.every((i) => /liste fermée/.test(i.message))).toBe(true);
  });

  it('liste fermée acceptée : valeurs, section, champ de la réunion, liste des sections (filtre « tous » seulement)', () => {
    const bindings: Binding[] = [
      scalar('a', 'cr.participants'),
      scalar('b', 'cr.section.faits'),
      scalar('c', 'reunion.fields.lieu'),
      scalar('d', 'project.code'),
      scalar('e', 'generation.date'),
      { slot: 's', kind: 'list', typeKey: '@cr.sections', label: 'Sections', filter: 'all', columns: [{ column: 'titre', source: 'title', label: 'Titre' }] },
    ];
    const slots = [slot('a'), slot('b'), slot('c'), slot('d'), slot('e'), slot('s', 'list', ['titre'])];
    expect(errors(validateMinutesBindings(bindings, slots, { format: 'odt', meetingFields: FIELDS }))).toEqual([]);
    const open = bindings.map((b) => (b.kind === 'list' ? { ...b, filter: 'open' as const } : b));
    expect(errors(validateMinutesBindings(open, slots, { format: 'odt' })).map((i) => i.slot)).toEqual(['s']);
  });

  it('champ de la réunion de type référence refusé (il nommerait un élément du projet) et jamais rendu', () => {
    const issues = errors(validateMinutesBindings([scalar('x', 'reunion.fields.action_liee')], [slot('x')], { format: 'docx', meetingFields: FIELDS }));
    expect(issues).toHaveLength(1);
    expect(resolveMinutesScalar('reunion.fields.action_liee', data())).toMatchObject({ text: null });
    expect(JSON.stringify(buildMinutesRenderModel([scalar('x', 'reunion.fields.action_liee')], data()).model)).not.toContain('item-secret');
  });

  it('format du modèle : docx et odt seulement (docm refusé)', () => {
    expect(errors(validateMinutesBindings([scalar('a', 'cr.version')], [slot('a')], { format: 'docm' }))).toHaveLength(1);
    expect(errors(validateMinutesBindings([scalar('a', 'cr.version')], [slot('a')], { format: 'docx' }))).toEqual([]);
  });

  it('cr.* et reunion.* refusées dans un modèle ordinaire, comme la liste @cr.sections', () => {
    const issues = reservedMinutesIssues([
      scalar('a', 'cr.version'),
      scalar('b', 'reunion.title'),
      scalar('c', 'project.name'),
      { slot: 'd', kind: 'list', typeKey: '@cr.sections', label: 'Sections', filter: 'all', columns: [] },
    ]);
    expect(issues.map((i) => i.slot)).toEqual(['a', 'b', 'd']);
    expect(issues.every((i) => i.severity === 'error' && /réservée aux modèles de compte rendu/.test(i.message))).toBe(true);
  });
});

describe('marque déduite (C-d)', () => {
  it('sans rattachement et avec une source de compte rendu ; brouillon sans correspondance : non marqué', () => {
    expect(isMinutesTemplate(null, [scalar('a', 'cr.version')])).toBe(true);
    expect(isMinutesTemplate('', [{ slot: 's', kind: 'list', typeKey: '@cr.sections', label: '', filter: 'all', columns: [] }])).toBe(true);
    expect(isMinutesTemplate(null, [])).toBe(false);
    expect(isMinutesTemplate(null, [scalar('a', 'project.name')])).toBe(false);
    expect(isMinutesTemplate('methode', [scalar('a', 'cr.version')])).toBe(false);
  });
});

describe('résolution depuis la version publiée', () => {
  it('participants pris dans la version publiée, jamais dans la liste vivante de la réunion', () => {
    const r = resolveMinutesScalar('cr.participants', data());
    expect(r.text).toBe('Alice (présente)\nBob (excusé)');
    expect(r.text).not.toContain('LISTEVIVANTE');
    expect(resolveMinutesScalar('cr.participants', data(version(1, 'Carole', '')))).toMatchObject({ text: 'Carole' });
  });

  it('texte sur plusieurs lignes : sauts de ligne gardés (section, liste des sections)', () => {
    const bindings: Binding[] = [
      scalar('faits', 'cr.section.faits'),
      { slot: 's', kind: 'list', typeKey: '@cr.sections', label: 'Sections', filter: 'all', columns: [{ column: 'texte', source: 'body', label: 'Texte' }] },
    ];
    const built = buildMinutesRenderModel(bindings, data());
    expect(built.model.scalars['faits']!.text).toBe('Ligne 1\nLigne 2');
    expect(built.model.lists['s']!.rows.map((r) => r.cells['texte']!.text)).toEqual(['Alice (présente)\nBob (excusé)', 'Ligne 1\nLigne 2']);
    expect(built.rows['s']).toEqual(['participants', 'faits']);
  });

  it('valeurs de la version, de la réunion et du projet ; motif absent en version 1 signalé ; génération = publication', () => {
    const d = data();
    expect(resolveMinutesScalar('cr.version', d).text).toBe('2');
    expect(resolveMinutesScalar('cr.publishedBy', d).text).toBe('Léa');
    expect(resolveMinutesScalar('generation.author', d).text).toBe('Léa');
    expect(resolveMinutesScalar('cr.reason', d).text).toBe('Correction');
    expect(resolveMinutesScalar('cr.reason', data(version(1, 'A', ''))).text).toBeNull();
    expect(resolveMinutesScalar('reunion.date', d).text).toBe('02/11/2026');
    expect(resolveMinutesScalar('reunion.fields.lieu', d).text).toBe('Salle A');
    expect(resolveMinutesScalar('project.code', d).text).toBe('PP');
    expect(resolveMinutesScalar('cr.section.absente', d).text).toBeNull();
    // Hors liste : jamais lu, même si le chemin existe ailleurs.
    expect(resolveMinutesScalar('project.description', d)).toMatchObject({ text: null, reason: expect.stringContaining('liste fermée') });
  });
});

describe('catalogue et modèle neutre', () => {
  it('catalogue : liste fermée, sections et champs de la réunion désignée (sans champ référence)', () => {
    const cat = minutesSourceCatalog({ fields: FIELDS, sections: [{ key: 'faits', title: 'Faits et échanges' }] });
    const sources = cat.scalars.map((s) => s.source);
    expect(sources).toContain('cr.participants');
    expect(sources).toContain('cr.section.faits');
    expect(sources).toContain('reunion.fields.lieu');
    expect(sources).not.toContain('reunion.fields.action_liee');
    expect(sources.some((s) => s.startsWith('doc.') || s.startsWith('stats.') || s.startsWith('project.fields.'))).toBe(false);
    expect(cat.lists.map((l) => l.typeKey)).toEqual(['@cr.sections']);
  });

  it('modèle neutre : trouvé par sa clé, correspondances fournies valides sur la liste fermée', () => {
    const lib = libraryTemplate(MINUTES_LIBRARY_KEY)!;
    expect(lib).toBeDefined();
    const pv = previewLibrary(lib);
    const bindings = libraryBindings(MINUTES_LIBRARY_KEY);
    expect(isMinutesTemplate(null, bindings)).toBe(true);
    expect(validateMinutesBindings(bindings, pv.slots, { format: 'docx' })).toEqual([]);
    expect(libraryBindings('generique.note')).toEqual([]);
  });
});
