/**
 * TL1B (D-69) — contrôles statiques des sources : l'interface n'annonce la notification des cartes du tableau que lorsque
 * `shell.notifyBoardCards` est défini au contrat (le défaut d'A4, « l'interrupteur n'existe que dans un fichier », ne se
 * reproduit pas dans l'autre sens : pas de case avant la notification) ; les clés des lignes de la section neuve ne
 * collisionnent pas avec celles des groupes du projet.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shellParams } from '../../src/core/contracts/api/shell';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : /\.(tsx?|css)$/.test(f) ? [join(dir, f)] : []));

describe('sources de l’interface', () => {
  it('le texte « Notification des cartes du tableau » n’existe que si shell.notifyBoardCards est défini', () => {
    const defined = 'shell.notifyBoardCards' in shellParams;
    const hits = walk('src/renderer').filter((f) => readFileSync(f, 'utf8').includes('Notification des cartes du tableau'));
    if (!defined) expect(hits).toEqual([]);
    else expect(hits.length).toBeGreaterThan(0); // défini au contrat : la case existe à l'écran (jamais une notification sans son interrupteur)
  });

  it('clés propres à la section des cartes : jamais « groupe:identifiant », qui collisionnerait avec celles du projet', () => {
    const src = readFileSync('src/renderer/features/reminders/BoardCardsSection.tsx', 'utf8');
    expect(src).toContain('`board:${');
    expect(src).not.toMatch(/key=\{`\$\{l\.group\}:/);
    const code = src.replace(/\/\*[\s\S]*?\*\//g, ''); // sans les commentaires : seule l'écriture d'un attribut compte
    expect(code).not.toContain('data-group');
    expect(code).not.toContain('data-reminder-ref');
  });
});
