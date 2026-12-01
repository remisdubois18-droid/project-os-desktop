/**
 * EQUIPE-DROITS, étape 1b, relance 1, point 4 (demandes 1b-D3 et 1b-D4, accordées ; décision 3 de la coordination, D-274) : une seule
 * mention pour une extrémité qu'on ne peut pas ouvrir — « non consultable ici » (`REPLACEMENT_END_LABEL`), vraie sur une copie (objet
 * absent) comme sur un poste qui détient le projet (objet non lu).
 * - historique d'un projet (`describeProjectEvent`) : le texte en dur « hors de la copie détenue » est remplacé par la constante, comme
 *   les deux autres mentions du même fichier (`linkEventDetail`) ;
 * - règles affichées sous la vue des dépendances (`DEPENDENCY_RULES`) : la dernière ligne dit les deux cas, amont comme aval.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { DEPENDENCY_RULES, REPLACEMENT_END_LABEL } from '../../src/core/portfolio/dependencies';
import { describeProjectEvent, linkEventDetail } from '../../src/renderer/features/projects/history-text';

const method = { definition: { objectTypes: [], workflows: [], phases: [] } } as unknown as MethodVersionRecord;
const created = (data: Record<string, unknown>): HistoryEvent =>
  ({ id: 'e', seq: 1, at: '2026-12-01T10:00:00Z', actorName: 'Marc', projectId: 'p', entityKind: 'link', entityId: 'l', action: 'created', changes: [], data }) as unknown as HistoryEvent;
const item = { id: 'a', ref: 'A-1', title: 'Action Alpha', typeKey: 'action' };

describe('relance 1 de 1b, point 4 : une seule mention « non consultable ici »', () => {
  it('historique du projet : la cible servie par la charge du lien porte la mention de la constante, jamais l’ancien texte', () => {
    const ev = created({ fromId: 'a', toId: 'absent', kind: 'depends_on', toEnd: { ref: 'B-12', title: 'Charge' } });
    const { subject, detail } = describeProjectEvent(ev, method, new Map([[item.id, item]]));
    expect(REPLACEMENT_END_LABEL).toBe('non consultable ici');
    expect(subject).toBe('Dépendance');
    expect(detail).toBe('A-1 « Action Alpha » dépend de B-12 « Charge » (non consultable ici)');
    expect(detail).not.toContain('hors de la copie détenue');
    // Même mention que l'historique d'un élément du même fichier (une seule constante).
    const other = linkEventDetail(ev, new Map([[item.id, item]]) as never, new Map(), 'p');
    expect(other.detail).toContain(`B-12 « Charge » (${REPLACEMENT_END_LABEL})`);
  });

  it('historique du projet : une cible détenue reste sans mention', () => {
    const target = { id: 'b', ref: 'A-2', title: 'Amont', typeKey: 'action' };
    const ev = created({ fromId: 'a', toId: 'b', kind: 'depends_on' });
    const { detail } = describeProjectEvent(ev, method, new Map([[item.id, item], [target.id, target]]));
    expect(detail).toBe('A-1 « Action Alpha » dépend de A-2 « Amont »');
  });

  it('règles de la vue des dépendances : la dernière dit l’élément non consultable (copie ou élément non lu d’un autre projet), sans l’ancien texte', () => {
    expect(DEPENDENCY_RULES.at(-1)).toBe(
      'Un élément non consultable ici (absent de la copie détenue, ou élément d’un autre projet que votre compte ne lit pas) est montré par sa référence, son titre et son état — jamais son projet ; il n’est pas ouvrable et les conflits sont calculés sur ces seules données.',
    );
    expect(DEPENDENCY_RULES.join('\n')).not.toMatch(/Un élément amont hors de la copie détenue|charge servie par le lien/);
    expect(DEPENDENCY_RULES).toHaveLength(6);
  });
});
