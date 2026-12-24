/**
 * Synchronisation et import après un renommage ou une fusion : une autre écriture d'une personne vaut le nom de sa fiche, comme à l'écriture
 * (D-319). Rien n'est annoncé quand rien ne change ; un fichier dont Project OS est maître reçoit toujours le nouveau nom.
 */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { planSheetSync, type SheetInput, type SheetLink } from '../../src/core/connectors';
import { comparisonText } from '../../src/core/connectors/values';
import { outgoingText } from '../../src/core/connectors/writeback';
import { findType } from '../../src/core/domain/method-model';
import { buildPlan, readTable } from '../../src/core/imports';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { personResolver } from '../../src/core/people';

const def: MethodDefinition = simpleMethod;
const action = findType(def, 'action')!;
const type: ObjectTypeDef = { ...action, fields: [...action.fields, { key: 'equipe', label: 'Équipe', type: 'people' }] };
const people = personResolver({ people: [{ id: 'n', name: 'Nadia Benali', aliases: ['nadia-b'] }, { id: 't', name: 'Thomas Girard', aliases: ['tgirard'] }] });
const fp = (target: string, v: unknown) => `hmac1:${createHmac('sha256', 'cle').update(comparisonText(target, v as never)).digest('base64url')}`;
const config = (master: 'file' | 'project'): SpreadsheetConfig => ({
  typeKey: 'action',
  idColumn: 'Identifiant',
  ...(master === 'file' ? { direction: 'incoming' as const } : {}),
  fields: [
    { target: 'title', column: 'Titre', master },
    { target: 'field:responsable', column: 'Responsable', master },
    { target: 'field:equipe', column: 'Équipe', master },
  ],
});
const item = (fields: FieldValues): Item =>
  ({ id: 'i1', projectId: 'p1', typeKey: 'action', ref: 'A-1', title: 'T', state: 'a_faire', fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as unknown as Item;
const table = (...rows: string[][]) => readTable(['Identifiant;Titre;Responsable;Équipe', ...rows.map((r) => r.join(';'))].join('\r\n') + '\r\n', ';');
const link = (base: Record<string, unknown>, rowKey = '7'): SheetLink => ({ itemId: 'i1', rowKey, base: base as SheetLink['base'] });
const hashed = (responsable: string, equipe: string[]) => link({ title: fp('title', 'T'), 'field:responsable': fp('field:responsable', responsable), 'field:equipe': fp('field:equipe', equipe) });
const source = (over: Partial<SheetInput>): SheetInput =>
  ({ mode: 'incoming', def, type, config: config('file'), table: null, items: [], links: [], first: false, choices: {}, projectWritable: true, fileName: 'source', currentPhase: null, fingerprint: fp, people, ...over });

describe('source lue après une fusion', () => {
  const merged = [item({ responsable: 'Nadia Benali', equipe: ['Nadia Benali', 'Thomas Girard'] })];
  it('l’outil dit toujours l’ancien compte : la ligne est à jour, et le dernier état suit le nom de la fiche', () => {
    const plan = planSheetSync(source({ table: table(['7', 'T', 'nadia-b', 'nadia-b| tgirard']), items: merged, links: [hashed('nadia-b', ['nadia-b', 'tgirard'])] }));
    expect(plan.problems).toEqual([]);
    expect(plan.rows[0]).toMatchObject({ changes: [], errors: [], warnings: [] });
    const { base } = plan.rows[0]!.linkOp as { base: Record<string, string> };
    expect(base['field:responsable']).toBe(fp('field:responsable', 'Nadia Benali'));
  });

  it('l’outil change de responsable après la fusion : repris sans conflit, le renommage n’est pas une modification', () => {
    const plan = planSheetSync(source({ table: table(['7', 'T', 'tgirard', 'nadia-b']), items: merged, links: [hashed('nadia-b', ['nadia-b', 'tgirard'])] }));
    expect(plan.rows[0]!.changes.map((c) => [c.target, c.direction, c.result, c.note])).toEqual([
      ['field:responsable', 'to_project', 'Thomas Girard', null],
      ['field:equipe', 'to_project', 'Nadia Benali', null],
    ]);
  });

  it('une vraie modification faite ici reste dite', () => {
    const plan = planSheetSync(source({ table: table(['7', 'T', 'nadia-b', '']), items: [item({ responsable: 'Thomas Girard' })], links: [hashed('nadia-b', [])] }));
    expect(plan.rows[0]!.changes.map((c) => [c.target, c.direction, c.note])).toEqual([['field:responsable', 'to_project', expect.stringContaining('remplacée')]]);
  });
});

describe('fichier dont Project OS est maître', () => {
  it('le nouveau nom y est toujours écrit', () => {
    const base = { title: 'T', 'field:responsable': 'nadia-b', 'field:equipe': null };
    const plan = planSheetSync(source({ mode: undefined, fingerprint: undefined, config: config('project'), table: table(['A-1', 'T', 'nadia-b', '']), items: [item({ responsable: 'Nadia Benali' })], links: [link(base, 'A-1')] }));
    expect(plan.problems).toEqual([]);
    expect(plan.rows[0]!.changes.map((c) => [c.target, c.direction, c.result, c.note])).toEqual([['field:responsable', 'to_file', 'Nadia Benali', null]]);
  });
});

describe('renvoi et import', () => {
  it('le texte envoyé se relit au nom de la fiche : il n’est plus bloqué', () => {
    const ctx = { def, type, items: [], people, valueMappings: undefined };
    expect(outgoingText(ctx, { target: 'field:responsable' }, 'text', 'Nadia Benali', {})).toMatchObject({ ok: true, text: 'Nadia Benali' });
  });

  it('import d’un ancien fichier : un élément qui a suivi le nouveau nom est inchangé', () => {
    const rows = table(['A-1', 'T', 'nadia-b', 'nadia-b, tgirard']);
    const settings = { mapping: ['ref', 'title', 'field:responsable', 'field:equipe'], typeKey: 'action', idColumn: null } as never;
    const plan = buildPlan({ table: rows, def: { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? type : t)) }, type, existing: [item({ responsable: 'Nadia Benali', equipe: ['Nadia Benali', 'Thomas Girard'] })], currentPhase: null, settings, fileName: 'a.csv', people });
    expect(plan.rows[0]).toMatchObject({ errors: [], changes: [] });
  });
});
