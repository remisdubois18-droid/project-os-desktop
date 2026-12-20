/**
 * TL2 : les phrases des menus (`kanban-menu-messages.ts`) — mots interdits, noms construits idempotents, aucune forme d'UUID,
 * aucun « (s) », une seule source de pluriels. (`ui-plural-unique` ne balaie que les fichiers qu'il liste : cet essai est la garde.)
 */
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import * as messages from '../../src/renderer/features/projects/views/kanban-menu-messages';

const FORBIDDEN = /workflow|objet|trait\b|Studio|dérogation|\brang\b|\bclé\b|identifiant|module|label\b|\btag\b|badge|Filtrer|Exporter(?! le projet…)|bientôt/i; // T9c : l'entrée « Exporter le projet… » du menu est voulue (fichier du projet) ; « Exporter » seul reste interdit
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const NAMES = ['À faire', 'x'.repeat(60), 'é'.repeat(59) + '😀', '  espaces  ', 'Une « colonne » très longue '.repeat(5)];

function strings(): string[] {
  const out: string[] = [];
  for (const v of Object.values(messages)) {
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'function') for (const n of NAMES) out.push(String((v as (...a: string[]) => unknown)(n, n)));
    else if (v && typeof v === 'object') out.push(...Object.values(v as Record<string, string>));
  }
  return out;
}

describe('phrases des menus', () => {
  it('aucun mot interdit, aucune forme d’UUID, aucun « (s) »', () => {
    for (const s of strings()) {
      expect(s, s).not.toMatch(FORBIDDEN);
      expect(s, s).not.toMatch(UUID);
      expect(s, s).not.toMatch(/\(s\)/);
    }
  });
  it('un nom de colonne construit est idempotent et jamais tronqué en plein signe', () => {
    for (const n of NAMES) {
      expect(cutColumnName(cutColumnName(n))).toBe(cutColumnName(n));
      expect(messages.columnMenuName(n)).toBe(messages.columnMenuName(cutColumnName(n)));
      expect(messages.renameButtonName(n)).toBe(messages.renameButtonName(cutColumnName(n)));
      expect(messages.columnMenuName(n)).not.toMatch(/�/);
    }
  });
  it('un nom de 60 signes tient en entier dans le nom accessible', () => {
    expect(messages.columnMenuName('x'.repeat(60))).toContain('x'.repeat(60));
  });
  it('les entrées nomment les menus réels', () => {
    expect(messages.BOARD_ENTRY.columns).toBe('Colonnes…');
    expect(messages.BOARD_ENTRY.statusFollow).toBe('Choisir si déplacer une carte change son statut…');
    expect(messages.COLUMN_ENTRY.addTop).toBe('Ajouter une carte en haut');
  });
});
