/** D-532 : ce qu'un membre malveillant, une panne ou un ordre malheureux ne doit pas pouvoir faire (relecture indépendante du 24/12/2026). */
import { afterEach, describe, expect, it } from 'vitest';
import { TEAM_LIMITS, teamScopeKey, type TeamCell, type TeamRow } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, parseHlc } from '../../src/core/team/hlc';
import type { TeamLaw } from '../../src/backend/modules/team/changes/engine';
import { sha256 } from '../../src/backend/util/hash';
import { forgetChainCheck, verifyEventChain } from '../../src/backend/workspace/event-chain';
import { creer, echanger, effacer, fermerPostes, lire, memeEtat, modifier, partage, regles, supprimer, type Envoi, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

/** Un vrai lot de ce poste, dont les lignes sont remplacées. */
async function fabriquer(p: Poste, fiche: string, rows: TeamRow[]): Promise<Envoi> {
  await modifier(p, fiche, { title: `Prétexte ${newId()}` });
  const [lot] = p.envoyer() as [Envoi];
  return { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
}
const cases = (p: Poste, table: string, id: string, change: Record<string, string | number | null> = {}): TeamCell[] => {
  const t = p.changes.catalog.byName.get(table)!;
  const row = { ...p.s.db.get<Record<string, string | number | null>>(`SELECT * FROM ${table} WHERE id = ?`, id)!, ...change };
  return t.columns.map((column) => ({ column, value: row[column] ?? null }));
};
/** Une donnée posée hors du lot de la fiche (reste à faire), avec son événement au Journal, qui reste sur ce poste. */
const resteAFaire = (p: Poste, projectId: string, itemId: string): void =>
  p.s.tx(() => {
    p.s.db.run("INSERT INTO timesheets_remaining (item_id, project_id, remaining, unit, updated_at, updated_by) VALUES (?, ?, 3, 'jours', ?, 'Ana')", itemId, projectId, p.s.now());
    p.s.record({ projectId, entityKind: 'timesheet_remaining', entityId: itemId, action: 'updated', data: { summary: 'Reste à faire' } });
  });
const attentes = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'waiting'").map((r) => r.reason);
const refus = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused'").map((r) => r.reason);
const saine = { altered: 0, unchained: 0 };

describe('un lot ne touche que son projet', () => {
  it('ni effacer, ni prendre une fiche d’un projet que ce poste ne partage pas', async () => {
    const { postes: [a, b], projet, fiche } = await partage('Ana', 'Bao');
    const prive = (await a!.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'builtin.simple' })).id;
    const secrete = await creer(a!, prive, 'Fiche privée');
    const journal = a!.s.db.all('SELECT * FROM events WHERE entity_id = ?', secrete.id);
    for (const rows of [
      [{ table: 'items', key: [secrete.id], kind: 'delete', cells: [] }],
      [{ table: 'items', key: [secrete.id], kind: 'purge', cells: [] }],
      [{ table: 'labels', key: [secrete.id], kind: 'purge', cells: [] }],
    ] as TeamRow[][]) a!.recevoir([await fabriquer(b!, fiche, rows)]);
    a!.recevoir([await fabriquer(b!, fiche, [{ table: 'items', key: [secrete.id], kind: 'insert', cells: cases(b!, 'items', fiche, { id: secrete.id, title: 'Volée', ref: 'A-77', seq: 77 }) }])]);
    expect(lire(a!, secrete.id)).toMatchObject({ projectId: prive, title: 'Fiche privée' });
    expect(a!.s.db.all('SELECT * FROM events WHERE entity_id = ?', secrete.id)).toEqual(journal);
    a!.envoyer();
    // Ce que le propriétaire y écrit ensuite ne part pas vers l'équipe.
    await modifier(a!, secrete.id, { title: 'Toujours privée' });
    await supprimer(a!, secrete.id);
    await effacer(a!, prive, secrete.id);
    expect(a!.envoyer()).toEqual([]);
    expect(verifyEventChain(a!.s.db)).toMatchObject(saine);
    await creer(a!, projet, 'Suite');
    expect(a!.envoyer()).not.toEqual([]);
  });

  it('effacer une fiche garde la suite du Journal, y compris ce qui n’y vient que de ce poste', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    resteAFaire(a!, projet, fiche);
    const avant = a!.s.db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE entity_kind = 'timesheet_remaining'")!.n;
    expect(avant).toBe(1);
    await supprimer(b!, fiche);
    await effacer(b!, projet, fiche);
    echanger([a!, b!]);
    expect(a!.s.db.get("SELECT count(*) AS n FROM events WHERE entity_kind = 'timesheet_remaining'")).toEqual({ n: avant });
    for (const p of [a!, b!]) expect(verifyEventChain(p.s.db)).toMatchObject(saine);
    memeEtat([a!, b!], scope);
  });
});

