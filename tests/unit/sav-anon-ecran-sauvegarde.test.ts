/**
 * SAV-ANON-COURRIELS, intégration D-260 — réponses du propriétaire : sondage anonyme ouvert et sauvegarde complète, « Garder et
 * prévenir ». L'écran de sauvegarde le dit là où l'on crée une sauvegarde complète, et le guide dit la même chose (lecture des sources ; la
 * vérité de la phrase est prouvée par `tests/integration/sav-anon-vague.test.ts` et par `STATION_ONLY_TABLES` ci-dessous). Les demandes de
 * congé, citées jusqu'à leur retrait (`workcal.0006`), ne le sont plus ; les tâches personnelles et le plan du jour (D-563) le sont.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCUMENTATION, STATION_ONLY_TABLES } from '../../src/backend/modules/backup/export';
import { workcalModule } from '../../src/backend/modules/workcal';

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8').replace(/\n> /g, '\n').replace(/\s+/g, ' ');
const PHRASE = 'contient aussi les réponses brutes d’un sondage anonyme encore ouvert, les notes privées des réunions, vos tâches personnelles et votre plan du jour. Un export n’en contient pas.';

describe('écran de sauvegarde : ce que la sauvegarde complète garde et qu’un export ne contient pas', () => {
  it('la phrase est dans la carte « Sauvegarder cet espace », dépliée sous « Ce qu’elle contient » (audit de simplicité, S5)', () => {
    const page = read('src/renderer/features/backup/BackupPage.tsx');
    const card = page.slice(page.indexOf('id="backup-save"'), page.indexOf('<OtherActions'));
    expect(card).toContain('label="Ce qu’elle contient"');
    expect(card).toContain(PHRASE);
    expect(card).toContain('data-testid="backup-save-station-data"');
  });

  it('la phrase est aussi dans la carte « Sauvegarde programmée » (une sauvegarde programmée est une sauvegarde complète)', () => {
    const page = read('src/renderer/features/backup/BackupPage.tsx');
    const card = page.slice(page.indexOf('id="backup-schedule-title"'), page.indexOf('id="backup-schedule-dir"'));
    expect(card).toContain(PHRASE);
    expect(card).toContain('data-testid="backup-schedule-station-data"');
  });

  it('le guide 02 dit la même chose', () => {
    expect(read('docs/guide/02-espace-sauvegarde.md')).toContain(PHRASE);
  });

  it('la phrase cite ce que la personne a écrit et qu’aucun export ne contient, et rien qui n’existe plus', () => {
    const written: Record<string, string> = {
      survey_ballot_answers: 'réponses brutes d’un sondage anonyme',
      meeting_private_notes: 'notes privées des réunions',
      myday_tasks: 'tâches personnelles',
      myday_plan: 'plan du jour',
    };
    for (const [table, words] of Object.entries(written)) {
      expect(STATION_ONLY_TABLES.has(table), table).toBe(true);
      expect(PHRASE).toContain(words);
      expect(DOCUMENTATION.tables, table).toContain(words);
    }
    // Les demandes de congé ont été retirées de la base : ni l'écran, ni le guide, ni l'export n'en parlent plus.
    expect(workcalModule.migrations.some((m) => m.id.startsWith('workcal.0006'))).toBe(true);
    for (const text of [read('src/renderer/features/backup/BackupPage.tsx'), read('docs/guide/02-espace-sauvegarde.md'), DOCUMENTATION.tables]) expect(text).not.toContain('demandes de congé');
  });

  it('la carte « Exporter les données » ne promet pas « toutes les données » : elle renvoie à ce qui n’y est pas', () => {
    const page = read('src/renderer/features/backup/BackupPage.tsx');
    const card = page.slice(page.indexOf('id="backup-export"'), page.indexOf('<ProjectDossierExport'));
    expect(card).not.toContain('toutes les données');
    expect(card).not.toContain('opérations de synchronisation');
    expect(card).toContain('Vos notes privées de réunion, vos tâches personnelles et votre plan du jour n’y sont pas.');
    const warning = page.slice(page.indexOf('title="Exporter en clair ?"'));
    expect(warning).not.toContain('toutes les données');
  });
});
