/**
 * A5 — règle unique du projet supprimé (UC-37, UC-22) : table de vérité de `isProjectTrashed` et de `projectWriteRefusal`
 * (statut × supprimé), phrases sans mot interne, et balayage des sources : une seule copie de la phrase de refus.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isProjectTrashed, projectWriteRefusal, PROJECT_TRASHED_PHRASE, PROJECT_CLOSED_PHRASE } from '../../src/core/domain/project-trash';

const STATUSES = ['active', 'closed', 'archived'] as const;

describe('A5 : règle du projet supprimé', () => {
  it('isProjectTrashed : seule la date posée compte', () => {
    expect(isProjectTrashed({})).toBe(false);
    expect(isProjectTrashed({ deletedAt: undefined })).toBe(false);
    expect(isProjectTrashed({ deletedAt: '2026-10-29T10:00:00.000Z' })).toBe(true);
  });

  it('projectWriteRefusal : statut × supprimé', () => {
    for (const status of STATUSES) {
      const kept = projectWriteRefusal({ status });
      if (status === 'active') expect(kept).toBeNull();
      else expect(kept).toBe(PROJECT_CLOSED_PHRASE);
      // Supprimé, quel que soit le statut : la phrase « supprimé » passe d'abord.
      expect(projectWriteRefusal({ status, deletedAt: '2026-10-29T10:00:00.000Z' })).toBe(PROJECT_TRASHED_PHRASE);
    }
    expect(PROJECT_TRASHED_PHRASE).toBe('Ce projet est supprimé : restaurez-le avant de le modifier.');
    expect(PROJECT_CLOSED_PHRASE).toBe('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.');
  });

  it('phrases claires : ni « (s) » ni mot interne', () => {
    for (const phrase of [PROJECT_TRASHED_PHRASE, PROJECT_CLOSED_PHRASE]) {
      expect(phrase).not.toMatch(/\(s\)/);
      expect(phrase).not.toMatch(/(^|[^\p{L}])(corbeille|deleted|rev|identifiant|migration)([^\p{L}]|$)/iu);
    }
  });

  it('assertWritable et l’interface importent la règle ; la phrase de refus n’existe qu’une fois', () => {
    const projects = readFileSync('src/backend/modules/core/projects.ts', 'utf8');
    expect(projects).toContain("domain/project-trash'");
    expect(projects).not.toContain('Ce projet est clôturé ou archivé');
    // aucune autre copie de la phrase dans les sources (hors la règle et les textes d'autres chantiers qui la citent par import)
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name) && readFileSync(p, 'utf8').includes('Ce projet est supprimé : restaurez-le avant de le modifier')) hits.push(p.replace(/\\/g, '/'));
      }
    };
    walk('src');
    expect(hits).toEqual(['src/core/domain/project-trash.ts']);
  });
});