describe('un lot fautif n’arrête pas la réception', () => {
  it('nombres hors de portée et JSON sans fond : refusés', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    const mauvaises: Record<string, string | number | null>[] = [{ ref: 'A-5', seq: 2 ** 53 }, { ref: 'A-5', seq: 2 ** 60 }, { ref: 'A-2000000000000000', seq: 2e15 }, { ref: 'A-5', seq: 5.5 }, { fields: '['.repeat(50_000) + ']'.repeat(50_000) }];
    for (const change of mauvaises) a!.recevoir([await fabriquer(b!, fiche, [{ table: 'items', key: [fiche], kind: 'update', cells: Object.entries(change).map(([column, value]) => ({ column, value })) }])]);
    expect(refus(a!)).toEqual(mauvaises.map(() => 'malformed'));
    expect(a!.s.db.all('SELECT * FROM items').length).toBe(1);
    // Un texte à part, pour une clé qui n'attend que du JSON.
    const texte = `pas du JSON ${'x'.repeat(TEAM_LIMITS.cellChars)}`;
    const lot = await fabriquer(b!, fiche, [{ table: 'items', key: [fiche], kind: 'update', cells: [{ column: 'fields', key: 'description', large: sha256(texte) }] }]);
    a!.recevoir([{ ...lot, op: { ...lot.op, files: [{ sha256: sha256(texte), size: Buffer.byteLength(texte) }] } }]);
    a!.changes.putText(texte);
    while (a!.changes.advance());
    expect(refus(a!)).toHaveLength(mauvaises.length + 1);
  });

  it('un geste qui fait échouer l’application attend seul ; les autres ordinateurs avancent', async () => {
    const { postes: [a, b, c], scope, projet, fiche } = await partage('Ana', 'Bao', 'Cleo');
    a!.changes.useLaw(regles((lot) => { if (lot.deviceId === b!.deviceId) throw new TypeError('imprévu'); return null; }));
    await modifier(b!, fiche, { title: 'De Bao' });
    const deCleo = await creer(c!, projet, 'De Cleo');
    a!.recevoir([...b!.envoyer(), ...c!.envoyer()]);
    expect(attentes(a!)).toEqual(['fault']);
    expect(lire(a!, deCleo.id).title).toBe('De Cleo');
    a!.changes.useLaw(regles());
    while (a!.changes.advance());
    expect(lire(a!, fiche).title).toBe('De Bao');
    void scope;
  });

  it('mille fiches de même numéro se règlent vite, et ne ralentissent pas la suite', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    const rows = Array.from({ length: 1000 }, (): TeamRow => { const id = newId(); return { table: 'items', key: [id], kind: 'insert', cells: cases(b!, 'items', fiche, { id }) }; });
    const lot = await fabriquer(b!, fiche, rows);
    // Comparé au même geste, sur le même ordinateur, avant ce lot : une durée fixe dépend trop de la machine (248 ms relevés sous Windows, 7 ms sous Linux).
    const geste = async () => {
      const debut = performance.now();
      for (let i = 0; i < 20; i++) await modifier(a!, fiche, { title: `Titre ${i}` });
      return (performance.now() - debut) / 20;
    };
    const avant = await geste();
    a!.recevoir([lot]);
    expect(a!.s.db.get('SELECT count(*) AS n, count(DISTINCT ref) AS r FROM items')).toEqual({ n: 1001, r: 1001 });
    const apres = await geste();
    expect(apres, `${Math.round(avant)} ms avant ce lot`).toBeLessThan(100 + 3 * avant);
  }, 60_000);
});

