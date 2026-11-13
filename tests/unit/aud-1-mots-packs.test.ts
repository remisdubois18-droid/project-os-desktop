/**
 * AUD-1 : mots des phrases rendues par `core/packs` (notes de l’insertion dans une méthode, montrées à l’écran) : aucun « (s) » ni « (nt) »,
 * et les états d’un élément s’appellent « statuts » (SM-27). La garde de SM-27 ne balaie pas ce dossier ; elle est aussi aveugle aux textes
 * collés à une expression. Ce balayage lit le source brut, hors commentaires.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DOSSIERS = ['src/core/packs', 'src/backend/modules/packs', 'src/backend/modules/studio', 'src/core/studio'];

function lignes(): { f: string; n: number; l: string }[] {
  const out: { f: string; n: number; l: string }[] = [];
  for (const d of DOSSIERS)
    for (const name of readdirSync(d).filter((x) => x.endsWith('.ts'))) {
      readFileSync(join(d, name), 'utf8')
        .split('\n')
        .forEach((l, i) => {
          const t = l.trim();
          if (!(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'))) out.push({ f: `${d}/${name}`, n: i + 1, l: t });
        });
    }
  return out;
}

describe('AUD-1 : mots des phrases de core/packs', () => {
  it('aucun « (s) » ni « (nt) » accolé à un mot dans un texte', () => {
    const trouves = lignes().filter(({ l }) => /\b(champ|reste|alerte|problème|élément|projet|erreur|statut|étape|modèle|document|réunion|version|type|valeur|lien|carte|colonne|règle|point|jalon|section|transition)\((s|nt)\)/.test(l));
    expect(trouves.map((x) => `${x.f}:${x.n} : ${x.l.slice(0, 110)}`)).toEqual([]);
  });
  it('un texte ne commence pas par « États » (ce sont des statuts)', () => {
    const trouves = lignes().filter(({ l }) => /[`'"]États\b/.test(l));
    expect(trouves.map((x) => `${x.f}:${x.n} : ${x.l.slice(0, 110)}`)).toEqual([]);
  });
});
