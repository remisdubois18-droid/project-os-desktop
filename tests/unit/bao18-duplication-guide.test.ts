/**
 * BAO-18, étape B — la section « Dupliquer un projet » du guide (`docs/guide/04-projets-vues.md`, fin du chapitre 4) dit les mêmes bornes et les mêmes
 * refus que le code : 500 éléments, décalage de −3650 à 3650 jours du calendrier, statut de départ, tableau libre renvoyé vers « Copier le tableau ».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROJECT_COPY_ITEMS_MAX, PROJECT_COPY_SHIFT_MAX } from '../../src/core/domain/project-copy';
import { PROJECT_COPY_COPIED, PROJECT_COPY_ENTRY, PROJECT_COPY_NEVER, PROJECT_COPY_ALL_OR_NOTHING } from '../../src/renderer/features/projects/project-copy/project-copy-messages';

const guide = readFileSync('docs/guide/04-projets-vues.md', 'utf8');
const section = guide.slice(guide.indexOf('## Dupliquer un projet'));

describe('guide : « Dupliquer un projet »', () => {
  it('la section existe, à la fin du chapitre, et nomme le bouton tel qu’il est écrit', () => {
    expect(guide.indexOf('## Dupliquer un projet')).toBeGreaterThan(guide.indexOf('## Mon travail : « À faire cette semaine »'));
    expect(section).toContain(`**${PROJECT_COPY_ENTRY}**`);
  });
  it('les bornes et les refus du code', () => {
    expect(section).toContain(`**${PROJECT_COPY_ITEMS_MAX} éléments** au plus`);
    expect(section).toContain(`de −${PROJECT_COPY_SHIFT_MAX} à ${PROJECT_COPY_SHIFT_MAX}`);
    expect(section).toContain('**statut de départ**');
    expect(section).toContain('« Copier le tableau »');
    // « aucun refus n’est inscrit au Journal » portait sur un compte qui ne lit qu’une partie du projet : retiré (D-313).
  });
  it('les cartes archivées ne sont pas dupliquées ; seules les étiquettes posées sur un élément dupliqué sont recréées', () => {
    expect(section).toContain('**cartes archivées du\ntableau**');
    expect(section).toContain('**posées sur un élément dupliqué**');
  });
  it('fenêtre et guide : une fiche de document ou de budget se duplique, rien ne reste en partie créé, contraintes et dates limites suivent', () => {
    const never = PROJECT_COPY_NEVER.join(' ');
    expect(never).not.toMatch(/\ble budget\b|automatisations|pièces jointes, les documents/i);
    expect(never).toContain('Les fichiers des documents, leurs versions');
    expect(PROJECT_COPY_COPIED.join(' ')).toMatch(/lignes de budget et les documents.*contraintes de date et les dates limites/s);
    expect(PROJECT_COPY_ALL_OR_NOTHING).toMatch(/rien n’est créé/);
    const text = section.slice(0, section.indexOf('\n## ', 4)).replace(/\s+/g, ' ');
    expect(text).not.toMatch(/en partie créé|les documents et leurs versions|le budget, les temps passés|automatisations/);
    for (const word of ['rien n’est créé', 'date limite', 'contrainte de date', 'automatismes', 'affectations de personnes']) expect(text).toContain(word);
  });
  // D-314, D-351 : carte, tableau et modèle de carte passent par le lot de l'écran, comme la duplication d'un projet.
  it('copie d’un élément, d’une colonne, d’un tableau et carte tirée d’un modèle : tout ou rien, jamais une copie partielle', () => {
    const text = guide.slice(0, guide.indexOf('## Dupliquer un projet')).replace(/\s+/g, ' ');
    expect(text).not.toMatch(/n’est pas atomique|existe, partiel|les cartes déjà copiées restent/);
    expect(text).toContain('**Tout ou rien.** Si la carte, une étiquette ou une case est refusée, rien n’est créé');
    expect(text).toContain('**Tout ou rien** : si vous l’arrêtez ou si une opération échoue, rien n’est créé');
  });
});
