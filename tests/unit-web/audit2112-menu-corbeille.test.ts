/**
 * Audit du 21/12/2026 (NOV-19) : « Corbeille du projet » sous le menu du projet, seulement quand la rubrique « Éléments
 * supprimés » existe (pas sur une copie de projet), marquée quand elle est ouverte.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProjectMenu } from '../../src/renderer/features/projects/project-menu/ProjectMenu';

const groups = (withTrash: boolean) => [
  { key: 'pilotage', label: 'Tableau de bord', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }] },
  { key: 'fiche', label: 'Fiche projet', tabs: [{ key: 'tab:sheet', label: 'Fiche projet' }, ...(withTrash ? [{ key: 'tab:trash', label: 'Éléments supprimés' }] : [])] },
];
const render = (withTrash: boolean, active = 'cockpit') => renderToStaticMarkup(createElement(ProjectMenu<string>, { groups: groups(withTrash), active, onChange: () => undefined, onSpace: () => undefined }));

describe('lien « Corbeille du projet »', () => {
  it('présent quand la rubrique existe, après les espaces', () => {
    const html = render(true);
    expect(html).toMatch(/<button[^>]*data-testid="project-menu-trash"[^>]*>Corbeille du projet<\/button>/);
    expect(html.indexOf('project-menu-trash')).toBeGreaterThan(html.indexOf('project-spaces-list'));
  });
  it('absent sans la rubrique (copie de projet)', () => {
    expect(render(false)).not.toContain('Corbeille du projet');
  });
  it('marqué quand la corbeille est ouverte', () => {
    expect(render(true, 'tab:trash')).toMatch(/aria-current="page"[^>]*data-testid="project-menu-trash"|data-testid="project-menu-trash"[^>]*aria-current="page"/);
  });
});
