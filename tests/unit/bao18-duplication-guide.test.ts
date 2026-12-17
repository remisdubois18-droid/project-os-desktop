/**
 * BAO-18, étape B — la section « Dupliquer un projet » du guide (`docs/guide/04-projets-vues.md`, fin du chapitre 4) dit les mêmes bornes et les mêmes
 * refus que le code : 500 éléments, décalage de −3650 à 3650 jours du calendrier, statut de départ, tableau libre renvoyé vers « Copier le tableau ».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROJECT_COPY_ITEMS_MAX, PROJECT_COPY_SHIFT_MAX } from '../../src/core/domain/project-copy';
import { PROJECT_COPY_ENTRY } from '../../src/renderer/features/projects/project-copy/project-copy-messages';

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
});
