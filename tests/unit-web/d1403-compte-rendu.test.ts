/** D-1403 : compte rendu d'une récupération. Ce qui manque est dit, compté et nommé ; « aucune perte » seulement si rien n'en dit une. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SalvageResult } from '../../src/core/contracts/api/backup';
import { SalvagedWorkspace } from '../../src/renderer/features/backup/SalvageDialog';

const none = { count: 0, names: [] };
const base: SalvageResult = {
  directory: '/espaces/Agence (récupéré)',
  workspace: { id: 'w', name: 'Agence' },
  pages: { total: 200, damaged: 3 },
  summary: { projects: 1, items: 12 },
  rebuilt: none,
  lost: none,
  others: [],
  unplaced: 0,
  unlinked: 0,
  projectFolders: false,
  methods: [],
  files: { copied: 4, unread: [] },
  filesKeyLost: false,
  team: false,
};
const html = (over: Partial<SalvageResult> = {}) => renderToStaticMarkup(createElement(SalvagedWorkspace, { done: { ...base, ...over } }));
const text = (over: Partial<SalvageResult> = {}) => html(over).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('compte rendu d’une récupération', () => {
  it('tout est revenu : dit une fois, sans cadre d’alerte', () => {
    expect(text()).toContain('Il contient 1 projet et 12 éléments. Aucune perte n’a été trouvée.');
    expect(html()).not.toContain('data-salvage-missing');
    expect(text()).toContain('n’a pas été modifié. Gardez-le');
    expect(text()).not.toContain('équipe');
  });

  it('ce qui a été refait n’est pas une perte, et il est nommé', () => {
    const t = text({ rebuilt: { count: 1, names: [{ ref: 'A-3', name: 'Poser les prises', project: 'Accueil' }] } as never });
    expect(t).toContain('Un projet ou un élément ne se lisait plus : il a été refait d’après l’historique.');
    expect(t).toContain('A-3 « Poser les prises » (Accueil)');
    expect(t).toContain('Aucune perte n’a été trouvée.');
  });

  it.each<[string, Partial<SalvageResult>, string]>([
    ['fiche perdue', { lost: { count: 1, names: [{ name: '' }] } as never }, 'Un projet ou un élément est perdu.'],
    ['fiches perdues au-delà de la liste', { lost: { count: 202, names: Array.from({ length: 200 }, () => ({ ref: 'A-1', name: 'Tâche' })) } as never }, 'et 2 autres'],
    ['lignes comptées', { others: [{ label: 'commentaires', count: 4 }] }, 'Lignes perdues : commentaires (4).'],
    ['nombre inconnu', { others: [{ label: 'Journal', count: null }] }, 'Le fichier abîmé ne dit plus s’il y avait autre chose ici : Journal.'],
    ['ligne laissée de côté', { unplaced: 1 }, 'Une ligne lue a été laissée de côté'],
    ['lien vidé', { unlinked: 2 }, '2 liens menaient à une information perdue : ils ont été retirés.'],
    ['méthode perdue', { methods: [{ project: 'Accueil', method: 'Maison', instead: 'Projet simple' }] }, 'La méthode du projet « Accueil » est perdue. « Projet simple » la remplace.'],
    ['fichiers illisibles', { files: { copied: 0, unread: Array.from({ length: 23 }, (_, i) => `files/${i}`) } }, 'et 3 de plus'],
    ['clé des fichiers perdue', { filesKeyLost: true }, 'ces fichiers ne s’ouvriront plus'],
  ])('%s : dit, et jamais « aucune perte »', (_, over, said) => {
    const t = text(over);
    expect(t).toContain(said);
    expect(t).toContain('Ce qui manque ou reste à vérifier');
    expect(t).not.toContain('Aucune perte');
    expect(t).not.toContain('(s)');
  });

  it('projets rangés dans leur dossier : l’ancien Espace de travail ne doit plus servir', () => {
    expect(text({ projectFolders: true })).toContain('N’utilisez plus que cet Espace de travail');
    expect(text()).not.toContain('N’utilisez plus');
  });

  it('équipe quittée et restes à côté : dits avec quoi faire', () => {
    const t = text({ team: true, leftovers: ['/espaces/.reste'] });
    expect(t).toContain('demandez un code d’invitation à un administrateur de l’équipe');
    expect(t).toContain('/espaces/.reste');
  });
});