describe('la corbeille', () => {
  it('garde ce qui s’y trouve quand on efface autre chose', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    const enfant = await creer(a!, projet, 'Enfant');
    await a!.app.call('items.setParent', { id: enfant.id, parentId: fiche });
    const point = await a!.app.call('report.create', { projectId: projet, reportDate: '2027-01-10', weather: 'good', weatherNote: '' });
    await supprimer(a!, enfant.id);
    await a!.app.call('report.remove', { id: point.id });
    await supprimer(a!, fiche);
    echanger([a!, b!]);
    await effacer(a!, projet, fiche);
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    for (const p of [a!, b!]) {
      expect(p.s.db.get('SELECT deleted_at IS NOT NULL AS x FROM items WHERE id = ?', enfant.id)).toEqual({ x: 1 });
      expect(p.s.db.get('SELECT deleted_at IS NOT NULL AS x FROM progress_reports WHERE id = ?', point.id)).toEqual({ x: 1 });
    }
  });
});

describe('un verdict qui change', () => {
  /** Règle qui refuse la création de `refusee` à partir d'un acte. */
  const loi = (cle: string, auteur: string, refuse: (rows: readonly TeamRow[]) => boolean): TeamLaw => {
    let actif = false;
    return {
      judge: (lot) => (actif && lot.deviceId === auteur && refuse(lot.rows) ? 'coupure' : null),
      guards: () => false,
      isOut: () => false, between: () => [], mayBear: () => true,
      reopened: (lot) => {
        if (lot.acts.length > 0) actif = !actif;
        return [{ scope: cle, deviceId: auteur, from: 1 }];
      },
    };
  };

  it('donne le même résultat après le ménage qu’avant', async () => {
    const { postes: [a, b, c], scope, projet } = await partage('Ana', 'Bao', 'Cleo');
    const cle = teamScopeKey(scope);
    const autre = await creer(b!, projet, 'Titre avant');
    const passagere = await creer(b!, projet, 'Passagère');
    await supprimer(b!, passagere.id);
    await effacer(b!, projet, passagere.id);
    echanger([a!, b!, c!]);
    const vus = a!.changes.received()[cle]!;
    expect(a!.changes.tidy(cle, { deposited: 1e6, others: [b!, c!].map((p) => ({ deviceId: p.deviceId, received: p.changes.received()[cle]!, made: vus[p.deviceId] ?? 0, teamMade: 0 })) })).toBe(true);
    for (const p of [a!, c!]) {
      p.changes.useLaw(loi(cle, b!.deviceId, (rows) => rows.some((r) => r.table === 'items' && r.key[0] === passagere.id && r.kind !== 'purge')));
      p.changes.act([{ kind: 'project-share', project: scope } as never]);
    }
    const verdicts = (p: Poste): unknown[] => p.s.db.all('SELECT seq, state FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', cle, b!.deviceId);
    expect(refus(a!).length).toBeGreaterThan(0);
    expect(verdicts(a!)).toEqual(verdicts(c!));
    memeEtat([a!, c!], scope);
    expect(lire(a!, autre.id).title).toBe('Titre avant');
  });

  it('rend une fiche avec ce que ce poste y avait ajouté, et le Journal reste juste', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    const deBao = await creer(b!, projet, 'De Bao');
    echanger([a!, b!]);
    resteAFaire(a!, projet, deBao.id);
    const restes = (): unknown => a!.s.db.all('SELECT * FROM timesheets_remaining');
    const avant = restes();
    expect(avant).toHaveLength(1);
    a!.changes.useLaw(loi(teamScopeKey(scope), b!.deviceId, () => true));
    a!.changes.act([{ kind: 'project-share', project: scope } as never]);
    expect(a!.s.db.get('SELECT 1 AS x FROM items WHERE id = ? AND deleted_at IS NULL', deBao.id)).toBeUndefined();
    expect(verifyEventChain(a!.s.db)).toMatchObject(saine);
    expect(restes()).toEqual(avant);
    a!.changes.act([{ kind: 'project-share', project: scope } as never]);
    expect(lire(a!, deBao.id).title).toBe('De Bao');
    expect(restes()).toEqual(avant);
    expect(verifyEventChain(a!.s.db)).toMatchObject(saine);
    memeEtat([a!, b!], scope);
  });

  it('rend aussi ce qu’un collègue y avait ajouté sans savoir la fiche effacée', async () => {
    const { postes: [a, b, c], scope, projet, fiche } = await partage('Ana', 'Bao', 'Cleo');
    const cle = teamScopeKey(scope);
    await supprimer(b!, fiche);
    await effacer(b!, projet, fiche);
    await c!.app.call('checklist.add', { itemId: fiche, text: 'Point de Cleo' });
    await c!.app.call('checklist.addList', { itemId: fiche, title: 'Liste de Cleo' });
    const liste = c!.s.db.get<{ id: string }>("SELECT id FROM checklist_lists WHERE title = 'Liste de Cleo'")!.id;
    await c!.app.call('checklist.add', { itemId: fiche, text: 'Case de la liste', listId: liste });
    // Deux niveaux : le relecteur ne cite que le circuit, jamais la fiche.
    const circuit = newId();
    c!.s.tx(() => { c!.s.db.run("INSERT INTO doc_review_circuits (id, project_id, document_id, version_id, version, state, created_by_actor_id, created_at) VALUES (?, ?, ?, ?, 1, 'open', ?, ?)", circuit, projet, fiche, newId(), newId(), c!.s.now()); });
    c!.s.tx(() => { c!.s.db.run("INSERT INTO doc_review_reviewers (id, circuit_id, project_id, position, reviewer_name) VALUES (?, ?, ?, 1, 'Dao')", newId(), circuit, projet); });
    const commentaire = newId();
    c!.s.tx(() => { c!.s.db.run("INSERT INTO card_comments (id, project_id, item_id, text, author_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, 'Mot de Cleo', ?, ?, 'Cleo', ?, 'Cleo')", commentaire, projet, fiche, newId(), c!.s.now(), c!.s.now()); });
    const vus = (p: Poste): unknown[] => ['items', 'checklist_lists', 'checklist_items', 'card_comments', 'doc_review_circuits', 'doc_review_reviewers'].map((t) => p.s.db.get<{ n: number }>(`SELECT count(*) AS n FROM ${t}`)!.n);
    const avant = vus(c!);
    expect(avant).not.toContain(0);
    echanger([a!, b!, c!]);
    for (const p of [a!, b!, c!]) expect(vus(p), p.nom).toEqual([0, 0, 0, 0, 0, 0]);
    for (const p of [a!, b!, c!]) {
      p.changes.useLaw(loi(cle, b!.deviceId, () => true));
      p.changes.act([{ kind: 'project-share', project: scope } as never]);
    }
    for (const p of [a!, b!, c!]) expect(vus(p), p.nom).toEqual(avant);
    memeEtat([a!, b!, c!], scope);
  });

  it('un lot refusé sur une fiche effacée ne garde pas son contenu', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    const cle = teamScopeKey(scope);
    a!.changes.useLaw(regles((lot) => (lot.rows.some((r) => r.cells.some((c) => 'value' in c && c.value === 'Secret-Refusé')) ? 'lecture' : null)));
    await modifier(b!, fiche, { title: 'Secret-Refusé' });
    echanger([a!, b!]);
    expect(refus(a!)).toHaveLength(1);
    await supprimer(a!, fiche);
    await effacer(a!, projet, fiche);
    echanger([a!, b!]);
    const autres = [{ deviceId: b!.deviceId, received: b!.changes.received()[cle]!, made: a!.changes.received()[cle]![b!.deviceId]!, teamMade: 0 }];
    expect(a!.changes.tidy(cle, { deposited: 1e6, others: autres })).toBe(true);
    expect(JSON.stringify(a!.s.db.all('SELECT cells FROM team_rows'))).not.toContain('Secret-Refusé');
  });
});

