/** D-532 : relevé des changements d'un poste, et application de ceux des autres. */
import { afterEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { TEAM_LIMITS, teamScopeKey, type TeamCell, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, parseHlc } from '../../src/core/team/hlc';
import type { TeamLaw } from '../../src/backend/modules/team/changes/engine';
import { verifyEventChain } from '../../src/backend/workspace/event-chain';
import { echanger, etat, ouvrirPoste, regles, suivre, type Envoi, type Poste } from '../helpers/postes';

const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

async function postes(...noms: string[]): Promise<Poste[]> {
  const liste = await Promise.all(noms.map((n) => ouvrirPoste(n)));
  ouverts.push(...liste);
  return liste;
}

/** Un projet partagé par le premier poste et reçu par les autres. */
async function partage(...noms: string[]): Promise<{ postes: Poste[]; scope: TeamScope; projet: string; fiche: string }> {
  const liste = await postes(...noms);
  const [a, ...autres] = liste as [Poste, ...Poste[]];
  const projet = await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' } as never);
  const fiche = (await a.app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Écrire le cahier des charges' })).id;
  const scope = a.changes.shareProject(projet.id);
  suivre(autres, scope);
  echanger(liste);
  return { postes: liste, scope, projet: projet.id, fiche };
}

const memeEtat = (liste: readonly Poste[], scope: TeamScope): void => {
  const reference = etat(liste[0]!, scope);
  for (const p of liste.slice(1)) expect(etat(p, scope), p.nom).toEqual(reference);
};

const parent = (p: Poste, id: string): string | null => p.s.db.get<{ parent_id: string | null }>('SELECT parent_id FROM items WHERE id = ?', id)!.parent_id;
const lire = (p: Poste, id: string): Item => p.s.items.get(id);
const modifier = (p: Poste, id: string, change: Record<string, unknown>): Promise<unknown> => p.app.call('items.update', { id, rev: lire(p, id).rev, ...change } as never);
const creer = async (p: Poste, projectId: string, title: string): Promise<Item> => (await p.app.call('items.create', { projectId, typeKey: 'action', title })) as Item;
const supprimer = (p: Poste, id: string): Promise<unknown> => p.app.call('items.delete', { id, rev: lire(p, id).rev });
const effacer = (p: Poste, projectId: string, id: string): Promise<unknown> => p.app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] } as never);
const conflits = (p: Poste): { tbl: string; key: string; cell: string }[] => p.s.db.all('SELECT tbl, key, cell FROM team_conflicts ORDER BY tbl, key, cell');
const attentes = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT DISTINCT reason FROM team_ops WHERE state = 'waiting' AND reason IS NOT NULL").map((r) => r.reason);
const refus = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused'").map((r) => r.reason);
/** Tables de la base où ce texte se lit encore. */
function traces(p: Poste, texte: string): string[] {
  return p.s.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").flatMap(({ name }) => (JSON.stringify(p.s.db.all(`SELECT * FROM "${name}"`)).includes(texte) ? [name] : []));
}

describe('un projet partagé', () => {
  it('arrive entier chez les autres', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    expect(b!.s.projects.get(projet).name).toBe('Site public');
    expect(b!.changes.register.waitingDevices('team')).toEqual([]);
    expect(Object.keys(etat(b!, scope)).length).toBeGreaterThan(3);
    memeEtat([a!, b!], scope);
  });
});

