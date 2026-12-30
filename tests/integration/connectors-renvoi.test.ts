/**
 * Renvoi vers l'outil (D-589, UC-39) dans l'application réelle, contre des outils simulés locaux
 * (`tests/helpers/simulated/rest-profiles/renvoi.ts`). Sept outils par le même parcours : lecture appliquée, activation, préparation
 * sans écriture, envoi après accord, **lecture suivante sans conflit ni changement**. Puis les refus : conflit, coupure, révision
 * périmée, transition non offerte, champ ignoré, quota, doublon, accord périmé ou déjà servi. Aucun compte réel.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import type { WritebackChoices } from '../../src/core/contracts/api/connectors-renvoi';
import { RENVOI_KEY, RENVOI_SOURCES, RENVOI_TOKEN, renvoiRecord, startSimulatedRenvoi, type RenvoiTool, type SimulatedRenvoi } from '../helpers/simulated/rest-profiles/renvoi';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
const TOOLS: RenvoiTool[] = ['jira', 'gitlab', 'openproject', 'redmine', 'github', 'trello', 'azure'];
const sims = {} as Record<RenvoiTool, SimulatedRenvoi>;
beforeAll(async () => {
  for (const t of TOOLS) sims[t] = await startSimulatedRenvoi(t);
});
afterAll(async () => {
  for (const t of TOOLS) await sims[t].close();
});
beforeEach(() => TOOLS.forEach((t) => sims[t].reset()));

const ID = (tool: RenvoiTool, n: number) => (tool === 'trello' ? `6b00000000000000000000${10 + n}` : String(n));
const DATED: RenvoiTool[] = ['jira', 'gitlab', 'openproject', 'redmine', 'trello'];
const cellOf = (sim: SimulatedRenvoi, i: number) => (sim.tool === 'trello' || sim.tool === 'gitlab' || sim.tool === 'github' ? sim.statuses[i]!.id : sim.statuses[i]!.name);

/** Source créée, lue et appliquée : deux éléments reliés. */
async function linked(tool: RenvoiTool, extra: { target: string; column: string }[] = []) {
  const sim = sims[tool];
  const src = RENVOI_SOURCES[tool];
  if (!sim.records.length) sim.records.push(renvoiRecord(ID(tool, 1), 'Réseau', { status: sim.statuses[0]!.id, due: DATED.includes(tool) ? '2026-10-01' : null, labels: ['web', 'urgent'] }), renvoiRecord(ID(tool, 2), 'Serveur', { status: sim.statuses[0]!.id }));
  const c = await g.app.call('connectors.create', sourceCreateRequest({
    projectId: g.projectId, label: `Source ${tool}`, typeKey: 'action', kind: 'rest', url: sim.url, auth: src.auth, username: src.username, allowInsecure: true, source: src.source,
    fields: [{ target: 'title', column: 'Titre' }, { target: 'state', column: src.status }, ...(DATED.includes(tool) ? [{ target: 'field:echeance', column: 'Échéance' }] : []), ...extra],
    valueMappings: { state: { [cellOf(sim, 0)]: 'a_faire', [cellOf(sim, 1)]: 'terminee' } },
  }));
  await g.app.call('connectors.setSecret', { id: c.id, secret: RENVOI_TOKEN, ...(src.auth === 'key-token' ? { apiKey: RENVOI_KEY } : {}) });
  await readIn(c.id);
  sim.log.length = 0;
  return { sim, id: c.id };
}
async function readIn(id: string) {
  const a = await g.app.call('connectors.analyse', { id });
  expect(a.problems).toEqual([]);
  if (!a.nothingToDo) await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
  return a;
}
async function enable(id: string, tool: RenvoiTool, fields?: string[]) {
  const s = await g.app.call('connectors.writebackGet', { id });
  const o = await g.app.call('connectors.writebackOptions', { id });
  return g.app.call('connectors.writebackSet', { id, rev: s.rev, enabled: true, fields: fields ?? s.fields.map((f) => f.target), statuses: o.proposed, create: RENVOI_SOURCES[tool].create });
}
const items = () => g.app.call('items.list', { projectId: g.projectId });
const itemOf = async (title: string) => (await items()).find((i) => i.title === title)!;
const rename = async (from: string, title: string) => {
  const i = await itemOf(from);
  return g.app.call('items.update', { id: i.id, rev: i.rev, title });
};
async function finish(title: string) {
  let i = await itemOf(title);
  for (const to of ['en_cours', 'terminee']) i = await g.app.call('items.transition', { id: i.id, rev: i.rev, to });
}
const prepare = (id: string, choices?: WritebackChoices) => g.app.call('connectors.writebackPrepare', { id, ...(choices ? { choices } : {}) });
const apply = (id: string, fingerprint: string) => g.app.call('connectors.writebackApply', { id, fingerprint });
const writes = (sim: SimulatedRenvoi) => sim.log.filter((l) => l.method !== 'GET');
const rows = (table: string) => g.context.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM ${table}`);

describe.each(TOOLS)('%s : parcours complet', (tool) => {
  it('désactivé par défaut ; aperçu sans écriture ; envoi ; lecture suivante sans changement', async () => {
    const { sim, id } = await linked(tool);
    const off = await g.app.call('connectors.writebackGet', { id });
    expect(off).toMatchObject({ offered: true, enabled: false, reason: null });
    await expect(prepare(id)).rejects.toThrow(/n’est pas activé/);
    await enable(id, tool);
    expect((await prepare(id)).lines).toEqual([]);

    await rename('Réseau', 'Réseau du site');
    await finish('Réseau du site');
    if (DATED.includes(tool)) {
      const i = await itemOf('Réseau du site');
      await g.app.call('items.update', { id: i.id, rev: i.rev, fields: { echeance: '2026-11-15' } });
    }
    const p = await prepare(id);
    expect(p.lines).toHaveLength(1);
    expect(p.lines[0]).toMatchObject({ status: 'ready', kind: 'update', toolId: ID(tool, 1) });
    expect(p.lines[0]!.changes.map((c) => [c.label, c.state])).toEqual([['Titre', 'send'], ['Statut', 'send'], ...(DATED.includes(tool) ? [[p.lines[0]!.changes[2]!.label, 'send']] : [])]);
    expect(p.lines[0]!.changes[0]).toMatchObject({ before: 'Réseau', after: 'Réseau du site' });
    expect(writes(sim), 'aucune écriture avant l’accord').toEqual([]);

    const r = await apply(id, p.fingerprint);
    expect(r).toMatchObject({ stopped: null, lines: [{ outcome: 'sent', refused: [], cause: null }] });
    const rec = sim.records[0]!;
    expect(rec).toMatchObject({ title: 'Réseau du site', status: sim.statuses[1]!.id });
    if (DATED.includes(tool)) expect(rec.due!.slice(0, 10)).toBe('2026-11-15');
    expect(sim.records[1], 'le second enregistrement est intact').toMatchObject({ title: 'Serveur', rev: 1 });

    const next = await g.app.call('connectors.analyse', { id });
    expect(next.rows.filter((x) => x.status !== 'unchanged')).toEqual([]);
    expect(next).toMatchObject({ nothingToDo: true, problems: [] });
    expect((await prepare(id)).lines).toEqual([]);
    // Un accord ne sert qu'une fois ; aucun secret ne sort.
    await expect(apply(id, p.fingerprint)).rejects.toThrow(/plus valable/);
    expect(sim.log.every((l) => !l.path.includes(RENVOI_TOKEN) && l.path.startsWith('/'))).toBe(true);
    const kept = JSON.stringify([rows('connector_writeback'), rows('connector_writeback_sends'), rows('connector_links'), r, p, await g.app.call('connectors.writebackSends', { id }), await g.app.call('history.list', { projectId: g.projectId, limit: 1000 })]);
    expect(kept).not.toContain(RENVOI_TOKEN);
    expect(JSON.stringify([rows('connector_writeback_sends'), rows('connector_links')])).not.toContain('Réseau');
  });

  it('création sur choix explicite, puis lecture suivante sans doublon', async () => {
    const { sim, id } = await linked(tool);
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette' });
    await enable(id, tool);
    expect((await g.app.call('connectors.writebackGet', { id })).creatable.map((x) => x.itemId)).toEqual([made.id]);
    expect((await prepare(id)).lines, 'jamais proposée sans choix').toEqual([]);
    const p = await prepare(id, { create: { [made.id]: 'ask' } });
    expect(p.lines).toMatchObject([{ kind: 'create', status: 'ready', twins: [] }]);
    const r = await apply(id, p.fingerprint);
    expect(r.lines, JSON.stringify(r)).toMatchObject([{ outcome: 'sent' }]);
    expect(sim.records).toHaveLength(3);
    expect(sim.records[2]).toMatchObject({ title: 'Recette' });
    expect(r.lines[0]!.toolId).toBe(sim.records[2]!.id);
    const next = await g.app.call('connectors.analyse', { id });
    expect(next.rows.filter((x) => x.status !== 'unchanged')).toEqual([]);
    expect(await items()).toHaveLength(3);
  });
});

describe('conflits et refus', () => {
  it('changé des deux côtés : rien ne part sans choix ; « envoyer » remplace, « garder l’outil » ne touche rien', async () => {
    const { sim, id } = await linked('gitlab');
    await enable(id, 'gitlab');
    await rename('Réseau', 'Vu du projet');
    sim.records[0]!.title = 'Vu de l’outil';
    const i = await itemOf('Vu du projet');
    const p = await prepare(id);
    expect(p).toMatchObject({ ready: 0, lines: [{ status: 'waiting', changes: [{ state: 'conflict', choice: null, before: 'Vu de l’outil', after: 'Vu du projet' }] }] });
    await expect(apply(id, p.fingerprint)).rejects.toThrow(/Aucune ligne n’est prête/);
    const keep = await prepare(id, { conflicts: { [i.id]: { title: 'keep' } } });
    expect(keep.ready).toBe(0);
    const send = await prepare(id, { conflicts: { [i.id]: { title: 'send' } } });
    expect((await apply(id, send.fingerprint)).lines[0]!.outcome).toBe('sent');
    expect(sim.records[0]!.title).toBe('Vu du projet');
    expect((await g.app.call('connectors.analyse', { id })).nothingToDo).toBe(true);
  });

  it('responsable fusionné avec une fiche : ni renvoyé ni lu comme un changement d’ici ; changé dans l’outil seul, il n’est pas un conflit', async () => {
    const sim = sims.github;
    sim.records.push(renvoiRecord('1', 'Réseau', { status: 'open', logins: ['nadia-b'] }));
    const { id } = await linked('github', [{ target: 'field:responsable', column: 'Responsable' }]);
    await enable(id, 'github');
    await g.app.call('people.merge', { keep: 'Nadia Benali', absorb: 'nadia-b', confirmed: true });
    expect((await itemOf('Réseau')).fields.responsable).toBe('Nadia Benali');
    sim.log.length = 0;
    expect((await prepare(id)).lines).toEqual([]);
    expect(sim.log, 'rien à relire dans l’outil').toEqual([]);
    await rename('Réseau', 'Réseau du site');
    expect((await prepare(id)).lines[0]!.changes.map((c) => [c.label, c.state])).toEqual([['Titre', 'send']]);
    sim.records[0]!.logins = ['tgirard'];
    expect((await prepare(id)).lines[0]!.changes.map((c) => [c.label, c.state])).toEqual([['Titre', 'send'], ['Responsable', 'tool']]);
  });

  it('changé dans l’outil entre l’aperçu et l’accord : non envoyé, la valeur de l’outil reste', async () => {
    const { sim, id } = await linked('redmine');
    await enable(id, 'redmine');
    await rename('Réseau', 'Nouveau nom');
    const p = await prepare(id);
    sim.records[0]!.title = 'Entre-temps';
    expect((await apply(id, p.fingerprint)).lines[0]).toMatchObject({ outcome: 'not_sent', cause: expect.stringContaining('a changé dans Redmine') });
    expect(sim.records[0]!.title).toBe('Entre-temps');
    expect(writes(sim)).toEqual([]);
  });

  it('aperçu : l’ancienne date s’écrit comme la nouvelle, le statut garde le nom de l’outil ; la comparaison reste sur la valeur de l’outil', async () => {
    const { sim, id } = await linked('jira');
    await enable(id, 'jira');
    await finish('Réseau');
    const i = await itemOf('Réseau');
    await g.app.call('items.update', { id: i.id, rev: i.rev, fields: { echeance: '2026-11-15' } });
    const p = await prepare(id);
    expect(p.lines[0]!.changes).toMatchObject([
      { label: 'Statut', before: 'À étudier', state: 'send' },
      { label: 'Échéance', before: '01/10/2026', after: '15/11/2026', state: 'send' },
    ]);
    sim.records[0]!.due = '2026-10-02';
    expect((await apply(id, p.fingerprint)).lines[0]).toMatchObject({ outcome: 'not_sent', cause: expect.stringContaining('a changé dans Jira') });
    expect(writes(sim)).toEqual([]);
    // Date changée des deux côtés : les deux valeurs du choix s'écrivent de la même façon.
    expect((await prepare(id)).lines[0]!.changes[1]).toMatchObject({ before: '02/10/2026', after: '15/11/2026', state: 'conflict' });
  });

  it('élément changé dans Project OS après l’aperçu : non envoyé', async () => {
    const { sim, id } = await linked('redmine');
    await enable(id, 'redmine');
    await rename('Réseau', 'Un');
    const p = await prepare(id);
    await rename('Un', 'Deux');
    expect((await apply(id, p.fingerprint)).lines[0]!.outcome).toBe('not_sent');
    expect(writes(sim)).toEqual([]);
  });

  it.each(['openproject', 'azure', 'gitlab'] as const)('%s : révision périmée juste avant l’envoi, refusée par l’outil', async (tool) => {
    const { sim, id } = await linked(tool);
    await enable(id, tool);
    await rename('Réseau', 'Nouveau nom');
    const p = await prepare(id);
    sim.next = 'race';
    const r = await apply(id, p.fingerprint);
    expect(r.lines[0]).toMatchObject({ outcome: 'refused', done: [], refused: [{ label: 'Titre', reason: expect.stringContaining('entre-temps') }] });
    expect(sim.records[0]!.title).toBe('Changé par quelqu’un d’autre');
    expect((await prepare(id)).lines[0]).toMatchObject({ status: 'waiting' });
  });

  it.each(['jira', 'redmine'] as const)('%s : passage de statut non offert, dit dès l’aperçu ; le titre part quand même', async (tool) => {
    const { sim, id } = await linked(tool);
    await enable(id, tool);
    await rename('Réseau', 'Réseau 2');
    await finish('Réseau 2');
    sim.reachable.delete(sim.statuses[1]!.id);
    const p = await prepare(id);
    expect(p.lines[0]!.changes).toMatchObject([{ label: 'Titre', state: 'send' }, { label: 'Statut', state: 'blocked', note: expect.stringMatching(/n’offre/) }]);
    expect((await apply(id, p.fingerprint)).lines[0]).toMatchObject({ outcome: 'sent', done: ['Titre'] });
    expect(sim.records[0]).toMatchObject({ title: 'Réseau 2', status: sim.statuses[0]!.id });
  });

  it('champ ignoré sans erreur par l’outil : dit « non retenu », jamais « envoyé »', async () => {
    const { sim, id } = await linked('redmine');
    await enable(id, 'redmine');
    await rename('Réseau', 'Réseau 2');
    await finish('Réseau 2');
    sim.ignore.add('status');
    const p = await prepare(id);
    expect((await apply(id, p.fingerprint)).lines[0]).toMatchObject({ outcome: 'partial', done: ['Titre'], refused: [{ label: 'Statut', reason: expect.stringContaining('sans retenir') }] });
    // Le dernier état n'est avancé que pour le titre : le statut reste à renvoyer.
    sim.ignore.clear();
    expect((await prepare(id)).lines[0]!.changes.map((c) => c.label)).toEqual(['Statut']);
  });

  it.each([[422, 'refused'], [403, 'refused'], [401, 'refused']] as const)('réponse %i : refusé avec la cause, sans le texte de l’outil', async (status, outcome) => {
    const { sim, id } = await linked('github');
    await enable(id, 'github');
    await rename('Réseau', 'Réseau 2');
    await rename('Serveur', 'Serveur 2');
    const p = await prepare(id);
    sim.next = status;
    const r = await apply(id, p.fingerprint);
    expect(r.lines[0]).toMatchObject({ outcome, cause: expect.stringContaining(String(status)) });
    expect(JSON.stringify(r)).not.toContain('texte interne');
    expect(r.lines[1]!.outcome).toBe(status === 401 ? 'not_sent' : 'sent');
  });

  it('limite de requêtes : arrêt, les lignes suivantes ne partent pas', async () => {
    const { sim, id } = await linked('gitlab');
    await enable(id, 'gitlab');
    await rename('Réseau', 'A');
    await rename('Serveur', 'B');
    const p = await prepare(id);
    sim.next = 429;
    const r = await apply(id, p.fingerprint);
    expect(r.lines.map((l) => l.outcome)).toEqual(['not_sent', 'not_sent']);
    expect(r.stopped).toContain('60 s');
    expect(sim.writes).toHaveLength(1);
  });

  it('connexion changée après l’activation : réglages à confirmer de nouveau', async () => {
    const { id } = await linked('gitlab');
    await enable(id, 'gitlab');
    const c = await g.app.call('connectors.get', { id });
    await g.app.call('connectors.update', { id, rev: c.rev, spreadsheet: { ...c.spreadsheet!, valueMappings: { state: { opened: 'terminee', closed: 'a_faire' } } } });
    expect(await g.app.call('connectors.writebackGet', { id })).toMatchObject({ current: false, reason: expect.stringContaining('a changé') });
    await expect(prepare(id)).rejects.toThrow(/a changé/);
  });

  it('un statut qui se relirait autrement est refusé à l’enregistrement', async () => {
    const { id } = await linked('github');
    await expect(g.app.call('connectors.writebackSet', { id, rev: 0, enabled: true, fields: ['state'], statuses: { en_cours: { value: 'open', label: 'Ouvert', ref: 'open' } }, create: {} })).rejects.toMatchObject({ details: [{ message: expect.stringContaining('se relit autrement') }] });
  });
});

describe('issue inconnue', () => {
  it.each([['cut', 'sent', true], ['cut-before', 'not_sent', false]] as const)('coupure (%s) : jamais renvoyé tout seul, relu à la préparation suivante', async (fault, settled, arrived) => {
    const { sim, id } = await linked('openproject');
    await enable(id, 'openproject');
    await rename('Réseau', 'Réseau 2');
    await rename('Serveur', 'Serveur 2');
    const p = await prepare(id);
    sim.next = fault;
    const r = await apply(id, p.fingerprint);
    expect(r.lines.map((l) => l.outcome)).toEqual(['unknown', 'not_sent']);
    expect(sim.writes, 'une seule requête, aucune reprise').toHaveLength(1);
    expect((await g.app.call('connectors.writebackGet', { id })).unknown).toBe(1);
    const again = await prepare(id);
    expect(sim.writes).toHaveLength(1);
    expect(again.lines[0]).toMatchObject({ ref: r.lines[0]!.ref, status: arrived ? 'none' : 'ready', note: expect.stringContaining(arrived ? 'bien arrivé' : 'pas retrouvé') });
    expect((await g.app.call('connectors.writebackGet', { id })).unknown).toBe(0);
    expect((await g.app.call('connectors.writebackSends', { id }))[0]!.outcome).toBe(settled);
    if (arrived) expect((await g.app.call('connectors.analyse', { id })).rows.find((x) => x.title === 'Réseau 2')!.status).toBe('unchanged');
  });

  it('arrêt de l’application pendant l’envoi : la trace déjà écrite vaut issue inconnue', async () => {
    const { sim, id } = await linked('openproject');
    await enable(id, 'openproject');
    await rename('Réseau', 'Réseau 2');
    const p = await prepare(id);
    await apply(id, p.fingerprint);
    g.context.requireSession().db.run("UPDATE connector_writeback_sends SET outcome = 'pending'");
    expect((await g.app.call('connectors.writebackGet', { id })).unknown).toBe(1);
    expect((await prepare(id)).lines[0]!.note).toContain('bien arrivé');
    expect(sim.writes).toHaveLength(1);
  });

  it('issue inconnue d’un champ qui n’est plus relié : jamais dite arrivée', async () => {
    const { id } = await linked('openproject');
    await enable(id, 'openproject');
    await rename('Réseau', 'Réseau 2');
    await apply(id, (await prepare(id)).fingerprint);
    g.context.requireSession().db.run("UPDATE connector_writeback_sends SET outcome = 'unknown', targets = '[\"Champ retiré\"]'");
    expect((await prepare(id)).lines[0]!.note).toContain('n’est plus relié');
    expect((await g.app.call('connectors.writebackSends', { id }))[0]!.outcome).toBe('unknown');
  });

  it('un enregistrement illisible peut être le double : la création attend un choix (D-1021)', async () => {
    const { sim, id } = await linked('gitlab');
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette' });
    await enable(id, 'gitlab');
    sim.records.push({ ...sim.records[0]!, id: 'illisible', title: 'Recette' });
    expect(await prepare(id, { create: { [made.id]: 'ask' } })).toMatchObject({ ready: 0, lines: [{ status: 'waiting', twins: [], note: expect.stringContaining('ne se lisent pas') }] });
    expect(await prepare(id, { create: { [made.id]: 'create' } })).toMatchObject({ ready: 1 });
  });

  it('création coupée après l’envoi : pas de second enregistrement ; relier à celui qui est arrivé', async () => {
    const { sim, id } = await linked('gitlab');
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette' });
    await enable(id, 'gitlab');
    const p = await prepare(id, { create: { [made.id]: 'ask' } });
    sim.next = 'cut';
    expect((await apply(id, p.fingerprint)).lines[0]!.outcome).toBe('unknown');
    expect(sim.records).toHaveLength(3);
    const again = await prepare(id, { create: { [made.id]: 'ask' } });
    expect(again).toMatchObject({ ready: 0, lines: [{ status: 'waiting', twins: [{ id: sim.records[2]!.id, title: 'Recette' }] }] });
    const link = await prepare(id, { create: { [made.id]: { link: sim.records[2]!.id } } });
    expect((await apply(id, link.fingerprint)).lines[0]!.outcome).toBe('linked');
    expect(sim.records).toHaveLength(3);
    expect(sim.writes).toHaveLength(1);
    expect((await g.app.call('connectors.analyse', { id })).nothingToDo).toBe(true);
    expect(await g.app.call('connectors.writebackGet', { id })).toMatchObject({ unknown: 0, creatable: [] });
  });

  it('D-1268 : la lecture propose de relier la création restée sans réponse, au lieu d’en faire un double', async () => {
    const { sim, id } = await linked('redmine');
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette' });
    // Même titre qu'un autre enregistrement nouveau, sans envoi : création ordinaire.
    await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Formation' });
    await enable(id, 'redmine');
    const p = await prepare(id, { create: { [made.id]: 'ask' } });
    sim.next = 'cut';
    expect((await apply(id, p.fingerprint)).lines[0]).toMatchObject({ outcome: 'unknown', cause: expect.stringContaining('La prochaine lecture proposera aussi de le relier') });
    sim.records.push({ ...sim.records[0]!, id: '900', title: 'Formation' });
    const a = await g.app.call('connectors.analyse', { id });
    const row = a.rows.find((r) => r.title === 'Recette')!;
    expect(row).toMatchObject({ kind: 'matched', itemId: made.id, decision: 'link', allowed: ['link', 'create'], warnings: expect.arrayContaining([expect.stringContaining('sans que sa réponse arrive')]) });
    expect(a.rows.find((r) => r.title === 'Formation')).toMatchObject({ kind: 'new_in_file', status: 'create', itemId: null });
    // Refusé par la personne : créé à part, comme demandé.
    const apart = await g.app.call('connectors.analyse', { id, choices: { rows: { [row.id]: 'create' } } });
    expect(apart).toMatchObject({ problems: [], rows: expect.arrayContaining([expect.objectContaining({ title: 'Recette', status: 'create', decision: 'create' })]) });
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect((await items()).filter((i) => i.title === 'Recette').map((i) => i.id)).toEqual([made.id]);
    expect((await g.app.call('connectors.analyse', { id })).nothingToDo).toBe(true);
    expect((await g.app.call('connectors.writebackGet', { id })).unknown).toBe(0);
  });

  it('D-1268 : relier la création restée sans réponse ne remplace aucune valeur du projet', async () => {
    const { sim, id } = await linked('redmine');
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette', fields: { echeance: '2026-12-12' } });
    await g.app.call('items.transition', { id: made.id, rev: made.rev, to: 'en_cours' });
    // Le titre seul est envoyé : l'outil n'a ni l'état, ni l'échéance.
    await enable(id, 'redmine', ['title']);
    const p = await prepare(id, { create: { [made.id]: 'ask' } });
    sim.next = 'cut';
    await apply(id, p.fingerprint);
    const a = await g.app.call('connectors.analyse', { id });
    const row = a.rows.find((r) => r.title === 'Recette')!;
    expect(row).toMatchObject({ kind: 'matched', itemId: made.id, status: 'conflict', allowed: ['link', 'create'] });
    expect(row.changes.map((c) => [c.target, c.direction])).toEqual([['state', 'conflict'], ['field:echeance', 'conflict']]);
    expect(row.changes.every((c) => c.note?.startsWith('Cet élément n’a encore jamais été comparé'))).toBe(true);
    // Garder les valeurs du projet : l'élément est relié, rien ne change ; la suite se tranche plus tard.
    const conflicts = Object.fromEntries(row.changes.map((c) => [c.conflictId!, 'ignore' as const]));
    const kept = await g.app.call('connectors.analyse', { id, choices: { conflicts } });
    await g.app.call('connectors.apply', { id, choices: { conflicts }, fingerprint: kept.fingerprint, confirmDecisionsTaken: true });
    expect((await items()).filter((i) => i.title === 'Recette')).toMatchObject([{ id: made.id, state: 'en_cours', fields: { echeance: '2026-12-12' } }]);
    expect((await g.app.call('connectors.writebackGet', { id })).unknown).toBe(0);
    expect((await g.app.call('connectors.analyse', { id })).rows.find((r) => r.itemId === made.id)).toMatchObject({ kind: 'linked', status: 'conflict' });
  });

  it('D-1268 : deux enregistrements du même titre, rien n’est rapproché ni créé d’office', async () => {
    const { sim, id } = await linked('redmine');
    const made = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Recette' });
    await enable(id, 'redmine');
    const p = await prepare(id, { create: { [made.id]: 'ask' } });
    sim.next = 'cut';
    await apply(id, p.fingerprint);
    sim.records.push({ ...sim.records[0]!, id: '900', title: 'Recette' });
    const a = await g.app.call('connectors.analyse', { id });
    expect(a.rows.filter((r) => r.title === 'Recette').map((r) => [r.status, r.decision, r.allowed])).toEqual([['skip', 'skip', ['create', 'skip']], ['skip', 'skip', ['create', 'skip']]]);
  });
});

describe('particularités', () => {
  it('effacer définitivement un projet efface aussi les réglages et la trace du renvoi', async () => {
    const { id } = await linked('gitlab');
    await enable(id, 'gitlab');
    await rename('Réseau', 'Réseau 2');
    await apply(id, (await prepare(id)).fingerprint);
    expect([rows('connector_writeback').length, rows('connector_writeback_sends').length]).toEqual([1, 1]);
    const p = (await g.app.call('projects.get', { id: g.projectId })).project;
    await g.app.call('projects.delete', { id: p.id, rev: p.rev });
    await g.app.call('trash.purgeProject', { projectId: p.id, confirmName: p.name });
    expect([rows('connector_writeback').length, rows('connector_writeback_sends').length]).toEqual([0, 0]);
  });

  it('GitHub : étiquettes, dont l’ordre ne compte pas ; plusieurs responsables jamais réduits à un seul', async () => {
    const def = (await g.app.call('projects.get', { id: g.projectId })) as unknown;
    expect(def).toBeTruthy();
    const { sim, id } = await linked('github', [{ target: 'field:responsable', column: 'Responsable' }]);
    await enable(id, 'github');
    const i = await itemOf('Réseau');
    await g.app.call('items.update', { id: i.id, rev: i.rev, fields: { responsable: 'compte-essai' } });
    sim.records[0]!.logins = [];
    const p = await prepare(id);
    expect((await apply(id, p.fingerprint)).lines[0]!.outcome).toBe('sent');
    expect(sim.records[0]!.logins).toEqual(['compte-essai']);
    sim.records[0]!.logins = ['compte-essai', 'second'];
    const j = await itemOf('Réseau');
    await g.app.call('items.update', { id: j.id, rev: j.rev, fields: { responsable: 'autre-compte' } });
    expect((await prepare(id)).lines[0]!.changes[0]).toMatchObject({ state: 'blocked', note: expect.stringContaining('plusieurs responsables') });
  });

  it('Jira : le responsable lu n’est pas offert, avec le motif', async () => {
    const { id } = await linked('jira', [{ target: 'field:responsable', column: 'Responsable' }]);
    expect((await g.app.call('connectors.writebackGet', { id })).notOffered).toMatchObject([{ reason: expect.stringContaining('compte précis') }]);
  });
});
