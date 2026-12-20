/**
 * GANTT-LIENS (D-258) — écran du Gantt : quatre types à la souris (table unique), type et décalage au clavier, liste lisible, écritures et un seul
 * « Annuler » pour un geste qui repousse des successeurs. Faux `call` qui garde chaque appel (modèle de `bao3-ecriture-gantt`) ; dates du lundi
 * 13 octobre 2031 (lundi à vendredi), valeurs écrites à la main. Rouges d'abord.
 */
import { describe, expect, it } from 'vitest';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { rowDaysOf } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { parseLag, shiftText, successorWrites, SVAR_TO_TYPE, TYPE_TO_SVAR, typeOfSvar, withLink } from '../../src/renderer/features/projects/gantt/gantt-shift';
import { createLink, deleteLink, undoChange, updateLink, writeShift, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'fini', category: 'done' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, debut: string, echeance: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 3, deletedAt: null, ...extra }) as unknown as Item;
const link = (id: string, fromId: string, toId: string, extra: Partial<Link> = {}): Link => ({ id, projectId: 'p', fromId, toId, kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;

/** Faux `call` : éléments en mémoire (champs, rev), liens en mémoire ; `refuse` : identifiants dont l'écriture échoue. */
function fake(items: Record<string, { fields: Record<string, unknown>; rev: number }>, links: Link[] = [], refuse: string[] = []) {
  const calls: [string, unknown][] = [];
  const call = (async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    if (method === 'items.get') return { id: params.id, rev: items[params.id as string]!.rev, fields: { ...items[params.id as string]!.fields }, deletedAt: null };
    if (method === 'items.update') {
      if (refuse.includes(params.id as string)) throw new Error('Élément modifié entre-temps.');
      const it = items[params.id as string]!;
      it.fields = { ...it.fields, ...(params.fields as Record<string, unknown>) };
      it.rev += 1;
      return { id: params.id, rev: it.rev, fields: it.fields };
    }
    if (method === 'links.create') return { id: 'nouveau', ...params };
    if (method === 'links.list') return links;
    if (method === 'links.update') {
      const l = links.find((x) => x.id === params.id)!;
      if (params.dependencyType !== undefined) {
        if (params.dependencyType === 'fs') delete l.dependencyType;
        else l.dependencyType = params.dependencyType as never;
      }
      if (params.lagDays !== undefined) {
        if (params.lagDays === 0) delete l.lagDays;
        else l.lagDays = params.lagDays as number;
      }
      return { ...l };
    }
    return null;
  }) as unknown as GanttCall;
  return { call, calls, items };
}

describe('souris : les quatre types de SVAR, une seule table', () => {
  it('e2s → fs, s2s → ss, e2e → ff, s2e → sf, et retour ; un type inconnu est refusé', () => {
    expect(SVAR_TO_TYPE).toEqual({ e2s: 'fs', s2s: 'ss', e2e: 'ff', s2e: 'sf' });
    for (const [svar, type] of Object.entries(SVAR_TO_TYPE)) expect(TYPE_TO_SVAR[type]).toBe(svar);
    expect(typeOfSvar('s2e')).toBe('sf');
    expect(typeOfSvar('xyz')).toBeNull();
    expect(typeOfSvar('toString')).toBeNull();
    expect(typeOfSvar(undefined)).toBeNull();
    // La vue n'en refuse plus aucun : la table remplace l'ancien refus de tout type autre que « e2s ».
    expect(viewSource).toContain('const type = typeOfSvar(ev.link.type);');
    expect(viewSource).not.toContain("ev.link.type !== 'e2s'");
    expect(viewSource).toContain("type: TYPE_TO_SVAR[l.type ?? 'fs']");
  });
});

describe('liste lisible : chaque prédécesseur avec son type et son décalage en toutes lettres', () => {
  it('« fin → début, 0 jour » s’écrit comme avant ; sinon « R-12 (début → début, + 2 j) »', () => {
    expect(M.predText('R-12', 'fs', 0)).toBe('R-12');
    expect(M.predText('R-12', 'ss', 2)).toBe('R-12 (début → début, + 2 j)');
    expect(M.predText('R-12', 'ff', -1)).toBe('R-12 (fin → fin, − 1 j)');
    expect(M.predText('R-12', 'sf', 0)).toBe('R-12 (début → fin, 0 j)');
    expect(M.predText('R-12', 'fs', 3)).toBe('R-12 (fin → début, + 3 j)');
    expect(viewSource).toContain("M.predText(refOf(l.pred), l.type ?? 'fs', l.lag ?? 0)");
  });

  it('le modèle porte le type et le décalage seulement hors défaut', () => {
    const a = item('a', '2031-10-13', '2031-10-17');
    const b = item('b', '2031-10-20', '2031-10-22');
    const c = item('c', '2031-10-23', '2031-10-24');
    const m = buildGanttModel({ def, viewItems: [a, b, c], kept: [a, b, c], projectItems: [a, b, c], links: [link('l1', 'b', 'a', { dependencyType: 'ss', lagDays: 2 }), link('l2', 'c', 'b')], phases: null });
    expect(m.links).toEqual([
      { id: 'l1', pred: 'a', succ: 'b', type: 'ss', lag: 2 },
      { id: 'l2', pred: 'b', succ: 'c' },
    ]);
    expect(m.cpmLinks).toEqual([{ pred: 'a', succ: 'b', type: 'ss', lag: 2 }, { pred: 'b', succ: 'c' }]);
  });
});

describe('clavier : type et décalage saisis', () => {
  it('décalage : entier de −365 à 365, « − » typographique et « + » acceptés, vide = 0', () => {
    expect(parseLag('2')).toBe(2);
    expect(parseLag('+3')).toBe(3);
    expect(parseLag('−2')).toBe(-2);
    expect(parseLag(' -365 ')).toBe(-365);
    expect(parseLag('')).toBe(0);
    for (const bad of ['1,5', '366', '-366', 'deux', '2j']) expect(parseLag(bad), bad).toBeNull();
    // C1 (PIL-09) : plus de formulaire d'ajout sous le Gantt ; le lien « Lier deux tâches » ouvre celui de la rubrique « Dépendances ».
    expect(viewSource).not.toContain('data-testid="gantt-link-type"');
    expect(viewSource).toContain("ctx.showTab('dependencies', { anchor: M.LINK_FORM_ANCHOR })");
    expect(viewSource).toContain('data-testid="gantt-change-type"');
    expect(viewSource).toContain('data-testid="gantt-change-lag"');
    expect(viewSource).toContain('{M.CHANGE_LINK_TEXT}');
    // Droit lu sans trace (`decide`), jamais par un appel « pour voir ».
    expect(viewSource).toContain('{can.linkUpdate && (');
  });
});

describe('écritures des liens (B2 : un lien simple garde les paramètres d’avant)', () => {
  it('lien simple : envoyé sans dependencyType ni lagDays ; lien typé : avec ses deux champs', async () => {
    const f = fake({});
    await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'b', existing: [] });
    await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'c', existing: [], timing: { type: 'fs', lag: 0 } });
    await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'd', existing: [], timing: { type: 'ss', lag: 2 } });
    await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'e', existing: [], timing: { type: 'fs', lag: -1 } });
    expect(f.calls).toEqual([
      ['links.create', { projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on' }],
      ['links.create', { projectId: 'p', fromId: 'c', toId: 'a', kind: 'depends_on' }],
      ['links.create', { projectId: 'p', fromId: 'd', toId: 'a', kind: 'depends_on', dependencyType: 'ss', lagDays: 2 }],
      ['links.create', { projectId: 'p', fromId: 'e', toId: 'a', kind: 'depends_on', lagDays: -1 }],
    ]);
  });

  it('un lien typé retiré se recrée avec son type à l’annulation', async () => {
    const f = fake({});
    const d = await deleteLink(f.call, { projectId: 'p', linkId: 'l1', pred: 'a', succ: 'b', timing: { type: 'ff', lag: 3 } });
    expect(d).toEqual({ ok: true, value: { kind: 'link-deleted', projectId: 'p', pred: 'a', succ: 'b', dependencyType: 'ff', lagDays: 3 } });
    if (!d.ok) return;
    await undoChange(f.call, d.value);
    expect(f.calls[1]).toEqual(['links.create', { projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on', dependencyType: 'ff', lagDays: 3 }]);
  });

  it('changer : seuls les champs changés sont envoyés ; l’annulation relit le lien et remet l’avant s’il porte encore l’après', async () => {
    const links = [link('l1', 'b', 'a')];
    const f = fake({}, links);
    const u = await updateLink(f.call, { projectId: 'p', linkId: 'l1', before: { type: 'fs', lag: 0 }, after: { type: 'ss', lag: 0 } });
    expect(f.calls[0]).toEqual(['links.update', { id: 'l1', dependencyType: 'ss' }]);
    expect(u.ok && u.value.kind).toBe('link-updated');
    if (!u.ok) return;
    expect(await undoChange(f.call, u.value)).toEqual({ ok: true, value: null });
    expect(f.calls.slice(1)).toEqual([
      ['links.list', { projectId: 'p', kind: 'depends_on' }],
      ['links.update', { id: 'l1', dependencyType: 'fs' }],
    ]);
    // Changé depuis par une autre personne : rien n'est remis, et la raison est dite.
    const again = await updateLink(f.call, { projectId: 'p', linkId: 'l1', before: { type: 'fs', lag: 0 }, after: { type: 'fs', lag: 2 } });
    if (!again.ok) throw new Error(again.why);
    links[0]!.lagDays = 5;
    expect(await undoChange(f.call, again.value)).toEqual({ ok: false, why: M.LINK_CHANGED_SINCE });
    expect(f.calls.at(-1)![0]).toBe('links.list');
    expect(await updateLink(f.call, { projectId: 'p', linkId: 'l1', before: { type: 'fs', lag: 0 }, after: { type: 'fs', lag: 0 } })).toEqual({ ok: false, why: 'rien à changer' });
  });
});

describe('geste composé : un seul « Annuler »', () => {
  const items = () => ({
    a: { fields: { debut: '2031-10-14', echeance: '2031-10-20' }, rev: 2 },
    b: { fields: { debut: '2031-10-20', echeance: '2031-10-22' }, rev: 5 },
    c: { fields: { debut: '2031-10-23', echeance: '2031-10-24' }, rev: 7 },
  });
  const writes = [
    { item: { id: 'a', rev: 1 }, fields: { debut: '2031-10-14', echeance: '2031-10-20' }, before: { debut: '2031-10-13', echeance: '2031-10-17' } },
    { item: { id: 'b', rev: 5 }, fields: { debut: '2031-10-21', echeance: '2031-10-23' }, before: { debut: '2031-10-20', echeance: '2031-10-22' } },
    { item: { id: 'c', rev: 7 }, fields: { debut: '2031-10-24', echeance: '2031-10-27' }, before: { debut: '2031-10-23', echeance: '2031-10-24' } },
  ];

  it('écrit dans l’ordre, la tâche du geste d’abord ; « Annuler » remet tout à rebours, chaque élément relu', async () => {
    const f = fake(items());
    const r = await writeShift(f.call, writes);
    expect(r.failed).toBeNull();
    expect(f.calls.map((c) => (c[1] as { id: string }).id)).toEqual(['a', 'b', 'c']);
    const u = await undoChange(f.call, { kind: 'shift', steps: r.steps });
    expect(u).toEqual({ ok: true, value: { restored: 3, kept: [] } });
    expect(f.calls.slice(3).map((c) => `${c[0]} ${(c[1] as { id: string }).id}`)).toEqual(['items.get c', 'items.update c', 'items.get b', 'items.update b', 'items.get a', 'items.update a']);
    expect(f.items.b!.fields).toEqual({ debut: '2031-10-20', echeance: '2031-10-22' });
    expect(M.undoReport(3, [])).toBe(M.announceUndone);
  });

  it('un élément changé à la main depuis n’est pas touché, et la phrase le dit', async () => {
    const f = fake(items());
    const r = await writeShift(f.call, writes);
    f.items.b!.fields = { ...f.items.b!.fields, echeance: '2031-10-31' };
    const u = await undoChange(f.call, { kind: 'shift', steps: r.steps });
    expect(u).toEqual({ ok: true, value: { restored: 2, kept: [{ itemId: 'b', why: M.CHANGED_BY_HAND }] } });
    expect(f.items.b!.fields).toEqual({ debut: '2031-10-21', echeance: '2031-10-31' });
    expect(M.undoReport(2, [{ ref: 'R-b', why: M.CHANGED_BY_HAND }])).toBe('2 remis, 1 gardé : R-b changé à la main depuis.');
  });

  it('échec en cours d’écriture : arrêt, ce qui est écrit est gardé pour « Annuler », le reste est dit', async () => {
    const f = fake(items(), [], ['b']);
    const r = await writeShift(f.call, writes);
    expect(r.steps.map((s) => s.itemId)).toEqual(['a']);
    expect(r.failed).toEqual({ itemId: 'b', why: 'Élément modifié entre-temps.' });
    expect(f.calls.map((c) => (c[1] as { id: string }).id)).toEqual(['a', 'b']);
    expect(M.shiftStopped('R-b', 'Élément modifié entre-temps.', ['R-b', 'R-c'])).toBe(
      'Arrêt : R-b n’a pas été repoussé (Élément modifié entre-temps.). Non écrits : R-b, R-c. « Annuler » remet ce qui a été écrit.',
    );
  });

  it('un lien ajouté et ses successeurs repoussés s’annulent ensemble : dates remises, puis lien retiré', async () => {
    const f = fake(items());
    const r = await writeShift(f.call, writes.slice(1));
    const u = await undoChange(f.call, { kind: 'shift', steps: r.steps, link: { kind: 'link-created', linkId: 'nouveau' } });
    expect(u.ok).toBe(true);
    expect(f.calls.at(-1)).toEqual(['links.delete', { id: 'nouveau' }]);
  });
});

describe('plan d’écriture des successeurs (vue)', () => {
  const a = item('a', '2031-10-13', '2031-10-17');
  const b = item('b', '2031-10-20', '2031-10-22', { fields: { debut: '2031-10-20', echeance: '2031-10-22', qui: 'Zoé' } as never });
  const c = item('c', '2031-10-23', '2031-10-24');
  const t = item('t', '2031-10-20', '2031-10-21', { state: 'fini' });
  const all = [a, b, c, t];
  const model = buildGanttModel({ def, viewItems: all, kept: all, projectItems: all, links: [link('l1', 'b', 'a'), link('l2', 'c', 'b'), link('l3', 't', 'a')], phases: null });
  const team = { calendar: week, origin: 'team' as const };
  // Jours de Zoé non lus : repli sur l'équipe, avec la mention de la ligne.
  const rowDays = new Map(model.cpmTasks.map((x) => [x.id, rowDaysOf(x.assignee, () => ({ ok: false, why: 'droit' }) as never, team)]));
  const ctx = { def, model, rowDays, team: week, projectItemIds: new Set(all.map((i) => i.id)), currentItem: (id: string) => all.find((i) => i.id === id), refOf: (id: string) => `R-${id}` };

  it('A avance d’un jour : B et C repoussés d’un jour sur les clés réelles des rôles ; T terminé non déplacé, dit ; phrase complète', () => {
    const w = successorWrites(ctx, { id: 'a', start: '2031-10-14', end: '2031-10-20' });
    expect(w.ok).toBe(true);
    if (!w.ok) return;
    expect(w.writes.map((x) => [x.item.id, x.fields, x.before, x.days])).toEqual([
      ['b', { debut: '2031-10-21', echeance: '2031-10-23' }, { debut: '2031-10-20', echeance: '2031-10-22' }, 1],
      ['c', { debut: '2031-10-24', echeance: '2031-10-27' }, { debut: '2031-10-23', echeance: '2031-10-24' }, 1],
    ]);
    expect(w.kept).toEqual([{ ref: 'R-t', why: 'done' }]);
    expect(w.note).toBe('Jours comptés : jours de l’équipe : jours de Zoé non lus.');
    expect(shiftText(M.announceMoved('R-a', '2031-10-14', '2031-10-20'), w, w.writes.map((x) => ({ ref: x.ref, days: x.days })))).toBe(
      'R-a déplacé : du 14/10/2031 au 20/10/2031. 2 éléments repoussés : R-b (+ 1 j), R-c (+ 1 j). 1 élément non déplacé : R-t est terminé. Jours comptés : jours de l’équipe : jours de Zoé non lus.',
    );
  });

  it('un lien changé : seul ce lien est suivi depuis le prédécesseur', () => {
    // A → B devient « fin → début, + 2 » : B doit commencer le mercredi 22 → repoussé de 2 jours (20 → 22, 22 → 24) ; C suit (23 → 27… : écart ]24, 22] = −2).
    const w = successorWrites(ctx, { id: 'a', start: '2031-10-13', end: '2031-10-17' }, withLink(model.cpmLinks, 'a', 'b', { type: 'fs', lag: 2 }), { pred: 'a', succ: 'b' });
    if (!w.ok) throw new Error(w.why);
    expect(w.writes.map((x) => [x.item.id, x.fields])).toEqual([
      ['b', { debut: '2031-10-22', echeance: '2031-10-24' }],
      ['c', { debut: '2031-10-27', echeance: '2031-10-28' }],
    ]);
    // Le lien A → T (terminé) n'est pas rouvert.
    expect(w.kept).toEqual([]);
  });

  it('jours de l’équipe non lus : rien à repousser, la phrase le dit', () => {
    const w = successorWrites({ ...ctx, team: null }, { id: 'a', start: '2031-10-14', end: '2031-10-20' });
    expect(w).toEqual({ ok: true, writes: [], kept: [], note: M.SHIFT_NO_CALENDAR });
  });

  it('la vue écrit tout en un geste : annonce dans la zone aria-live et « Annuler » unique', () => {
    expect(viewSource).toContain('const w = successorWrites(shiftCtx(), { id: row.id, start: plan.start, end: plan.end });');
    expect(viewSource).toContain('const r = await writeShift(gcall, writes, keep, withBatch as unknown as Atomic<GanttCall>);');
    expect(viewSource).toContain("return { undo: { kind: 'shift', steps: r.steps }");
    expect(viewSource).toContain('aria-live="polite"');
  });
});

describe('phrases', () => {
  it('pluriels justes', () => {
    expect(M.shiftedSentence([{ ref: 'R-13', days: 2 }])).toBe('1 élément repoussé : R-13 (+ 2 j).');
    expect(M.shiftedSentence([])).toBe('');
    expect(M.keptSentence([{ ref: 'R-14', why: 'done' }])).toBe('1 élément non déplacé : R-14 est terminé.');
    expect(M.keptSentence([{ ref: 'R-14', why: 'cancelled' }, { ref: 'R-20', why: 'outside_view' }])).toBe('2 éléments non déplacés : R-14 est annulé, R-20 est hors de cette vue.');
    expect(M.announceLinkedTimed('R-2', 'R-1', 'fs', 0)).toBe(M.announceLinked('R-2', 'R-1'));
    expect(M.announceLinkedTimed('R-2', 'R-1', 'ss', 2)).toBe('Lien ajouté : R-2 dépend de R-1 (début → début, + 2 jours).');
    const texts = (Object.values(M) as unknown[]).filter((v): v is string => typeof v === 'string');
    for (const x of texts) expect(x, x).not.toMatch(/\b(Task|Milestone|Start|End|Link|Delete|Undo|Today|Save|Cancel|Lag|Type of)\b/);
  });
});

describe('relance 1 (point 5)', () => {
  const items2 = () => ({
    a: { fields: { debut: '2031-10-14', echeance: '2031-10-20' }, rev: 2 },
    b: { fields: { debut: '2031-10-20', echeance: '2031-10-22' }, rev: 5 },
  });
  const writes2 = [
    { item: { id: 'a', rev: 2 }, fields: { debut: '2031-10-15', echeance: '2031-10-21' }, before: { debut: '2031-10-14', echeance: '2031-10-20' } },
    { item: { id: 'b', rev: 5 }, fields: { debut: '2031-10-21', echeance: '2031-10-23' }, before: { debut: '2031-10-20', echeance: '2031-10-22' } },
  ];

  it('undoShift : l’annulation du lien échoue → le compte « N remis, M gardés » est gardé, et la raison du lien est dite', async () => {
    const f = fake(items2(), []);
    const r = await writeShift(f.call, writes2);
    f.items.b!.fields = { ...f.items.b!.fields, echeance: '2031-10-31' };
    // Le lien changé n'existe plus (`links.list` vide) : il ne peut pas être remis.
    const u = await undoChange(f.call, { kind: 'shift', steps: r.steps, link: { kind: 'link-updated', projectId: 'p', linkId: 'l9', before: { type: 'fs', lag: 0 }, after: { type: 'ss', lag: 2 } } });
    expect(u).toEqual({ ok: true, value: { restored: 1, kept: [{ itemId: 'b', why: M.CHANGED_BY_HAND }], linkWhy: M.LINK_GONE } });
    expect(M.undoReport(1, [{ ref: 'R-b', why: M.CHANGED_BY_HAND }], M.LINK_GONE)).toBe('1 remis, 1 gardé : R-b changé à la main depuis. Le lien n’a pas été remis : le lien n’existe plus.');
    expect(M.undoReport(2, [], M.LINK_GONE)).toBe('2 remis. Le lien n’a pas été remis : le lien n’existe plus.');
    expect(viewSource).toContain('M.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })), report.linkWhy, report.linkNote)');
  });

  it('successorWrites : l’écart se calcule sur les dates fraîches de l’élément, pas sur celles du modèle', () => {
    const a = item('a', '2031-10-13', '2031-10-17');
    const b = item('b', '2031-10-20', '2031-10-22');
    const all = [a, b];
    const model = buildGanttModel({ def, viewItems: all, kept: all, projectItems: all, links: [link('l1', 'b', 'a')], phases: null });
    // B a déjà été repoussé au 22-24 (élément le plus récent), le modèle le voit encore au 20-22.
    const freshB = item('b', '2031-10-22', '2031-10-24', { rev: 4 } as never);
    const team = { calendar: week, origin: 'team' as const };
    const rowDays = new Map(model.cpmTasks.map((x) => [x.id, rowDaysOf(null, () => ({ ok: false, why: 'droit' }) as never, team)]));
    const ctx = { def, model, rowDays, team: week, projectItemIds: new Set(['a', 'b']), currentItem: (id: string) => (id === 'b' ? freshB : a), refOf: (id: string) => `R-${id}` };
    // A finit le lundi 20 : B doit commencer le 21 au plus tôt ; frais, B commence le 22 → rien à repousser.
    const w = successorWrites(ctx, { id: 'a', start: '2031-10-14', end: '2031-10-20' });
    if (!w.ok) throw new Error(w.why);
    expect(w.writes).toEqual([]);
    // Lien changé dans le Gantt : le prédécesseur part lui aussi de ses dates fraîches.
    expect(viewSource).toContain('const p = freshSpan(pred);');
  });
});

describe('relance 2 : annuler l’ajout d’un lien remplacé par le même lien d’un autre poste', () => {
  const pair = { projectId: 'p', pred: 'a', succ: 'b' };

  it('le lien de la paire (autre identifiant) est retiré, et l’annulation le dit', async () => {
    const f = fake({}, [link('autre', 'b', 'a', { dependencyType: 'ss' })]);
    const u = await undoChange(f.call, { kind: 'link-created', linkId: 'mien', pair });
    expect(u).toEqual({ ok: true, value: { restored: 0, kept: [], linkNote: M.LINK_REPLACED_UNDONE } });
    expect(f.calls).toEqual([
      ['links.list', { projectId: 'p', kind: 'depends_on' }],
      ['links.delete', { id: 'autre' }],
    ]);
    expect(M.undoReport(0, [], undefined, M.LINK_REPLACED_UNDONE)).toBe(`Changement annulé. ${M.LINK_REPLACED_UNDONE}`);
  });

  it('plus aucun lien de la paire : rien n’est retiré, « le lien n’existe plus »', async () => {
    const f = fake({}, [link('ailleurs', 'c', 'a')]);
    expect(await undoChange(f.call, { kind: 'link-created', linkId: 'mien', pair })).toEqual({ ok: false, why: M.LINK_GONE });
    expect(f.calls.map((c) => c[0])).toEqual(['links.list']);
  });

  it('dans un geste composé : dates remises, lien remplacé retiré, et la note s’ajoute au compte rendu', async () => {
    const f = fake({ a: { fields: { debut: '2031-10-13', echeance: '2031-10-17' }, rev: 3 } }, [link('autre', 'b', 'a')]);
    const r = await writeShift(f.call, [{ item: item('a', '2031-10-13', '2031-10-17'), fields: { debut: '2031-10-14', echeance: '2031-10-20' }, before: { debut: '2031-10-13', echeance: '2031-10-17' } }] as never);
    const u = await undoChange(f.call, { kind: 'shift', steps: r.steps, link: { kind: 'link-created', linkId: 'mien', pair } });
    expect(u).toEqual({ ok: true, value: { restored: 1, kept: [], linkNote: M.LINK_REPLACED_UNDONE } });
    expect(f.calls.at(-1)).toEqual(['links.delete', { id: 'autre' }]);
  });

  it('createLink garde la paire pour l’annulation ; GanttView la transmet', async () => {
    const f = fake({});
    const c = await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'b', existing: [] });
    expect(c.ok && c.value.pair).toEqual(pair);
    expect(viewSource.match(/kind: 'link-created', linkId: c\.value\.linkId, pair: c\.value\.pair/g)).toHaveLength(3);
    expect(viewSource).toContain('report.linkWhy, report.linkNote');
  });
});
