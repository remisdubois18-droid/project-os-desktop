/**
 * Audit du 21/12/2026 (NOV-19) : « Éléments supprimés » sous le menu du projet, seulement quand la rubrique « Éléments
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

describe('lien « Éléments supprimés »', () => {
  it('présent quand la rubrique existe, après les espaces', () => {
    const html = render(true);
    expect(html).toMatch(/<button[^>]*data-testid="project-menu-trash"[^>]*>Éléments supprimés<\/button>/);
    expect(html.indexOf('project-menu-trash')).toBeGreaterThan(html.indexOf('project-spaces-list'));
  });
  it('absent sans la rubrique (copie de projet)', () => {
    expect(render(false)).not.toContain('Éléments supprimés');
  });
  it('corbeille ouverte : montrée une seule fois, par la rubrique de son espace (D-644)', () => {
    const html = render(true, 'tab:trash');
    expect(html).not.toContain('data-testid="project-menu-trash"');
    expect(html).toMatch(/aria-current="page"[^>]*data-tab="tab:trash"/);
  });
});
