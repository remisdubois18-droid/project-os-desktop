/**
 * D-1248 : les trois modèles pour la protection des données s'ouvrent depuis « Durées de conservation » et l'Aide, sans version périmée ni
 * affirmation fausse sur la liste de la CNIL.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GuideHelp, GUIDE_CHAPTERS } from '../../src/renderer/features/help/guide-help';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { requestGuideChapter } from '../../src/renderer/shell/menu/help-request';

const root = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const page = GUIDE_CHAPTERS.find((c) => c.file === 'MODELES-RGPD')!;

describe('modèles pour la protection des données (D-1248)', () => {
  it('un chapitre du guide, avec ses trois modèles', () => {
    expect(page.title).toBe('Modèles pour la protection des données');
    for (const title of ['## Fiche du registre', '## Analyse d’impact', '## Information des participants']) expect(page.text).toContain(title);
  });

  it('dit les personnes et les fichiers que l’ancien texte oubliait, sans numéro de version', () => {
    for (const word of ['Invités à un événement', 'inscrites à une formation', 'formulaire ou à un sondage', 'compétences', 'Contacts des fournisseurs', 'pages pour téléphone']) expect(page.text).toContain(word);
    expect(page.text).not.toMatch(/version 0\.\d/);
    expect(page.text).toMatch(/L’enregistrement de réunions et\s+l’envoi à une IA n’y sont pas cités/);
  });

  it('demandé par une rubrique, le chapitre s’ouvre ; un nom inconnu ouvre le début du guide', () => {
    const shown = (open?: string) => /data-guide-chapter="([^"]+)"/.exec(renderToStaticMarkup(createElement(GuideHelp, { open })))?.[1];
    expect(shown('MODELES-RGPD')).toBe('MODELES-RGPD');
    expect(shown('inconnu')).toBe('00-depart-rapide');
    requestGuideChapter('MODELES-RGPD');
    expect(renderToStaticMarkup(createElement(HelpPage, {}))).toContain('data-guide-chapter="MODELES-RGPD"');
  });

  it('les autres documents y renvoient, sans copie des modèles', () => {
    expect(read('src/renderer/features/retention/RetentionPage.tsx')).toMatch(/requestGuideChapter\('MODELES-RGPD'\)/);
    for (const doc of ['docs/exploitation/RGPD.md', 'docs/exploitation/GUIDE_DSI.md', 'docs/guide/README.md']) expect(read(doc), doc).toContain('MODELES-RGPD.md');
    expect(read('docs/exploitation/RGPD.md')).not.toMatch(/## Trame \d/);
  });
});
