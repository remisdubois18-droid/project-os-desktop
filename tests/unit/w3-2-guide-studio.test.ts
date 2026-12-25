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
  it('01, étape 6 : dit que la fenêtre d’essai est ouverte et comment la fermer, puis que le brouillon est déjà enregistré, bouton grisé', () => {
    const lignes = guide('01-creer-une-methode').split('\n');
    const etape5 = lignes.find((l) => l.startsWith('5. '))!;
    const etape6 = lignes.find((l) => l.startsWith('6. '))!;
    expect(etape5).toMatch(/fenêtre \*\*Essayer ma méthode\*\* s’ouvre/);
    expect(etape6).toMatch(/Fermez cette fenêtre/);
    expect(etape6).toMatch(/\*\*Fermer\*\*/);
    expect(etape6).toMatch(/Échap/);
    expect(etape6).toMatch(/déjà enregistré/);
    expect(etape6).toMatch(/\*\*Enregistrer le brouillon\*\* est grisé/);
    // L’ancienne consigne (cliquer sur le bouton juste après la création) ne revient pas.
    expect(etape6).not.toMatch(/^6\. (Cliquez|Clique) sur \*\*Enregistrer le brouillon/);
    expect(etape6).not.toMatch(/Cliquez sur \*\*Enregistrer le brouillon\*\*\s*;/);
  });
  it('03 : un document compte dans un statut terminé', () => {
    expect(guide('03-ajouter-un-document')).not.toMatch(/dans un état « fait »/);
    expect(guide('03-ajouter-un-document')).toMatch(/dans un statut terminé/);
  });
  it('08 : les statuts à faire correspondre', () => {
    expect(guide('08-migrer-un-projet')).not.toMatch(/états à faire correspondre/);
    expect(guide('08-migrer-un-projet')).toMatch(/statuts à faire correspondre/);
  });
  it('08 (W4-5) : le guide cite les deux phrases de l’écran, l’une comme information et non comme échec', () => {
    const t = guide('08-migrer-un-projet');
    expect(t).toMatch(/« Avant de changer de version, il reste à faire : » \(bandeau bleu\) : ce n’est pas une erreur/);
    expect(t).toMatch(/« Changement impossible en l’état : » \(bandeau orangé\)/);
    // Le bandeau orangé n’a pas une seule cause (revue g48, studio-mots-3) : le guide ne doit pas promettre qu’une autre version suffit.
    expect(t).toMatch(/« Changement impossible en l’état : » \(bandeau orangé\) : l’écran donne chaque raison/);
    expect(t).toMatch(/projet a été rendu[^\n]*il ne change plus de version sur votre poste/);
    expect(t).not.toMatch(/n’existe plus dans la nouvelle ; l’écran liste ce qui bloque, il faut choisir une autre version/);
    expect(t).not.toMatch(/> « Changement impossible en l’état : » : l’écran liste ce qui bloque ; corrigez-le/);
  });
});
