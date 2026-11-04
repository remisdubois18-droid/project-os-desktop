/**
 * SM-02, étape 1 — référence de non-régression des 19 méthodes fournies (D-139, B-§38 de la matrice du Studio).
 * Fige ce que le moteur tire AUJOURD'HUI de chaque méthode (étapes, jalons, prérequis, livrables, réunions, éléments de
 * départ, simulation, évaluation sur projet vide, projet neuf créé par l'API réelle), défauts compris.
 *
 * Mode écriture réservé au script `scripts/fixtures/regenerer-reference-studio.mjs` (variable `SM02_ECRIRE_DANS`) : il
 * écrit la référence calculée dans un dossier temporaire ; c'est le script, pas l'essai, qui exige une ligne d'`ECARTS.md`
 * pour tout changement. Sans cette variable, l'essai compare à `tests/fixtures/studio-reference/` et échoue au moindre écart.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculerReference, methodesFournies, nomFichier, serialiser } from '../fixtures/studio-reference/calculer-reference';

const DOSSIER = join(__dirname, '..', 'fixtures', 'studio-reference');

/** Les 19 méthodes fournies à ce jour : une entrée de plus ou de moins impose de revoir la référence (et `ECARTS.md`). */
const ATTENDUES = [
  'builtin.simple@1.6.0', 'builtin.simple@1.3.0', 'builtin.simple@1.2.0', 'builtin.simple@1.1.0', 'builtin.simple@1.0.0',
  'builtin.phases@1.3.0', 'builtin.phases@1.0.0',
  'builtin.blank@1.1.0', 'builtin.blank@1.0.0',
  'builtin.board@1.0.0', 'builtin.board@1.2.0',
  'pret.etapes@1.0.0', 'pret.iterations_courtes@1.0.0', 'pret.flux@1.0.0', 'pret.cycle_v@1.0.0',
  'pret.services@1.0.0', 'pret.agile@1.0.0', 'pret.cinq_temps@1.0.0', 'pret.hybride@1.0.0',
];

describe('SM-02 — référence des 19 méthodes fournies', () => {
  it('le catalogue compte exactement les 19 méthodes attendues (clé@version)', () => {
    const vues = methodesFournies().map((m) => `${m.definition.key}@${m.definition.version}`);
    expect(vues).toHaveLength(19);
    expect([...vues].sort()).toEqual([...ATTENDUES].sort());
  });

  it('la référence calculée est identique à celle du dépôt, et identique deux fois de suite', async () => {
    const premiere = await calculerReference();
    const seconde = await calculerReference();
    const noms = Object.keys(premiere).sort();
    expect(noms).toHaveLength(19);
    // (1) deux calculs successifs : mêmes octets.
    for (const nom of noms) expect(serialiser(seconde[nom]), nom).toBe(serialiser(premiere[nom]));

    const ecrire = process.env.SM02_ECRIRE_DANS;
    if (ecrire !== undefined && ecrire !== '') {
      mkdirSync(ecrire, { recursive: true });
      for (const nom of noms) writeFileSync(join(ecrire, nom), serialiser(premiere[nom]));
      return;
    }
    // (2) contre le dépôt : mêmes fichiers, mêmes octets.
    const surDisque = readdirSync(DOSSIER).filter((f) => f.endsWith('.json')).sort();
    expect(surDisque).toEqual(noms);
    for (const nom of noms) expect(readFileSync(join(DOSSIER, nom), 'utf8'), nom).toBe(serialiser(premiere[nom]));
  });

  it('une méthode fournie est valide et le nom de fichier de chaque version est distinct', () => {
    const noms = methodesFournies().map((m) => nomFichier(m.definition));
    expect(new Set(noms).size).toBe(noms.length);
  });
});
