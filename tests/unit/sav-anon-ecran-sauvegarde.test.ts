/**
 * SAV-ANON-COURRIELS, intégration D-260 — réponses du propriétaire : sondage anonyme ouvert et sauvegarde complète, « Garder et
 * prévenir ». L'écran de sauvegarde le dit là où l'on crée
 * une sauvegarde complète, et le guide dit la même chose (lecture des sources ; la vérité de la phrase est prouvée par
 * `tests/integration/sav-anon-vague.test.ts` et `tests/integration/bao27-export.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8').replace(/\n> /g, '\n').replace(/\s+/g, ' ');
// Les demandes de congé ne sont plus citées : la table reste, mais l'application n'en écrit plus.
const PHRASE = 'contient aussi les réponses brutes d’un sondage anonyme encore ouvert et les notes privées des réunions ; un export n’en contient pas.';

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
    expect(read('docs/guide/02-espace-sauvegarde.md')).toMatch(/contient aussi les réponses brutes d’un sondage anonyme encore ouvert[^;]* et les notes privées des réunions ; un export n’en contient pas\./);
  });
});