describe('deux personnes en même temps', () => {
  it('deux champs différents : les deux saisies restent', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Titre d’Ana' });
    await modifier(b!, fiche, { fields: { description: 'Texte de Bao' } });
    await modifier(a!, fiche, { fields: { responsable: 'Dao' } });
    echanger([a!, b!]);
    for (const p of [a!, b!]) expect(lire(p, fiche)).toMatchObject({ title: 'Titre d’Ana', fields: { description: 'Texte de Bao', responsable: 'Dao' } });
    expect(conflits(a!)).toEqual([]);
    memeEtat([a!, b!], scope);
  });

  it('le même titre : la même valeur partout, signalée, jusqu’à ce qu’une personne confirme', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Titre d’Ana' });
    await modifier(b!, fiche, { title: 'Titre de Bao' });
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    const montre = lire(a!, fiche).title;
    expect(['Titre d’Ana', 'Titre de Bao']).toContain(montre);
    for (const p of [a!, b!]) expect(conflits(p)).toEqual([{ tbl: 'items', key: JSON.stringify([fiche]), cell: 'title' }]);
    b!.changes.affirm('items', JSON.stringify([fiche]), ['title']);
    expect(conflits(b!)).toEqual([]);
    echanger([a!, b!]);
    expect(conflits(a!)).toEqual([]);
    expect(lire(a!, fiche).title).toBe(montre);
  });

  it('deux fiches créées avec le même numéro : chacune a le sien, et le suivant est libre', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    const deAna = await creer(a!, projet, 'Fiche d’Ana');
    const deBao = await creer(b!, projet, 'Fiche de Bao');
    expect(deAna.ref).toBe(deBao.ref);
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(lire(a!, deAna.id).ref).toBe(deAna.ref);
    expect(lire(a!, deBao.id).ref).not.toBe(deAna.ref);
    const suivante = await creer(b!, projet, 'Encore une');
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(lire(a!, suivante.id).ref).toBe(suivante.ref);
  });

  it('supprimée d’un côté, modifiée de l’autre : elle reste, et c’est dit', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    await supprimer(a!, fiche);
    await modifier(b!, fiche, { title: 'Encore utile' });
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(lire(a!, fiche)).toMatchObject({ title: 'Encore utile', deletedAt: null });
    expect(conflits(a!).map((c) => c.cell)).toEqual(['']);
    await supprimer(b!, fiche);
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(a!.s.db.get('SELECT deleted_at FROM items WHERE id = ?', fiche)).not.toEqual({ deleted_at: null });
    expect(conflits(a!)).toEqual([]);
  });

  it('deux rangements qui feraient une boucle : un seul tient, le même partout', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    const autre = await creer(a!, projet, 'Autre');
    echanger([a!, b!]);
    await a!.app.call('items.setParent', { id: fiche, parentId: autre.id });
    await b!.app.call('items.setParent', { id: autre.id, parentId: fiche });
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect([parent(a!, fiche), parent(a!, autre.id)].filter((x) => x !== null)).toHaveLength(1);
    // Le rangement gardé se défait : l'autre, mis de côté, revient de lui-même.
    const [enfant] = [fiche, autre.id].filter((id) => parent(a!, id) !== null);
    await a!.app.call('items.setParent', { id: enfant!, parentId: null });
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    expect(parent(b!, enfant === fiche ? autre.id : fiche)).toBe(enfant);
  });
});

describe('effacement définitif', () => {
  it('une fiche effacée l’est partout, avec ce qu’un autre y ajoutait, puis quitte aussi le registre', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Secret-Alpha', fields: { description: 'x'.repeat(TEAM_LIMITS.cellChars / 8) } });
    echanger([a!, b!]);
    await b!.app.call('comment.add', { itemId: fiche, text: 'Secret-Beta' } as never);
    await supprimer(a!, fiche);
    await effacer(a!, projet, fiche);
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
    const cle = teamScopeKey(scope);
    for (const p of [a!, b!]) {
      expect(p.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', fiche)).toBeUndefined();
      expect(verifyEventChain(p.s.db)).toMatchObject({ altered: 0, unchained: 0 });
      expect(new Set([...traces(p, 'Secret-Alpha'), ...traces(p, 'Secret-Beta')])).toEqual(new Set(['team_rows', 'team_ops']));
    }
    const vus = (p: Poste) => p.changes.received()[cle]!;
    // Un poste qui n'a pas encore tout reçu : rien ne part.
    expect(a!.changes.tidy(cle, { deposited: 1e6, others: [{ deviceId: b!.deviceId, received: { ...vus(b!), [a!.deviceId]: 1 }, made: vus(a!)[b!.deviceId]! }] })).toBe(false);
    for (const [p, q] of [[a!, b!], [b!, a!]] as const) {
      expect(p.changes.tidy(cle, { deposited: 1e6, others: [{ deviceId: q.deviceId, received: vus(q), made: vus(p)[q.deviceId]! }] })).toBe(true);
      expect([...traces(p, 'Secret-Alpha'), ...traces(p, 'Secret-Beta')]).toEqual([]);
      expect(p.changes.birth(cle, 'items', [fiche], [])).toMatchObject({ id: fiche, project_id: projet, type_key: 'action' });
    }
    // Le ménage ne change rien à ce qu'on voit, et la suite se réunit toujours.
    memeEtat([a!, b!], scope);
    await creer(b!, projet, 'Après');
    echanger([a!, b!]);
    memeEtat([a!, b!], scope);
  });

  it('un projet effacé l’est partout, même si un autre y travaillait encore', async () => {
    const { postes: [a, b], scope, projet, fiche } = await partage('Ana', 'Bao');
    await modifier(b!, fiche, { title: 'Secret-Gamma' });
    await a!.app.call('projects.delete', { id: projet, rev: a!.s.projects.get(projet).rev });
    await a!.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    echanger([a!, b!]);
    const cle = teamScopeKey(scope);
    for (const [p, q] of [[a!, b!], [b!, a!]] as const) {
      for (const t of ['projects', 'items', 'project_phases']) expect(p.s.db.all(`SELECT 1 AS x FROM ${t}`), t).toEqual([]);
      expect(verifyEventChain(p.s.db)).toMatchObject({ altered: 0, unchained: 0 });
      p.changes.tidy(cle, { deposited: 1e6, others: [{ deviceId: q.deviceId, received: q.changes.received()[cle]!, made: p.changes.received()[cle]![q.deviceId] ?? 0 }] });
      expect(traces(p, 'Secret-Gamma')).toEqual([]);
    }
  });
});

