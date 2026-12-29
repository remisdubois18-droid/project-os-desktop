/**
 * Corbeille commune et suppression définitive (D-326) : regroupement des points et sondages avec les éléments, boutons
 * « Supprimer définitivement » et « Vider la corbeille » (rendu statique), phrases de confirmation et ligne du journal effacée.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { isPurgedEventData, PURGED_EVENT_LABEL, scrubPurged, scrubPurgedJson, type TrashEntry } from '../../src/core/trash';
import { moduleSummary } from '../../src/renderer/features/projects/history-text';
import { foreignLockOf, LockTakeOverPanel } from '../../src/renderer/shell/LockTakeOver';
import { TrashTable } from '../../src/renderer/features/trash/TrashPanel';
import { emptyConfirmMessage, filesLeftText, groupTrash, purgeConfirmMessage } from '../../src/renderer/features/trash/trash-model';

const project = (over: Partial<Project> & { id: string; name: string }): Project =>
  ({ code: null, description: '', methodKey: 'builtin.simple', methodVersion: '1.7.0', status: 'active', fields: {}, currentPhase: null, createdAt: '', createdBy: 'Alex', updatedAt: '', updatedBy: 'Alex', rev: 1, ...over }) as Project;
const item = (ref: string, deletedAt: string | null): Item =>
  ({ id: `id-${ref}`, projectId: 'p1', typeKey: 'action', ref, title: `Titre ${ref}`, state: 'a_faire', fields: {}, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 'Alex', updatedAt: '', updatedBy: 'Alex', rev: 1, deletedAt }) as Item;
const entry = (kind: TrashEntry['kind'], id: string, deletedAt: string): TrashEntry => ({ kind, id, projectId: 'p1', ref: null, title: `Objet ${id}`, typeLabel: kind === 'report' ? 'Point d’avancement' : 'Sondage', deletedAt, deletedBy: 'Camille' });

describe('regroupement', () => {
  it('un projet sans élément supprimé mais avec un point en corbeille est montré ; les lignes d’éléments de trash.list sont ignorées', () => {
    const p1 = project({ id: 'p1', name: 'Alpha' });
    const groups = groupTrash([{ project: p1, items: [item('A-1', null)], others: [entry('item', 'x', '2026-12-01'), entry('report', 'r1', '2026-12-01'), entry('survey', 's1', '2026-12-02')] }]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items).toEqual([]);
    expect(groups[0]!.others!.map((o) => o.id)).toEqual(['s1', 'r1']);
  });
});

describe('rendu statique avec suppression définitive', () => {
  const p1 = project({ id: 'p1', name: 'Alpha' });
  const p2 = project({ id: 'p2', name: 'Beta', status: 'closed' });
  const groups = [
    { project: p1, items: [item('A-3', '2026-12-05T10:00:00.000Z')], others: [entry('report', 'r1', '2026-12-04T10:00:00.000Z')] },
    { project: p2, items: [{ ...item('A-1', '2026-12-04T10:00:00.000Z'), projectId: 'p2' }] },
  ];
  const html = renderToStaticMarkup(
    createElement(TrashTable, {
      groups,
      scope: 'all',
      typeLabel: () => 'Action',
      busyId: null,
      onRestore: () => undefined,
      onRestoreOther: () => undefined,
      onPurge: () => undefined,
      onEmpty: () => undefined,
    }),
  );

  it('chaque ligne a son bouton nommé, chaque projet son « Vider la corbeille »', () => {
    expect(html).toContain('aria-label="Supprimer définitivement A-3 Titre A-3"');
    expect(html).toContain('aria-label="Supprimer définitivement Objet r1"');
    expect(html).toContain('aria-label="Restaurer Objet r1"');
    expect(html).toContain('Point d’avancement');
    expect(html).toContain('aria-label="Vider la corbeille du projet Alpha"');
  });

  it('projet clôturé : suppression définitive et vidage désactivés', () => {
    expect(html).toMatch(/aria-label="Supprimer définitivement A-1 Titre A-1"[^>]*disabled/);
    expect(html).toMatch(/disabled=""[^>]*aria-label="Vider la corbeille du projet Beta"|aria-label="Vider la corbeille du projet Beta"[^>]*disabled/);
  });
});

describe('phrases', () => {
  it('la confirmation dit ce qui part, que le geste ne se défait pas, et le sort des sauvegardes', () => {
    const m = purgeConfirmMessage('A-1 Relancer');
    expect(m).toContain('« A-1 Relancer » sera effacé définitivement');
    expect(m).toContain('retiré du journal');
    expect(m).toContain('ne se défait pas');
    expect(m).toContain('sauvegardes déjà faites');
    expect(emptyConfirmMessage(1, 'Alpha')).toMatch(/^1 objet de la corbeille du projet « Alpha » sera effacé définitivement/);
    expect(emptyConfirmMessage(1, 'Alpha')).toContain('avec tout ce qui lui appartient. Son contenu sera retiré du journal.');
    expect(emptyConfirmMessage(1, 'Alpha').split('Ce geste')[0]).not.toMatch(/\bleur\b/i);
    expect(emptyConfirmMessage(3, 'Alpha')).toMatch(/^3 objets .* seront effacés définitivement/);
    expect(emptyConfirmMessage(3, 'Alpha')).toContain('avec tout ce qui leur appartient. Leur contenu sera retiré du journal.');
    for (const message of [m, emptyConfirmMessage(1, 'Alpha', { leaves: false, stays: [] })]) expect(message).not.toContain('de côté');
    expect(m).not.toContain('chez toutes');
    for (const message of [purgeConfirmMessage('A-1 Relancer', undefined, true), emptyConfirmMessage(2, 'Alpha', undefined, true)]) expect(message).toContain('L’effacement vaut aussi chez toutes les personnes qui ont accès au projet.');
    for (const message of [purgeConfirmMessage('A-1 Relancer', { leaves: true, stays: [] }), emptyConfirmMessage(1, 'Alpha', { leaves: true, stays: [] })]) expect(message).toMatch(/mises de côté dans son dossier partiront aussi.*Vous ne pourrez plus les reprendre\./);
    expect(purgeConfirmMessage('A-1 Relancer', { leaves: false, stays: ['/ancien'] })).toMatch(/restera dans « \/ancien », que cet Espace de travail ne tient plus/);
  });

  it('un événement effacé se lit « Contenu effacé définitivement »', () => {
    const ev = { data: { purged: 'x' } } as never;
    expect(isPurgedEventData({ purged: 'x' })).toBe(true);
    expect(isPurgedEventData({ purged: 'x', title: 'y' })).toBe(false);
    expect(moduleSummary(ev)).toBe(PURGED_EVENT_LABEL);
  });
});

describe('nettoyage des instantanés', () => {
  it('retire toute entrée de liste qui est un objet effacé, en profondeur ; rien à retirer : null', () => {
    const ids = new Set(['a']);
    const v = { items: [{ id: 'a', title: 'Secret' }, { id: 'b' }], frozen: { pieces: [{ documentId: 'a' }, { documentId: 'c' }] } };
    expect(scrubPurged(v, ids)).toEqual({ value: { items: [{ id: 'b' }], frozen: { pieces: [{ documentId: 'c' }] } }, removed: 2 });
    expect(scrubPurgedJson(JSON.stringify({ items: [{ id: 'b' }] }), ids)).toBeNull();
    // Un objet effacé rangé sous une clé (prochaine action, prochaine réunion d'un point) : `null`.
    expect(scrubPurged({ frozen: { nextAction: { id: 'a', title: 'Secret' }, nextMeeting: { id: 'c' } } }, ids)).toEqual({ value: { frozen: { nextAction: null, nextMeeting: { id: 'c' } } }, removed: 1 });
    // Une entrée vivante qui cite seulement l'objet effacé reste (aucun contenu de l'objet effacé n'y figure).
    const live = { items: [{ id: 'b', parentId: 'a', title: 'Vivant' }], pieces: [{ title: 'x', note: 'a' }] };
    expect(scrubPurged(live, ids)).toEqual({ value: live, removed: 0 });
    expect(scrubPurgedJson('pas du JSON', ids)).toBeNull();
  });

  it('un objet seul qui est l’objet effacé devient `null` ; un objet qui ne fait que le citer reste', () => {
    const ids = new Set(['a', 'r']);
    const frozen = { nextAction: { id: 'a', title: 'Secret' }, nextMeeting: { id: 'r', title: 'Secret aussi' }, progress: { id: 'b', done: 1 }, note: { itemId: 'a', text: 'Vivante' }, risks: null };
    expect(scrubPurged({ frozen }, ids)).toEqual({ value: { frozen: { ...frozen, nextAction: null, nextMeeting: null } }, removed: 2 });
    // L'objet lui-même n'est la valeur d'aucune propriété : rien ne le retire d'ici.
    expect(scrubPurged({ id: 'a' }, ids)).toEqual({ value: { id: 'a' }, removed: 0 });
  });
});

describe('ce qui reste à retirer ou à reprendre (D-840, D-841)', () => {
  it('fichiers effacés encore sur le disque : dits, avec ce qui va se passer ; rien à dire sinon', () => {
    expect(filesLeftText(0)).toBeNull();
    expect(filesLeftText(1)).toMatch(/^1 fichier .* sera retiré à la prochaine ouverture/);
    expect(filesLeftText(3)).toMatch(/^3 fichiers .* seront retirés à la prochaine ouverture/);
  });
  it('marque « ouvert » illisible : panneau de reprise, sans poste, compte ni date', () => {
    const details = { host: 'verrou-illisible', since: '01234567-89ab-cdef-0123-456789abcdef.json', user: null, account: false, otherHost: false, canTakeOver: true, damaged: true };
    const lock = foreignLockOf({ code: 'WORKSPACE_LOCKED', message: '', details }, 'C:\\Espaces\\Bureau')!;
    expect(lock).toMatchObject({ damaged: true, changed: false });
    const html = renderToStaticMarkup(createElement(LockTakeOverPanel, { lock, busy: false, onTakeOver: () => undefined }));
    expect(html).toContain('coupure de courant');
    expect(html).toContain('Je confirme que personne n’utilise cet');
    expect(html).not.toMatch(/01234567|verrou-illisible|Invalid Date/);
    expect(foreignLockOf({ code: 'WORKSPACE_LOCKED', message: '' }, 'C:\\Espaces\\Bureau')).toBeNull();
  });
});
