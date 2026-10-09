/**
 * Lot L5-4, côté écran (arbitrage REP-20261009-1030 §3) : une extrémité de remplacement (`nature: 'replacement'`)
 * s'affiche avec sa charge — référence, titre, état, « supprimé » — mais **non ouvrable** (aucun bouton : l'objet
 * est hors de la copie détenue) ; jamais de nom ni de statut de projet cible, de type ni de dates. Elle reste
 * distincte de l'extrémité masquée (libellé neutre). `linkEventDetail` (historique du projet) rend l'événement d'un
 * lien vers elle avec la même charge, marquée « hors de la copie détenue » — lue depuis `data.toEnd` joint à la
 * lecture (`history.list`), jamais depuis un enrichissement de l'événement.
 * Rendu par `react-dom/server`, comme `portfolio-extremite-masquee.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DependencyEdge, DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { HistoryEvent, LinkEnd } from '../../src/core/contracts/entities';
import { isMaskedEnd } from '../../src/core/access/masking';
import { replacementEnd, REPLACEMENT_END_LABEL } from '../../src/core/portfolio/dependencies';
import { DependencyTable } from '../../src/renderer/features/portfolio/shared';
import { linkEventDetail } from '../../src/renderer/features/projects/ProjectHistory';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const end = (over: Partial<DependencyEnd>): DependencyEnd => ({
  itemId: 'i-a1',
  ref: 'A-1',
  title: 'Livrer le lot',
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'En cours',
  category: 'active',
  start: '2026-09-01',
  due: '2026-09-30',
  projectId: 'p-alpha',
  projectName: 'Alpha',
  projectStatus: 'active',
  ...over,
});

/** Charge D8 servie par `links.list` quand l'objet cible est hors de la copie (aucune donnée du projet cible). */
const charge = (over?: Partial<LinkEnd>): LinkEnd => ({
  itemId: 'objet-de-b',
  projectId: 'p-beta',
  ref: 'B-12',
  title: 'Fournir le réseau',
  stateLabel: 'En cours',
  category: 'active',
  deleted: false,
  computedAt: '2026-10-08T12:00:00Z',
  ...over,
});

const edge = (downstream: DependencyEnd, upstream: DependencyEnd): DependencyEdge => ({
  linkId: 'lien-1',
  linkProjectId: downstream.projectId,
  downstream,
  upstream,
  crossProject: downstream.projectId !== upstream.projectId,
  conflicts: [],
  createdAt: '2026-10-01T20:00:00.000Z',
  createdBy: 'Lou',
});

const render = (edges: DependencyEdge[], currentProjectId: string | null) =>
  renderToStaticMarkup(
    createElement(
      NavigationContext.Provider,
      { value: { route: { kind: 'projects' }, navigate: () => undefined } },
      createElement(DependencyTable, { edges, currentProjectId, onItem: () => undefined, caption: 'Dépendances', testId: 'essai' }),
    ),
  );

/** Contenu de la cellule `<td>` d'indice `col` de la première ligne. */
const cell = (html: string, col: number): string => {
  const row = html.slice(html.indexOf('<tbody>'));
  const cells = row.split('<td>').slice(1).map((c) => c.slice(0, c.indexOf('</td>')));
  return cells[col] ?? '';
};