describe('pendant une opération en plusieurs étapes', () => {
  it('une saisie n’est pas perdue par une confirmation, et rien ne s’envoie ni ne se reçoit', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'D’Ana' });
    await modifier(b!, fiche, { title: 'De Bao' });
    echanger([a!, b!]);
    const { s, changes } = a!;
    s.beginBatch();
    s.tx(() => s.db.run("UPDATE items SET updated_by = 'Ana', fields = json_set(fields, '$.description', 'Saisie') WHERE id = ?", fiche));
    changes.affirm('items', JSON.stringify([fiche]), ['title']);
    expect(changes.nextToSeal()).toBeNull();
    expect(changes.advance()).toBe(false);
    expect(() => changes.forgetAfter(teamScopeKey(scope), b!.deviceId, 0)).toThrow(/plusieurs étapes/);
    s.commitBatch();
    expect(lire(a!, fiche).fields.description).toBe('Saisie');
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(lire(b!, fiche).fields.description).toBe('Saisie');
  });
});

describe('reprendre', () => {
  it('oublier un lot que ce poste a déjà cité ne bloque pas ses envois', async () => {
    const { postes: [a, b, c], scope, fiche } = await partage('Ana', 'Bao', 'Cleo');
    await modifier(b!, fiche, { title: 'Gardée' });
    const [bonne] = b!.envoyer() as [Envoi];
    const autre: Envoi = { ...structuredClone(bonne), sha256: 'a'.repeat(64) };
    a!.recevoir([autre]);
    await modifier(a!, fiche, { fields: { description: 'Un' } });
    // Le premier est fermé avant l'oubli, le second après.
    const cite = a!.envoyer();
    await modifier(a!, fiche, { fields: { description: 'Deux' } });
    a!.changes.forgetAfter(teamScopeKey(scope), b!.deviceId, bonne.header.seq - 1);
    await modifier(a!, fiche, { fields: { description: 'Trois' } });
    const suite = a!.envoyer();
    expect(suite).toHaveLength(2);
    a!.recevoir([bonne]);
    c!.changes.useLaw({ ...regles(), isOut: () => true });
    c!.recevoir([bonne, ...cite, ...suite]);
    expect(refus(c!)).toEqual([]);
    expect(lire(c!, fiche)).toMatchObject({ title: 'Gardée', fields: { description: 'Trois' } });
    memeEtat([a!, c!], scope);
  });

  it('partager de nouveau envoie ce qui a changé entre-temps', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    a!.changes.unfollow(teamScopeKey(scope));
    await modifier(a!, fiche, { title: 'Changé seul' });
    const seule = await creer(a!, projet, 'Créée seule');
    expect(a!.envoyer()).toEqual([]);
    a!.changes.shareProject(projet);
    echanger([a!, b!]);
    expect(lire(b!, fiche).title).toBe('Changé seul');
    expect(lire(b!, seule.id).title).toBe('Créée seule');
    await modifier(b!, fiche, { fields: { description: 'De Bao' } });
    echanger([a!, b!]);
    expect(lire(a!, fiche)).toMatchObject({ title: 'Changé seul', fields: { description: 'De Bao' } });
    memeEtat([a!, b!], scope);
  });

  it('quitter l’équipe laisse les données ; une autre équipe repart de zéro', async () => {
    const { postes: [a], projet, fiche } = await partage('Ana', 'Bao');
    a!.changes.leave();
    await modifier(a!, fiche, { title: 'Seul' });
    expect(a!.s.db.all('SELECT * FROM team_ops')).toEqual([]);
    a!.changes.begin(newId(), newId());
    a!.changes.shareProject(projet);
    expect(a!.envoyer().length).toBeGreaterThan(0);
  });

  it('un brouillon de méthode n’est pas écrasé par la même version publiée ailleurs', async () => {
    const { postes: [a, b] } = await partage('Ana', 'Bao');
    const { version } = a!.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.simple' ORDER BY rowid DESC LIMIT 1")!;
    const creerMethode = (p: Poste): Promise<{ key: string; version: string }> => p.app.call('methods.createDraft', { from: { key: 'builtin.simple', version }, key: 'essai.equipe', name: `Méthode de ${p.nom}` });
    await creerMethode(b!);
    const sienne = await creerMethode(a!);
    await a!.app.call('methods.publish', { key: sienne.key, version: sienne.version });
    echanger([a!, b!]);
    expect(b!.s.db.get("SELECT name, status FROM method_versions WHERE method_key = 'essai.equipe'")).toEqual({ name: 'Méthode de Ana', status: 'published' });
    expect((await b!.app.call('methods.archivedDrafts', {} as never)).map((d) => d.name)).toEqual(['Méthode de Bao']);
  });

  it('une ligne figée réécrite par un autre ordinateur, antidatée, se voit', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Un' });
    const id = a!.s.db.get<{ id: string }>('SELECT id FROM events ORDER BY seq DESC LIMIT 1')!.id;
    const lot = await fabriquer(b!, fiche, [{ table: 'events', key: [id], kind: 'insert', cells: cases(a!, 'events', id, { actor_name: 'Autre' }) }]);
    const stamp = parseHlc(lot.header.stamp);
    a!.recevoir([{ ...lot, header: { ...lot.header, stamp: formatHlc({ ...stamp, wall: stamp.wall - 1 }) } }]);
    expect(a!.s.db.all("SELECT 1 AS x FROM team_conflicts WHERE tbl = 'events'").length).toBeGreaterThan(0);
  });

  it('une ligne figée ne se réécrit pas non plus en connaissance de cause', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Un' });
    echanger([a!, b!]);
    const evenement = a!.s.db.get<{ id: string; actor_name: string }>('SELECT id, actor_name FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', fiche)!;
    a!.recevoir([await fabriquer(b!, fiche, [{ table: 'events', key: [evenement.id], kind: 'insert', cells: cases(b!, 'events', evenement.id, { actor_name: 'Falsifié' }) }])]);
    expect(a!.s.db.get('SELECT actor_name FROM events WHERE id = ?', evenement.id)).toEqual({ actor_name: evenement.actor_name });
    expect(a!.s.db.all("SELECT cell FROM team_conflicts WHERE tbl = 'events'")).toEqual([{ cell: 'actor_name' }]);
    expect(verifyEventChain(a!.s.db)).toMatchObject(saine);
    a!.recevoir([await fabriquer(b!, fiche, [{ table: 'events', key: [evenement.id], kind: 'delete', cells: [] }])]);
    expect(refus(a!)).toEqual(['malformed']);
  });
});

