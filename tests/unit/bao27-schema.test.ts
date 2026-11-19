/**
 * BAO-27 (D-259) — **aucun motif** : la table des demandes n'a aucune colonne de texte libre (essai sur le schéma migré), les schémas stricts
 * refusent tout champ en plus, l'en-tête « jamais de motif » du contrat et les types existants sont inchangés.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { workcalParams } from '../../src/core/contracts/api/workcal';

const TABLE = 'workcal_leave_requests';
const SENTENCE = 'Rendez-vous médical, voir avec Paul';
const VALID: Record<string, string | number | null> = {
  id: 'd-1',
  account: 'compte-1',
  from_day: '2031-03-10',
  to_day: '2031-03-12',
  part: 'day',
  status: 'pending',
  decided_by: null,
  decided_at: null,
  rev: 1,
  created_at: '2026-11-19T10:00:00.000Z',
  created_by: 'compte-1',
  updated_at: '2026-11-19T10:00:00.000Z',
  updated_by: 'compte-1',
};

function migrated(): SqliteDb {
  const db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
  return db;
}
const insert = (db: SqliteDb, row: Record<string, string | number | null>) =>
  db.run(`INSERT INTO ${TABLE} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, ...Object.values(row));

describe('BAO-27 : la table des demandes ne porte aucun motif', () => {
  it('colonnes : exactement celles de la fiche, aucune qui ressemble à un motif', () => {
    const db = migrated();
    try {
      const columns = db.all<{ name: string; type: string }>(`PRAGMA table_info(${TABLE})`);
      expect(columns.map((c) => c.name)).toEqual(Object.keys(VALID));
      for (const c of columns) expect(c.name, c.name).not.toMatch(/reason|comment|note|motif|text|label|title|descr|kind|categ|type/i);
      expect(columns.filter((c) => c.type !== 'TEXT').map((c) => c.name)).toEqual(['rev']);
    } finally {
      db.close();
    }
  });

  it('aucune colonne de texte n’accepte une phrase : chacune est bornée par une contrainte (identifiant, date, horodatage, liste fermée)', () => {
    const db = migrated();
    try {
      insert(db, VALID);
      const textColumns = db.all<{ name: string; type: string }>(`PRAGMA table_info(${TABLE})`).filter((c) => c.type === 'TEXT').map((c) => c.name);
      expect(textColumns.length).toBe(12);
      for (const column of textColumns) {
        expect(() => insert(db, { ...VALID, id: `d-${column}`, [column]: SENTENCE }), column).toThrow(/constraint/i);
        // Même par une modification d'une ligne existante.
        expect(() => db.run(`UPDATE ${TABLE} SET ${column} = ? WHERE id = 'd-1'`, SENTENCE), column).toThrow(/constraint/i);
      }
      expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TABLE}`)!.n).toBe(1);
      // Une décision porte qui et quand, ensemble ; une demande en attente ou retirée n'en porte pas.
      expect(() => insert(db, { ...VALID, id: 'd-2', status: 'refused' })).toThrow(/constraint/i);
      expect(() => insert(db, { ...VALID, id: 'd-3', status: 'withdrawn', decided_by: 'compte-2', decided_at: '2026-11-19T10:00:00.000Z' })).toThrow(/constraint/i);
      expect(() => insert(db, { ...VALID, id: 'd-4', from_day: '2031-03-12', to_day: '2031-03-10' })).toThrow(/constraint/i);
      insert(db, { ...VALID, id: 'd-5', status: 'refused', decided_by: 'compte-2', decided_at: '2026-11-20T08:00:00.000Z' });
    } finally {
      db.close();
    }
  });
});

describe('BAO-27 : schémas stricts, sans motif', () => {
  const ok = { from: '2031-03-10', to: '2031-03-12', part: 'am' };
  it('la demande n’accepte que des dates et une partie de journée', () => {
    expect(workcalParams['workcal.leaveRequest'].safeParse(ok).success).toBe(true);
    for (const extra of ['reason', 'comment', 'note', 'motif', 'category', 'account', 'name']) expect(workcalParams['workcal.leaveRequest'].safeParse({ ...ok, [extra]: 'x' }).success, extra).toBe(false);
    expect(workcalParams['workcal.leaveRequest'].safeParse({ ...ok, part: 'soir' }).success).toBe(false);
  });
  it('le retrait et la décision ne portent aucun texte (un refus est sans commentaire)', () => {
    const ref = { id: 'd-1', rev: 1 };
    expect(workcalParams['workcal.leaveWithdraw'].safeParse(ref).success).toBe(true);
    expect(workcalParams['workcal.leaveDecide'].safeParse({ ...ref, decision: 'refuse' }).success).toBe(true);
    for (const extra of ['reason', 'comment', 'note', 'motif']) {
      expect(workcalParams['workcal.leaveWithdraw'].safeParse({ ...ref, [extra]: 'x' }).success, extra).toBe(false);
      expect(workcalParams['workcal.leaveDecide'].safeParse({ ...ref, decision: 'refuse', [extra]: 'x' }).success, extra).toBe(false);
    }
    expect(workcalParams['workcal.leaveDecide'].safeParse({ ...ref, decision: 'auto' }).success).toBe(false);
    expect(workcalParams['workcal.leaves'].safeParse({ account: 'x' }).success).toBe(false);
  });
  it('le contrat garde « jamais de motif » et ses types d’avant ; aucune écriture des jours n’a changé', () => {
    const text = readFileSync(join(__dirname, '../../src/core/contracts/api/workcal.ts'), 'utf8');
    expect(text).toContain('d\'un compte qui ne lit pas tout l\'espace) ; jamais de motif ; Journal : qui a changé les jours de qui, sans les dates ;');
    expect(text).toContain('/** « Ne travaille pas », sans motif. */');
    expect(Object.keys(workcalParams['workcal.setPerson'].shape).sort()).toEqual(['account', 'name', 'off', 'rhythms', 'worked']);
    const leaveTypes = text.slice(text.indexOf('Demande d\'absence et validation (BAO-27'), text.indexOf('export const workcalParams'));
    expect(leaveTypes).not.toMatch(/\b(reason|comment|note)\b\s*[?:]/);
  });
});