describe('onglet « Dépendances » : extrémité de remplacement (L5-4)', () => {
  for (const current of ['p-alpha', null]) {
    it(`amont servi par la charge, ${current ? 'onglet du projet' : 'vue du portefeuille'} : visible, non ouvrable, sans projet cible`, () => {
      const up = replacementEnd(charge());
      expect(up.nature).toBe('replacement');
      expect(isMaskedEnd(up)).toBe(false);
      const html = render([edge(end({}), up)], current);
      const upCell = cell(html, 1);
      // Charge affichée : référence, titre, état, marque — mais jamais bouton ni projet cible, ni type ni dates.
      expect(upCell).toContain('data-replacement-end');
      expect(upCell).toContain('B-12');
      expect(upCell).toContain('Fournir le réseau');
      expect(upCell).toContain('En cours');
      expect(upCell).toContain(REPLACEMENT_END_LABEL);
      expect(upCell).not.toContain('<button');
      for (const leak of ['Beta', 'p-beta', 'clôturé', 'archivé', 'Action', 'échéance', 'début', 'projet non accessible']) {
        expect(upCell).not.toContain(leak);
      }
      // L'aval réel garde son bouton ; l'arête reste signalée « entre projets » (le lien existe).
      expect(cell(html, 0)).toContain('<button');
      expect(upCell).toContain('entre projets');
      // Distincte de l'extrémité masquée : pas le libellé neutre.
      expect(upCell).not.toContain('élément d’un projet non accessible');
    });
  }

  it('charge « supprimée » : l’indicateur est affiché ; état absent : la marque seule reste', () => {
    const up = replacementEnd(charge({ deleted: true, stateLabel: null }));
    const upCell = cell(render([edge(end({}), up)], 'p-alpha'), 1);
    expect(upCell).toContain('supprimé');
    expect(upCell).toContain(REPLACEMENT_END_LABEL);
    expect(upCell).not.toContain('<button');
  });
});

describe('historique du projet : lien vers une extrémité de remplacement (L5-4)', () => {
  const ev = (over: Partial<HistoryEvent>): HistoryEvent => ({
    seq: 9,
    id: 'ev-1',
    at: '2026-10-09T10:00:00Z',
    actorId: 'u',
    actorName: 'Point',
    projectId: 'p-alpha',
    entityKind: 'link',
    entityId: 'l-posed',
    action: 'created',
    changes: [],
    data: { fromId: 'i-a1', toId: 'objet-de-b', kind: 'depends_on', toProjectId: 'p-beta', toEnd: charge() },
    correlationId: null,
    ...over,
  });
  const byId = new Map([['i-a1', { id: 'i-a1', ref: 'A-1', title: 'Livrer le lot' }]]);
  const names = new Map([['p-beta', 'Beta']]);

  it('événement du projet : « A-1 dépend de B-12 », charge marquée, aucun nom de projet cible', () => {
    const d = linkEventDetail(ev({}), byId, names, 'p-alpha');
    expect(d.subject).toBe('Dépendance');
    expect(d.targetId).toBe('i-a1'); // l'aval seul est ouvrable
    expect(d.detail).toBe(`A-1 « Livrer le lot » dépend de B-12 « Fournir le réseau » (${REPLACEMENT_END_LABEL})`);
    expect(d.detail).not.toContain('Beta');
  });

  it('suppression : même charge si elle est encore jointe à la lecture', () => {
    const d = linkEventDetail(ev({ action: 'deleted' }), byId, names, 'p-alpha');
    expect(d.detail).toBe(`A-1 « Livrer le lot » ne dépend plus de B-12 « Fournir le réseau » (${REPLACEMENT_END_LABEL})`);
  });

  it('dépendance entrante : la charge nomme la cible, l’aval hors copie n’est jamais nommé', () => {
    // Événement d'un autre projet visant celui-ci : la cible est hors de `items` — la charge jointe la nomme.
    const d = linkEventDetail(ev({ projectId: 'p-beta', data: { fromId: 'objet-aval-de-b', toId: 'objet-de-b', kind: 'depends_on', toProjectId: 'p-alpha', toEnd: charge() } }), byId, names, 'p-alpha');
    expect(d.subject).toBe('Dépendance entrante');
    expect(d.targetId).toBeNull(); // rien d'ouvrable : ni la cible (hors copie) ni l'aval
    expect(d.detail).toBe(`Un élément du projet « Beta » dépend désormais de B-12 « Fournir le réseau » (${REPLACEMENT_END_LABEL})`);
    expect(d.detail).not.toContain('objet-aval-de-b');
  });

  it('objet présent : la charge jointe n’est jamais servie (le vrai objet prime, D4)', () => {
    const held = new Map([...byId, ['objet-de-b', { id: 'objet-de-b', ref: 'B-12', title: 'Réseau livré' }]]);
    const d = linkEventDetail(ev({}), held, names, 'p-alpha');
    expect(d.detail).toBe('A-1 « Livrer le lot » dépend de B-12 « Réseau livré »');
    expect(d.detail).not.toContain(REPLACEMENT_END_LABEL);
  });
});
