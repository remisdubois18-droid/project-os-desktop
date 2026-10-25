/**
 * Planificateur des tableaux, comparaison par empreintes (UC-39, D-CF-12 ; tranche CF-Ta de la fiche `connecteurs-familles`,
 * §3.5, essais U-1 à U-3 b). Avec `fingerprint` (source entrante), la base des liens est faite d'empreintes : elle n'est
 * jamais montrée, le changement de chaque côté se lit en comparant l'empreinte de la valeur à la base, et la base nouvelle
 * reçoit l'empreinte de la valeur retenue. La forme comparée est celle de `sameValue` (ordre des options multiples sans
 * effet). Sans `fingerprint`, une source dont les liens sont en `hmac1:` est refusée ; hors des sources (tableur, agenda
 * entrant), le marqueur n'est jamais lu.
 */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { planSheetSync, type SheetInput, type SheetLink } from '../../src/core/connectors';
import { comparisonText } from '../../src/core/connectors/values';
import { readTable } from '../../src/core/imports';
import { findType } from '../../src/core/domain/method-model';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const def: MethodDefinition = simpleMethod;
const action = findType(def, 'action')!;
const multi: ObjectTypeDef = {
  ...action,
  fields: [
    ...action.fields,
    {
      key: 'lots',
      label: 'Lots',
      type: 'multienum',
      options: [
        { key: 'a', label: 'Lot A' },
        { key: 'b', label: 'Lot B' },
        { key: 'c', label: 'Lot C' },
      ],
    },
  ],
};
const KEY = 'cle-essai';
const fp = (target: string, v: unknown) => `hmac1:${createHmac('sha256', KEY).update(comparisonText(target, v as never)).digest('base64url')}`;
const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Identifiant',
  direction: 'incoming',
  fields: [
    { target: 'title', column: 'Titre', master: 'file' },
    { target: 'field:lots', column: 'Lots', master: 'file' },
  ],
};
const item = (over: Partial<Item>): Item =>
  ({ id: 'i1', projectId: 'p1', typeKey: 'action', ref: 'A-1', state: 'a_faire', fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, title: 'T', ...over }) as Item;
const tableOf = (rows: string[][]) => readTable(['Identifiant;Titre;Lots', ...rows.map((r) => r.join(';'))].join('\r\n') + '\r\n', ';');
function input(over: Partial<SheetInput>): SheetInput {
  return { mode: 'incoming', def, type: multi, config: CONFIG, table: null, items: [], links: [], first: false, choices: {}, projectWritable: true, fileName: 'source', currentPhase: null, fingerprint: fp, ...over };
}
const link = (base: Record<string, unknown>): SheetLink => ({ itemId: 'i1', rowKey: '7', base: base as SheetLink['base'] });
const newBase = (row: { linkOp: unknown }) => (row.linkOp as { kind: string; base: Record<string, string> }).base;

describe('CF-Ta : planificateur par empreintes', () => {
  it('U-1 a : changement distant → vers Project OS sans conflit ; dernier état montré nul ; base nouvelle en empreinte', () => {
    const plan = planSheetSync(
      input({ table: tableOf([['7', 'Nouveau', 'Lot A']]), items: [item({ title: 'Ancien', fields: { lots: ['a'] } })], links: [link({ title: fp('title', 'Ancien'), 'field:lots': fp('field:lots', ['a']) })] }),
    );
    expect(plan.problems).toEqual([]);
    const row = plan.rows[0]!;
    const c = row.changes.find((x) => x.target === 'title')!;
    expect([c.direction, c.base]).toEqual(['to_project', null]);
    const base = newBase(row);
    expect(base.title).toBe(fp('title', 'Nouveau'));
    expect(Object.values(base).every((v) => typeof v === 'string' && v.startsWith('hmac1:'))).toBe(true);
    expect(JSON.stringify(base)).not.toContain('Nouveau');
  });

  it('U-1 b : changement local seul → la valeur de la source est reprise (note « remplacée »), sans conflit', () => {
    const plan = planSheetSync(
      input({ table: tableOf([['7', 'Ancien', 'Lot A']]), items: [item({ title: 'Local', fields: { lots: ['a'] } })], links: [link({ title: fp('title', 'Ancien'), 'field:lots': fp('field:lots', ['a']) })] }),
    );
    expect(plan.problems).toEqual([]);
    const c = plan.rows[0]!.changes.find((x) => x.target === 'title')!;
    expect(c.direction).toBe('to_project');
    expect(c.note).toMatch(/remplacée/);
  });

  it('U-2 : options multiples dans un autre ordre côté Project OS, liste changée côté source → vers Project OS, sans conflit', () => {
    const plan = planSheetSync(
      input({ table: tableOf([['7', 'T', 'Lot C']]), items: [item({ title: 'T', fields: { lots: ['b', 'a'] } })], links: [link({ title: fp('title', 'T'), 'field:lots': fp('field:lots', ['a', 'b']) })] }),
    );
    expect(plan.problems).toEqual([]);
    const c = plan.rows[0]!.changes.find((x) => x.target === 'field:lots')!;
    expect(c.direction).toBe('to_project');
  });

  it('U-3 : source (mode incoming), liens en empreinte, aucune fonction d’empreinte → problème « clé de comparaison absente », aucune ligne', () => {
    const plan = planSheetSync(
      input({ fingerprint: undefined, table: tableOf([['7', 'Autre', 'Lot A']]), items: [item({ title: 'T', fields: { lots: ['a'] } })], links: [link({ title: fp('title', 'T'), 'field:lots': fp('field:lots', ['a']) })] }),
    );
    expect(plan.problems.join(' ')).toMatch(/Clé de comparaison absente/);
    expect(plan.rows).toEqual([]);
  });

  it('U-3 b : tableur (mode absent) et agenda entrant, base « hmac1:… » en clair sans fonction d’empreinte → aucun problème de clé', () => {
    for (const mode of [undefined, 'calendar-incoming'] as const) {
      const plan = planSheetSync(
        input({ mode, fingerprint: undefined, table: tableOf([['7', 'hmac1:T', 'Lot A']]), items: [item({ title: 'hmac1:T', fields: { lots: ['a'] } })], links: [link({ title: 'hmac1:T', 'field:lots': ['a'] })] }),
      );
      expect(plan.problems.join(' ')).not.toMatch(/Clé de comparaison/);
    }
  });
});