describe('ce que l’équipe refuse', () => {
  it('ici : rien n’est enregistré', async () => {
    const { postes: [a], projet, fiche } = await partage('Ana', 'Bao');
    a!.changes.useLaw(regles((lot) => (lot.rows.some((r) => r.table === 'items') ? 'lecture' : null)));
    const avant = a!.s.db.all('SELECT * FROM team_ops');
    await expect(modifier(a!, fiche, { title: 'Interdit' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(creer(a!, projet, 'Interdit')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(traces(a!, 'Interdit')).toEqual([]);
    expect(a!.s.db.all('SELECT * FROM team_ops')).toEqual(avant);
  });

  it('reçu : l’état ne bouge pas, et le lot revient si un acte de l’équipe change le verdict', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    let ouvert = false;
    const law: TeamLaw = {
      judge: (lot) => (lot.deviceId === b!.deviceId && lot.scope.kind === 'project' && !ouvert ? 'lecture' : null),
      isOut: () => false,
      reopened: (lot) => {
        ouvert = lot.acts.length > 0;
        return [{ scope: teamScopeKey(scope), deviceId: b!.deviceId, from: 1 }];
      },
    };
    a!.changes.useLaw(law);
    await modifier(b!, fiche, { title: 'Titre de Bao' });
    echanger([a!, b!]);
    expect(refus(a!)).toEqual(['rights:lecture']);
    expect(lire(a!, fiche).title).toBe('Écrire le cahier des charges');
    a!.changes.act([{ kind: 'project-share', project: scope } as never]);
    expect(refus(a!)).toEqual([]);
    expect(lire(a!, fiche).title).toBe('Titre de Bao');
    memeEtat([a!, b!], scope);
  });

  it('un lot daté avant ce qu’il cite, ou mal formé, compte comme reçu sans rien changer ; les suivants passent', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(b!, fiche, { title: 'Un' });
    await modifier(b!, fiche, { title: 'Deux' });
    await modifier(b!, fiche, { title: 'Trois' });
    const [un, deux, trois] = b!.envoyer() as [Envoi, Envoi, Envoi];
    const avant = { ...parseHlc(un.header.stamp), wall: 1 };
    const inconnue: TeamCell = { column: 'inventee', value: 'x' };
    a!.recevoir([{ ...un, header: { ...un.header, stamp: formatHlc(avant) } }, { ...deux, op: { ...deux.op, rows: deux.op.rows.map((r) => ({ ...r, cells: [...r.cells, inconnue] })) } }]);
    expect(refus(a!).sort()).toEqual(['dated', 'malformed']);
    expect(lire(a!, fiche).title).toBe('Écrire le cahier des charges');
    a!.recevoir([trois]);
    expect(lire(a!, fiche).title).toBe('Trois');
  });
});

describe('ce qui attend', () => {
  it('une version plus récente, une horloge en avance, un texte long pas encore là', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(b!, fiche, { title: 'Un' });
    const [un] = b!.envoyer() as [Envoi];
    const plusRecent = structuredClone(un);
    plusRecent.op.schema = 'f'.repeat(64);
    plusRecent.op.rows[0]!.cells.push({ column: 'nouvelle_colonne', value: 1 });
    a!.recevoir([plusRecent]);
    expect(attentes(a!)).toEqual(['version']);
    a!.s.db.run("DELETE FROM team_ops WHERE state = 'waiting'");

    const stamp = parseHlc(un.header.stamp);
    a!.recevoir([{ ...un, header: { ...un.header, stamp: formatHlc({ ...stamp, wall: stamp.wall + 3_600_000_000 }) } }]);
    expect(attentes(a!)).toEqual(['clock']);
    a!.s.db.run("DELETE FROM team_ops WHERE state = 'waiting'");

    const long = 'é'.repeat(TEAM_LIMITS.cellChars + 10);
    await b!.app.call('items.update', { id: fiche, rev: lire(b!, fiche).rev, title: 'Deux' });
    const [deux] = b!.envoyer() as [Envoi];
    const { createHash } = await import('node:crypto');
    const large = createHash('sha256').update(long).digest('hex');
    const lourd = structuredClone(deux);
    lourd.op.rows.find((r) => r.table === 'items')!.cells = [{ column: 'title', large }];
    lourd.op.files = [{ sha256: large, size: Buffer.byteLength(long) }];
    a!.recevoir([un, lourd]);
    expect(attentes(a!)).toEqual(['text']);
    expect(a!.changes.missingTexts()).toEqual([{ scope: expect.any(String), sha256: large }]);
    expect(lire(a!, fiche).title).toBe('Un');
    a!.changes.putText(long);
    while (a!.changes.advance());
    expect(lire(a!, fiche).title).toBe(long);
  });

  it('deux versions sous le même numéro : celle que l’équipe garde remplace l’autre', async () => {
    const { postes: [a, b, c], scope, fiche } = await partage('Ana', 'Bao', 'Cleo');
    await modifier(b!, fiche, { title: 'Version gardée' });
    const [bonne] = b!.envoyer() as [Envoi];
    const autre = structuredClone(bonne);
    (autre.op.rows.find((r) => r.table === 'items')!.cells.find((x) => x.column === 'title') as { value: string }).value = 'Version perdue';
    autre.sha256 = 'a'.repeat(64);
    a!.recevoir([autre]);
    c!.recevoir([bonne]);
    expect(lire(a!, fiche).title).toBe('Version perdue');
    expect(a!.changes.receive(bonne)).toBe('forked');
    // Cleo cite la bonne : son lot attend chez Ana, qui tient l'autre.
    await modifier(c!, fiche, { fields: { description: 'Après' } });
    const suite = c!.envoyer();
    a!.recevoir(suite);
    expect(attentes(a!)).toEqual(['fork']);
    a!.changes.forgetAfter(teamScopeKey(scope), b!.deviceId, bonne.header.seq - 1);
    expect(lire(a!, fiche).title).toBe('Écrire le cahier des charges');
    a!.recevoir([bonne]);
    b!.recevoir(suite);
    memeEtat([a!, b!, c!], scope);
    expect(lire(a!, fiche)).toMatchObject({ title: 'Version gardée', fields: { description: 'Après' } });
  });
});

describe('le relevé suit les transactions', () => {
  it('une annulation, un lot abandonné ou une lecture n’écrivent rien ; un lot validé ne fait qu’un geste', async () => {
    const { postes: [a], fiche } = await partage('Ana', 'Bao');
    const { s } = a!;
    const nombre = (): number => s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_ops')!.n;
    const depart = nombre();
    expect(() => s.tx(() => { s.db.run("UPDATE items SET title = 'Perdu' WHERE id = ?", fiche); throw new Error('panne'); })).toThrow('panne');
    s.beginBatch();
    s.tx(() => s.db.run("UPDATE items SET title = 'Perdu' WHERE id = ?", fiche));
    s.abortBatch();
    s.tx(() => s.db.all('SELECT * FROM items'));
    // Changé puis remis : aucun effet net.
    s.tx(() => { s.db.run("UPDATE items SET title = 'Autre' WHERE id = ?", fiche); s.db.run("UPDATE items SET title = 'Écrire le cahier des charges' WHERE id = ?", fiche); });
    expect(nombre()).toBe(depart);
    s.beginBatch();
    s.tx(() => s.db.run("UPDATE items SET title = 'Un' WHERE id = ?", fiche));
    s.tx(() => s.db.run("UPDATE items SET title = 'Deux' WHERE id = ?", fiche));
    s.commitBatch();
    expect(nombre()).toBe(depart + 1);
  });

  it('une panne pendant la réception : tout se rejoue sans double', async () => {
    const { postes: [a, b], scope, fiche } = await partage('Ana', 'Bao');
    await modifier(b!, fiche, { title: 'Un' });
    const lots = b!.envoyer();
    for (const l of lots) a!.changes.receive(l);
    a!.changes.useLaw(regles(() => { throw new Error('panne'); }));
    expect(() => a!.changes.advance()).toThrow('panne');
    expect(lire(a!, fiche).title).toBe('Écrire le cahier des charges');
    a!.changes.useLaw(regles());
    a!.recevoir(lots);
    expect(lire(a!, fiche).title).toBe('Un');
    // Reçu n'est pas saisi ici : rien ne repart.
    expect(a!.envoyer()).toEqual([]);
    memeEtat([a!, b!], scope);
  });

  it('un gros premier partage part en plusieurs morceaux et arrive entier', async () => {
    const [a, b] = await postes('Ana', 'Bao');
    const projet = (await a!.app.call('projects.create', { name: 'Grand projet', code: 'GRAND', methodKey: 'builtin.simple' })).id;
    await creer(a!, projet, 'Modèle');
    a!.s.tx(() => {
      const modele = a!.s.db.get<Record<string, unknown>>('SELECT * FROM items WHERE project_id = ?', projet)!;
      const colonnes = Object.keys(modele);
      for (let i = 0; i < 60; i++) {
        const r = { ...modele, id: newId(), ref: `ACT-${1000 + i}`, seq: 1000 + i, fields: JSON.stringify({ description: `${i} `.padEnd(200_000, 'x') }) };
        a!.s.db.run(`INSERT INTO items (${colonnes.join(', ')}) VALUES (${colonnes.map(() => '?').join(', ')})`, ...colonnes.map((c) => (r as Record<string, unknown>)[c] as string));
      }
    });
    const scope = a!.changes.shareProject(projet);
    b!.changes.follow(scope);
    const lots = a!.envoyer();
    expect(lots.filter((l) => l.header.scope.kind === 'project').length).toBeGreaterThan(1);
    // Il manque un morceau : rien ne se montre à moitié.
    b!.recevoir(lots.slice(0, -1));
    expect(b!.s.db.all('SELECT 1 AS x FROM items')).toEqual([]);
    b!.recevoir(lots.slice(-1));
    memeEtat([a!, b!], scope);
  }, 60_000);
});

describe('ce que l’équipe a en commun', () => {
  it('les jours de travail et une méthode faite ici arrivent chez les autres', async () => {
    const [a, b] = await postes('Ana', 'Bao');
    const jours = (closed: string): unknown => ({ rhythm: null, closed: [{ from: closed, to: closed, part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await a!.app.call('workcal.setTeam', jours('2027-05-07') as never);
    a!.changes.shareTeamData();
    const brouillon = await a!.app.call('methods.createDraft', { from: { key: 'builtin.simple', version: a!.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.simple' ORDER BY rowid DESC LIMIT 1")!.version }, key: 'essai.equipe', name: 'Méthode d’essai' });
    const methode = (): unknown => b!.s.db.get("SELECT status FROM method_versions WHERE method_key = 'essai.equipe'");
    echanger([a!, b!]);
    // Un brouillon reste chez son auteur jusqu'à sa publication.
    expect(methode()).toBeUndefined();
    await a!.app.call('methods.publish', { key: brouillon.key, version: brouillon.version });
    echanger([a!, b!]);
    expect(methode()).toEqual({ status: 'published' });
    memeEtat([a!, b!], { kind: 'team' });
    await b!.app.call('workcal.setTeam', jours('2027-05-14') as never);
    echanger([a!, b!]);
    memeEtat([a!, b!], { kind: 'team' });
  });

  it('un projet ne se partage qu’une fois, et ne remplace jamais une copie déjà là', async () => {
    const { postes: [a], projet } = await partage('Ana', 'Bao');
    expect(() => a!.changes.shareProject(projet)).toThrow(/déjà partagé/);
    const [c] = await postes('Cleo');
    await c!.app.call('projects.create', { name: 'Autre', code: 'AUTRE', methodKey: 'builtin.simple' });
    const { id } = c!.s.db.get<{ id: string }>('SELECT id FROM projects')!;
    expect(() => c!.changes.follow({ kind: 'project', id, by: a!.deviceId })).toThrow(/existe déjà/);
  });
});
