/**
 * W3-2 : le guide du Studio (01 à 08) suivi mot pour mot devant l’écran réel.
 * - 01, étape 6 : après « Créer et essayer ma méthode », le brouillon est déjà enregistré et « Enregistrer le brouillon » est grisé
 *   (prouvé par `tests/e2e/w3-2-methode-personnalisee.spec.ts`) : le guide ne doit pas demander de cliquer sur un bouton grisé.
 * - 03 et 08 : l’écran dit « statut » (pas « état ») pour les statuts d’une carte et ceux qui disparaissent à la migration.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const guide = (n: string) => readFileSync(`docs/guide/studio/${n}.md`, 'utf8');

describe('W3-2 : guide du Studio fidèle à l’écran', () => {
  it('01 : dit que le brouillon est déjà enregistré après la création, bouton grisé tant que rien ne change', () => {
    const t = guide('01-creer-une-methode');
    expect(t).toMatch(/déjà enregistré/);
    expect(t).toMatch(/grisé/);
  });
  it('03 : « fait » est un statut', () => {
    expect(guide('03-ajouter-un-document')).not.toMatch(/dans un état « fait »/);
    expect(guide('03-ajouter-un-document')).toMatch(/dans un statut « fait »/);
  });
  it('08 : les statuts à faire correspondre', () => {
    expect(guide('08-migrer-un-projet')).not.toMatch(/états à faire correspondre/);
    expect(guide('08-migrer-un-projet')).toMatch(/statuts à faire correspondre/);
  });
});
