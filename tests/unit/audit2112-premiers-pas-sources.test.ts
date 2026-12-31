/**
 * Audit du 21/12/2026, chantier « Premiers pas et aide » — contrôles qui lisent les sources (côté Node) : chaque libellé d'écran
 * cité par une fiche « Comment faire… » existe dans l'application ; « Votre nom » hors du bloc replié de l'accueil ; « Moi (nom) »
 * dans les listes de personnes ; critères de la recherche repliés ; plus de numéro de version dans « Nouveau projet ».
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOW_TO } from '../../src/core/ui/how-to';

const lire = (chemin: string): string => readFileSync(chemin, 'utf8');

/** Tout le texte des sources de l'application (core et renderer), sans le fichier des fiches lui-même. */
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !p.endsWith(join('core', 'ui', 'how-to.ts'))) out.push(lire(p));
  }
  return out;
}

describe('NOV-02 — fiches fidèles à l’application', () => {
  it('chaque libellé d’écran cité entre « » existe dans l’application (sauf les exemples)', () => {
    const corpus = [...sources('src/renderer'), ...sources('src/core')].join('\n').replace(/[’']/g, '’');
    // « Voir … de plus » : le bouton porte un nombre à la place des points (`tests/unit-web/d1435-chemins-du-guide.test.ts`).
    const examples = new Set(['Comité de suivi', 'Moi', 'Faire une copie de sécurité', 'Voir … de plus']);
    const missing: string[] = [];
    for (const t of HOW_TO)
      for (const s of t.steps)
        for (const m of s.matchAll(/«\s([^»]+?)\s»/g)) {
          const label = m[1]!.replace(/[’']/g, '’');
          if (!examples.has(label) && !corpus.includes(label.replace(/^\+ /, ''))) missing.push(`${t.id} : « ${label} »`);
        }
    expect(missing).toEqual([]);
  });

  it('V-21 : un bouton cité porte ce nom entier à l’écran, et le geste nommé est celui de l’écran', () => {
    const stripped = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    const corpus = stripped([...sources('src/renderer'), ...sources('src/core/methods/builtin')].join('\n')).replace(/[’']/g, '’').replace(/\s+/g, ' ');
    const missing: string[] = [];
    for (const t of HOW_TO)
      for (const s of t.steps)
        for (const m of s.matchAll(/(?:[Cc]liquez(?: sur)?|puis|prépare|^)\s?«\s([^»]+?)\s»/g)) {
          const label = m[1]!.replace(/[’']/g, '’');
          // « + Action » : le « + » précède le nom du type, écrit dans la méthode.
          const name = label.replace(/^\+ /, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (!new RegExp(`[>’"\`}] ?${name} ?[<’"\`{]`).test(corpus)) missing.push(`${t.id} : « ${label} »`);
        }
    expect(missing).toEqual([]);
    const minutes = HOW_TO.find((t) => t.id === 'compte-rendu')!.steps.join('\n');
    for (const b of ['Fiche et statut', 'Tenue', 'Commencer le compte rendu', 'Enregistrer les corrections', 'Valider le compte rendu']) expect(minutes).toContain(`« ${b} »`);
    expect(HOW_TO.flatMap((t) => t.steps).join('\n')).not.toMatch(/[Pp]ubliez/);
  });

  it('l’accueil emploie la même phrase « mot de passe oublié » que l’Aide', () => {
    expect(lire('src/renderer/shell/Welcome.tsx')).toContain('<p>{PASSWORD_FORGOTTEN_TEXT}</p>');
  });
});

describe('écrans', () => {
  it('« Votre nom » est visible à la création, hors du bloc replié', () => {
    const w = lire('src/renderer/shell/Welcome.tsx');
    const debut = w.indexOf('data-create-options');
    expect(w.slice(debut, w.indexOf('</details>', debut))).not.toContain('ws-user');
    expect(w).toContain('label="Votre nom"');
  });

  it('« Moi (nom) » pour la personne du poste', () => {
    expect(lire('src/renderer/components/PersonInput.tsx')).toContain('`Moi (${c.name})`');
  });

  it('critères de la recherche repliés sous « Plus de critères », après les résultats', () => {
    expect(lire('src/renderer/features/search/SearchDialog.tsx')).toMatch(/<details className="search-more-criteria"[\s\S]*SEARCH_ARCHIVED_LABEL[\s\S]*<\/details>/);
  });

  it('plus de numéro de version dans la liste des méthodes de « Nouveau projet »', () => {
    const w = lire('src/renderer/features/projects/NewProjectWizard.tsx');
    expect(w).not.toContain('v{m.version}');
    expect(w).not.toContain('v{e.definition.version}');
  });
});
