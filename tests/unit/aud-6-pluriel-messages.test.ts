/**
 * AUD-6 : les messages que le module « documents » et le noyau des documents et des formats rendent à l’écran ou à
 * l’historique n’ont plus de pluriel entre parenthèses (« problème(s) », « image(s) »), règle R10 : `plural` du noyau.
 * Essai de texte sur les sources (les commentaires sont écartés).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRS = ['src/backend/modules/documents', 'src/core/documents', 'src/core/formats', 'src/core/presentations', 'src/core/spreadsheets'];
const MOT = /(?:écart|emplacement|valeur|ligne|problème|image|page|tâche|colonne|cellule|ressource|champ|fichier|version|document|élément|erreur|modèle|signalé|absent|rempli|raccourci|détecté|délimité|ignoré|trouvé|ajouté|retiré|conservé|perdu)e?\(s\)/;

describe('pluriel des messages du domaine documents et formats (AUD-6)', () => {
  it('aucun message ne contient « mot(s) »', () => {
    const fautes: string[] = [];
    let lus = 0;
    for (const dir of DIRS) {
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
        lus++;
        readFileSync(join(dir, f), 'utf8').split('\n').forEach((line, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
          if (MOT.test(line)) fautes.push(`${dir}/${f}:${i + 1}: ${line.trim().slice(0, 160)}`);
        });
      }
    }
    expect(lus).toBeGreaterThan(50);
    expect(fautes).toEqual([]);
  });
});
