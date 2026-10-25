/**
 * stu-C2 — Contrat du changement de méthode vers une copie (REV-ST-1, préalable à stu-T4) : `toKey` facultatif sur
 * `projects.migrationPlan` et `projects.migrate` ; les appels existants restent valides ; schémas stricts (une propriété
 * inconnue reste refusée, ce qui fait refuser `toKey` par une installation plus ancienne).
 */
import { describe, expect, it } from 'vitest';
import { coreParams } from '../../src/core/contracts/api/core';
import type { MethodVersionSummary, MigrationPlan, MigrationRecord } from '../../src/core/contracts/entities';

const ID = '01HZZZZZZZZZZZZZZZZZZZZZZZ';

describe('stu-C2 : contrat de la migration vers une copie', () => {
  it('`toKey` facultatif, accepté par le plan et la migration ; appels existants inchangés', () => {
    expect(coreParams['projects.migrationPlan'].safeParse({ id: ID, toVersion: '1.0.0' }).success).toBe(true);
    expect(coreParams['projects.migrationPlan'].safeParse({ id: ID, toVersion: '1.0.0', toKey: 'user.structure' }).success).toBe(true);
    expect(coreParams['projects.migrate'].safeParse({ id: ID, rev: 3, toVersion: '1.0.0' }).success).toBe(true);
    expect(coreParams['projects.migrate'].safeParse({ id: ID, rev: 3, toVersion: '1.0.0', toKey: 'user.structure', stateMappings: {} }).success).toBe(true);
  });

  it('`toKey` vide ou trop long refusé ; propriété inconnue toujours refusée (schéma strict)', () => {
    expect(coreParams['projects.migrationPlan'].safeParse({ id: ID, toVersion: '1.0.0', toKey: '' }).success).toBe(false);
    expect(coreParams['projects.migrationPlan'].safeParse({ id: ID, toVersion: '1.0.0', toKey: 'x'.repeat(121) }).success).toBe(false);
    expect(coreParams['projects.migrationPlan'].safeParse({ id: ID, toVersion: '1.0.0', toMethod: 'user.structure' }).success).toBe(false);
    expect(coreParams['projects.migrate'].safeParse({ id: ID, rev: 3, toVersion: '1.0.0', fromKey: 'builtin.simple' }).success).toBe(false);
  });

  it('résultats : champs nouveaux facultatifs (un lecteur plus ancien les ignore ; une réponse plus ancienne reste conforme)', () => {
    const summary: MethodVersionSummary = {
      key: 'user.structure',
      version: '1.0.0',
      name: 'Méthode Structure',
      description: '',
      status: 'published',
      origin: 'user',
      createdAt: '2026-10-25T00:00:00.000Z',
      publishedAt: null,
      projectCount: 0,
      deprecation: null,
    };
    const derived: MethodVersionSummary = { ...summary, derivedFromKey: 'builtin.simple' };
    const record: MigrationRecord = { id: ID, projectId: ID, fromVersion: '1.3.0', toVersion: '1.0.0', at: '', by: '', revertedAt: null, revertedBy: null, revertible: true };
    const switched: MigrationRecord = { ...record, fromKey: 'builtin.simple', toKey: 'user.structure' };
    const plan: Pick<MigrationPlan, 'fromKey' | 'toKey'> = {};
    expect([summary.derivedFromKey, derived.derivedFromKey, record.toKey, switched.toKey, plan.toKey]).toEqual([undefined, 'builtin.simple', undefined, 'user.structure', undefined]);
  });
});