describe('seconde relecture', () => {
  it('un projet ne part ni en corbeille ni ailleurs par un retrait', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    a!.recevoir([await fabriquer(b!, fiche, [{ table: 'projects', key: [projet], kind: 'delete', cells: [] }])]);
    expect(refus(a!)).toEqual(['malformed']);
    // Tout ce qu'a écrit qui l'a partagé est refusé après coup : le projet reste, hors de la corbeille.
    let coupe = false;
    b!.changes.useLaw({ judge: (lot) => (coupe && lot.scope.kind === 'project' && lot.deviceId === a!.deviceId ? 'coupure' : null), guards: () => false, isOut: () => false, between: () => [], mayBear: () => true, reopened: (lot) => { coupe ||= lot.acts.length > 0; return [{ scope: teamScopeKey(scope), deviceId: a!.deviceId, from: 1 }]; } });
    b!.changes.act([{ kind: 'project-share', project: scope } as never]);
    expect(b!.s.db.get('SELECT deleted_at FROM projects WHERE id = ?', projet)).toEqual({ deleted_at: null });
  });

  it('partager de nouveau : une étiquette remise part, un effacement définitif reste définitif', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    const effacee = await creer(a!, projet, 'Titre-Confidentiel');
    const etiquette = newId();
    const poser = (): void => a!.s.tx(() => { a!.s.db.run("INSERT INTO label_assignments (item_id, label_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?, 'Ana')", fiche, etiquette, projet, a!.s.now()); });
    a!.s.tx(() => { a!.s.db.run("INSERT INTO labels (id, project_id, name, color, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'Urgent', 'red', ?, 'Ana', ?, 'Ana')", etiquette, projet, a!.s.now(), a!.s.now()); });
    const poses = (p: Poste): number => p.s.db.get<{ n: number }>('SELECT count(*) AS n FROM label_assignments')!.n;
    poser();
    a!.s.tx(() => { a!.s.db.run('DELETE FROM label_assignments'); });
    echanger([a!, b!]);
    a!.changes.unfollow(teamScopeKey(scope));
    poser();
    await supprimer(a!, effacee.id);
    await effacer(a!, projet, effacee.id);
    // Pendant ce temps, un collègue la modifie : elle ne revient pas.
    await modifier(b!, effacee.id, { fields: { description: 'Encore utile' } });
    a!.changes.shareProject(projet);
    echanger([a!, b!]);
    expect([a!, b!].map(poses)).toEqual([1, 1]);
    for (const p of [a!, b!]) {
      expect(p.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', effacee.id)).toBeUndefined();
      expect(JSON.stringify(p.s.db.all('SELECT changes, data FROM events'))).not.toContain('Titre-Confidentiel');
      expect(verifyEventChain(p.s.db)).toMatchObject(saine);
    }
    memeEtat([a!, b!], scope);
  });

  it('un identifiant copié d’un autre projet ne prend pas la place de la vraie écriture', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    const autre = (await a!.app.call('projects.create', { name: 'Autre', code: 'AUTRE', methodKey: 'builtin.simple' })).id;
    b!.changes.follow(a!.changes.shareProject(autre));
    const vraie = await creer(a!, autre, 'Avant');
    echanger([a!, b!]);
    // Les deux lots, dans les deux projets, sont réglés au même passage.
    const faux = await fabriquer(b!, fiche, [{ table: 'items', key: [vraie.id], kind: 'delete', cells: [] }]);
    await modifier(b!, vraie.id, { title: 'Après' });
    a!.recevoir([faux, ...b!.envoyer()]);
    expect(lire(a!, vraie.id)).toMatchObject({ title: 'Après', projectId: autre });
  });

  it('le ménage nettoie aussi les textes longs', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    const cle = teamScopeKey(scope);
    const partie = await creer(a!, projet, 'Titre-Effacé');
    // Une copie d'état assez longue pour voyager à part.
    const copie = JSON.stringify({ items: [{ id: partie.id, title: 'Titre-Effacé' }], note: 'x'.repeat(TEAM_LIMITS.cellChars) });
    a!.s.tx(() => { a!.s.db.run("INSERT INTO project_baselines (id, project_id, number, label, captured_at, captured_by, snapshot) VALUES (?, ?, 1, 'Référence', ?, 'Ana', ?)", newId(), projet, a!.s.now(), copie); });
    await supprimer(a!, partie.id);
    await effacer(a!, projet, partie.id);
    echanger([a!, b!]);
    const textes = (): string => JSON.stringify(a!.s.db.all('SELECT text FROM team_texts'));
    expect(textes()).toContain('Titre-Effacé');
    expect(a!.changes.tidy(cle, { deposited: 1e6, others: [{ deviceId: b!.deviceId, received: b!.changes.received()[cle]!, made: 0, teamMade: 0 }] })).toBe(true);
    expect(textes()).not.toContain('Titre-Effacé');
    expect(a!.s.db.get<{ snapshot: string }>('SELECT snapshot FROM project_baselines')!.snapshot).not.toContain('Titre-Effacé');
    memeEtat([a!, b!], scope);
  });

  it('retirer une ligne du Journal ne blanchit pas une réécriture d’avant, et un effacement refusé laisse le Journal juste', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    const cle = teamScopeKey(scope);
    resteAFaire(a!, projet, fiche);
    let refuse = false;
    a!.changes.useLaw({ judge: (lot) => (refuse && lot.deviceId === b!.deviceId ? 'coupure' : null), guards: () => false, isOut: () => false, between: () => [], mayBear: () => true, reopened: (lot) => { refuse ||= lot.acts.length > 0; return [{ scope: cle, deviceId: b!.deviceId, from: 1 }]; } });
    await supprimer(b!, fiche);
    await effacer(b!, projet, fiche);
    echanger([a!, b!]);
    await a!.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'builtin.simple' });
    expect(verifyEventChain(a!.s.db)).toMatchObject(saine);
    const dernier = a!.s.db.get<{ seq: number }>('SELECT max(seq) AS seq FROM events')!.seq;
    // Réécrit hors du logiciel : protections retirées, puis remises à l'identique.
    const gardes = a!.s.db.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'events' AND sql LIKE '%BEFORE UPDATE%'");
    for (const g of gardes) a!.s.db.exec(`DROP TRIGGER ${g.name}`);
    a!.s.db.run("UPDATE events SET actor_name = 'Réécrit' WHERE seq = ?", dernier);
    for (const g of gardes) a!.s.db.exec(g.sql);
    forgetChainCheck(a!.s.db);
    expect(verifyEventChain(a!.s.db)).toMatchObject({ altered: 1, firstAlteredSeq: dernier });
    a!.changes.act([{ kind: 'project-share', project: scope } as never]);
    expect(lire(a!, fiche).id).toBe(fiche);
    expect(verifyEventChain(a!.s.db)).toMatchObject({ altered: 1, unchained: 0, firstAlteredSeq: dernier });
  });

  it('modifiée par qui la voyait présente, une fiche supprimée au même moment reste', async () => {
    const { postes: [a, b, c], scope, fiche } = await partage('Ana', 'Bao', 'Cleo');
    await supprimer(a!, fiche);
    await modifier(b!, fiche, { title: 'De Bao' });
    echanger([a!, b!, c!]);
    expect(lire(c!, fiche).title).toBe('De Bao');
    await modifier(c!, fiche, { title: 'De Cleo' });
    await supprimer(a!, fiche);
    echanger([a!, b!, c!]);
    memeEtat([a!, b!, c!], scope);
    expect(lire(a!, fiche).title).toBe('De Cleo');
  });

  it('un lot resté en panne est repris dès qu’un autre ordinateur a avancé', async () => {
    const { postes: [a, b, c], projet, fiche } = await partage('Ana', 'Bao', 'Cleo');
    let vuCleo = false;
    a!.changes.useLaw(regles((lot) => {
      if (lot.deviceId === c!.deviceId) vuCleo = true;
      else if (lot.deviceId === b!.deviceId && !vuCleo) throw new TypeError('imprévu');
      return null;
    }));
    await modifier(b!, fiche, { title: 'De Bao' });
    await creer(c!, projet, 'De Cleo');
    a!.recevoir([...b!.envoyer(), ...c!.envoyer()]);
    expect(attentes(a!)).toEqual([]);
    expect(lire(a!, fiche).title).toBe('De Bao');
  });
});
