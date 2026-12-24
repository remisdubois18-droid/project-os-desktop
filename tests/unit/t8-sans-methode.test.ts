/**
 * T8 — garde statique (leçon 2 de l'audit) : aucune méthode d'API, aucune écriture, aucune table, aucun identifiant reçu.
 * Les fichiers de T8 (règles du noyau, vues et section) sont lus comme du texte, commentaires retirés. Aucune valeur absolue :
 * rien ne dépend du nombre de lignes du catalogue ni de `RECOVERY_FIELDS` (T6b et T6c y ajoutent leurs lignes).
 * Les fichiers pas encore écrits (lots suivants) sont ignorés : un lot livré seul a ainsi sa garde.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const V = 'src/renderer/features/projects/views';
const P = 'src/renderer/features/projects';
const T8_FILES = [
  'src/core/domain/calendar-weeks.ts',
  'src/core/domain/timeline-scale.ts',
  'src/core/domain/card-groups.ts',
  `${V}/view-display-memory.ts`,
  `${V}/CalendarDayDialog.tsx`,
  `${V}/calendar-messages.ts`,
  `${V}/ListLabelsCell.tsx`,
  `${V}/list-labels-messages.ts`,
  `${V}/TimelineControls.tsx`,
  `${V}/timeline-messages.ts`,
  `${V}/board-columns-view.ts`,
  `${P}/BoardSpreadSection.tsx`,
  `${P}/board-spread-messages.ts`,
  `${V}/CalendarView.tsx`,
  `${V}/CalendarGrid.tsx`,
  `${V}/ListView.tsx`,
  `${V}/TimelineView.tsx`,
];

function code(file: string): string {
  return readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('T8 n’ajoute aucune méthode ni écriture', () => {
  const present = T8_FILES.filter((f) => existsSync(f));
  it('les fichiers du premier lot existent', () => {
    expect(present).toContain('src/core/domain/calendar-weeks.ts');
  });
  for (const file of present) {
    it(`${file} : ni call(, ni label.get, ni nom de méthode, ni migration, ni écriture`, () => {
      const t = code(file);
      expect(t).not.toMatch(/(?<![.\w])call\(|invoke\(/);
      expect(t).not.toMatch(/label\.get|board\.get|board\.getArchive|history\./);
      expect(t).not.toMatch(/\b(label|board|items|projects|history|links)\.(get|set|create|update|delete|list|attach|detach|move|archive|restore|sort|copy)\w*\b/);
      expect(t).not.toMatch(/migrations|INSERT |UPDATE |\.run\(|writeFile|localStorage|sessionStorage/i);
      expect(t).not.toMatch(/catalog|recovery-fields|contracts\/api\//);
    });
  }
});
