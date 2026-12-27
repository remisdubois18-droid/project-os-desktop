/**
 * D-532, D-542 : un membre dont le logiciel a été modifié envoie des lots bien signés dont les valeurs n'ont pas de sens. Elles ne ferment ni
 * l'Espace de travail, ni le projet, ni la fiche d'un autre, et tous les ordinateurs montrent la même chose.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TEAM_LIMITS, teamScopeKey, type TeamAccess, type TeamAct, type TeamDevice, type TeamProjectScope, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { TEAM_RUBRICS, type TeamProfileCells } from '../../src/core/team/profiles';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { sha256 } from '../../src/backend/util/hash';
import { surveyDefinition } from '../../src/core/contracts/api/surveys';
import { fromTemplate } from '../../src/core/surveys';
import { creer, echanger, fermerPostes, lire, memeEtat, modifier, postes, regles, suivre, type Envoi, type Poste } from '../helpers/postes';
import { teamsDocx } from '../helpers/teams-docx';

afterEach(fermerPostes);
type V = string | number | null;
const stateOf = (ops: readonly TeamActOp[]): TeamState => new TeamState(ops, { teamId: 't', root: ops.find((o) => o.acts[0]?.kind === 'open')!.sha256 }, { device: () => true, seals: () => true });
const CLE = `${'A'.repeat(43)}=`;
const membre = (p: Poste): string => p.changes.register.writer()!.memberId;
const ordinateur = (p: Poste): TeamDevice => ({ id: p.deviceId, memberId: membre(p), label: p.nom, signKey: CLE, exchangeKey: CLE, proof: `${'A'.repeat(86)}==` });
const fiche = (p: Poste, admin: boolean) => ({ id: membre(p), name: p.nom, personId: null, admin });
const idDe = (p: Poste): string => `${newId().slice(0, 24)}${idMark(p.deviceId)}`;
const partout = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));
const quand = '2026-01-01T00:00:00.000Z';

async function equipe(cells: TeamProfileCells, methode: (p: Poste) => Promise<string> = () => Promise.resolve('builtin.simple')) {
  const liste = (await postes('Ana', 'Bao', 'Cleo')) as [Poste, Poste, Poste];
  const [a, b, c] = liste;
  for (const p of liste) {
    provideTeam(p.s, () => ({ state: stateOf(p.changes.teamOps()), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: p.deviceId, seq: (p.changes.received()[teamScopeKey(scope)]?.[p.deviceId] ?? 0) + 1, scope, teamSeen: p.changes.received().team! }) } as never));
    p.changes.useLaw(teamLawOf(p.s));
  }
  a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
  a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false) }, { kind: 'device-add', device: ordinateur(p) }]));
  const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: await methode(a) })).id;
  const premiere = await creer(a, projet, 'Écrire le cahier des charges');
  const scope = a.changes.shareProject(projet) as TeamProjectScope;
  const donner = (p: Poste, droits: TeamProfileCells): void => {
    const profileId = newId();
    const access: TeamAccess = { kind: 'profile', profileId };
    const recus = a.changes.heads(teamScopeKey(scope))[p.deviceId];
    a.changes.act([{ kind: 'profile-set', profile: { id: profileId, name: `Profil ${profileId}`, cells: droits }, cut: {} }, { kind: 'access-set', project: scope, memberId: membre(p), access, cut: { [teamScopeKey(scope)]: recus ? { [p.deviceId]: recus } : {} } }]);
  };
  donner(b, cells);
  donner(c, partout('edit'));
  suivre([b, c], scope);
  echanger(liste);
  return { a, b, c, liste, scope, projet, fiche: premiere.id, donner };
}
/** Raisons des refus, dans l'ordre des lots. */
const refus = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused' ORDER BY device_id, seq").map((r) => r.reason);

const ins = (table: string, key: (string | number)[], cells: Record<string, V>): TeamRow => ({ table, key, kind: 'insert', cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
const maj = (table: string, key: (string | number)[], cells: Record<string, V>): TeamRow => ({ ...ins(table, key, cells), kind: 'update' });
/** Toutes les colonnes échangées, avec ces valeurs. */
const plein = (p: Poste, table: string, v: Record<string, V>): TeamRow => {
  const t = p.changes.catalog.byName.get(table)!;
  return ins(table, t.key.map((k) => v[k] as string), Object.fromEntries(t.columns.map((c) => [c, v[c] ?? null])));
};
/** Client modifié : prend un vrai lot (ici sans aucun contrôle local) et en remplace les lignes. */
async function forger(p: Poste, projet: string, rows: TeamRow[]): Promise<Envoi> {
  p.changes.useLaw(regles());
  p.s.tx(() => p.s.db.run('INSERT INTO labels (id, project_id, name, color, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', idDe(p), projet, 'x', 'red', quand, p.nom, quand, p.nom));
  const [lot] = p.envoyer().filter((e) => e.header.scope.kind === 'project') as [Envoi];
  return { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
}
const colonnes = (p: Poste, table: string, where: string, ...v: V[]): Record<string, V> => p.s.db.get<Record<string, V>>(`SELECT * FROM ${table} WHERE ${where}`, ...v)!;

const miseDeCote = (p: Poste, table: string): unknown[] => p.s.db.all('SELECT reason, hidden FROM team_aside WHERE tbl = ?', table);
const rouvrir = async (p: Poste): Promise<void> => {
  const directory = p.s.info.directory;
  await p.app.call('workspace.close');
  await p.app.call('workspace.open', { directory, password: 'essai-chiffrement' });
};

type Champ = { key: string; label: string; type: string };
type Def = { key: string; version: string; objectTypes: { key: string; fields: Champ[] }[] };
/** La méthode simple, avec un champ de plus sur les actions. */
const avecChamp = (p: Poste, champ: string): Def => {
  const version = p.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.simple' AND status = 'published' ORDER BY rowid DESC LIMIT 1")!.version;
  const d = structuredClone(p.s.methods.definition('builtin.simple', version)) as unknown as Def;
  d.key = 'essai.commune';
  d.version = '1.0.0';
  d.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: champ, label: champ, type: 'text' });
  return d;
};

describe('chemin d’un fichier', () => {
  it('faux dans un modèle : la version ne se montre pas, l’Espace de travail se rouvre', async () => {
    const { a, b } = await equipe({ taches: 'edit' });
    b.changes.useLaw(regles());
    b.changes.forAdding(() => true);
    const t = idDe(b);
    b.s.tx(() => b.s.db.run("INSERT INTO document_templates (id, name, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, 'M', 'builtin.simple', 'document', 'docx', ?, 'Bao', ?, 'Bao')", t, quand, quand));
    // Un modèle part avec ce qui le cite (D-660).
    b.s.tx(() => b.s.db.run("INSERT INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by) VALUES ('builtin.simple', 'essai', ?, ?, 'Bao')", t, quand));
    const lot = b.envoyer().find((e) => e.header.scope.kind === 'team' && e.op.rows.some((r) => r.table === 'document_templates'))!;
    const version = (n: number, relative_path: string): TeamRow => plein(b, 'document_template_versions', { id: idDe(b), template_id: t, version: n, status: 'published', file_name: 'x.docx', relative_path, size: 1, sha256: 'a'.repeat(64), slots: '[]', problems: '[]', bindings: '[]', created_at: quand, created_by: 'Bao', published_at: quand, published_by: 'Bao', notices: '[]' });
    a.recevoir([{ ...lot, op: { ...lot.op, rows: [...lot.op.rows, version(1, '../../x.docx'), version(2, `files/documents/modeles/${t}/v2-x.docx`)] } }]);
    expect(a.s.db.all('SELECT version FROM document_template_versions WHERE template_id = ?', t)).toEqual([{ version: 2 }]);
    expect(miseDeCote(a, 'document_template_versions')).toEqual([{ reason: 'invalid', hidden: 1 }]);
    await rouvrir(a);
  }, 90_000);

  it('faux dans une version de document : même chose', async () => {
    const { a, b, projet, fiche: id0 } = await equipe({ documents: 'edit' });
    const id = idDe(b);
    const item = colonnes(a, 'items', 'id = ?', id0);
    a.recevoir([await forger(b, projet, [
      plein(b, 'items', { ...item, id, type_key: 'document', ref: 'D-1', seq: 1, title: 'Doc', created_by: 'Bao' }),
      plein(b, 'document_versions', { id: idDe(b), document_id: id, project_id: projet, version: 1, source: 'imported', file_name: 'v1-x.docx', relative_path: 'project-os.db', size: 1, sha256: 'a'.repeat(64), content_text: '', created_at: quand, created_by: 'Bao' }),
    ])]);
    expect(lire(a, id).title).toBe('Doc');
    expect(a.s.db.all('SELECT 1 AS x FROM document_versions')).toEqual([]);
    await rouvrir(a);
  }, 90_000);

  it('emprunté à une autre pièce, ou tiré d’un identifiant qui n’en est pas un : la pièce ne se montre pas', async () => {
    const { a, b, projet, fiche: id } = await equipe({ taches: 'edit' });
    const piece = (cle: string, relative_path: string): TeamRow => plein(b, 'card_files', { id: cle, item_id: id, project_id: projet, file_name: 'x.pdf', relative_path, sha256: 'a'.repeat(64), size: 1, added_at: quand, added_by: 'Bao' });
    const [juste, autre] = [idDe(b), idDe(b)];
    const faux = `../../../../../../../x/${idDe(b).slice(23)}`;
    a.recevoir([await forger(b, projet, [piece(juste, `files/cards/${id}/${juste}-x.pdf`), piece(autre, `files/cards/${id}/${juste}-x.pdf`)]), await forger(b, projet, [piece(faux, `files/cards/${id}/${faux}-x.pdf`)])]);
    expect(a.s.db.all('SELECT id FROM card_files')).toEqual([{ id: juste }]);
  }, 90_000);

  it('taille qu’aucun fichier n’a : la pièce ne se montre pas', async () => {
    const { a, b, projet, fiche: id } = await equipe({ taches: 'edit' });
    const piece = (cle: string, size: number): TeamRow => plein(b, 'card_files', { id: cle, item_id: id, project_id: projet, file_name: 'x.pdf', relative_path: `files/cards/${id}/${cle}-x.pdf`, sha256: 'a'.repeat(64), size, added_at: quand, added_by: 'Bao' });
    const juste = idDe(b);
    a.recevoir([await forger(b, projet, [piece(juste, 0), piece(idDe(b), -5), piece(idDe(b), 2.5)])]);
    expect(a.s.db.all('SELECT id FROM card_files')).toEqual([{ id: juste }]);
  }, 90_000);

  it('déjà dans la base, il ne ferme pas l’Espace de travail et n’empêche pas la sauvegarde', async () => {
    const { a, fiche: id, projet } = await equipe({});
    a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, project_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by) VALUES (?, ?, ?, 1, 'imported', 'v1-x.docx', '../../x.docx', 1, ?, '', ?, 'Bao')", newId(), id, projet, 'a'.repeat(64), quand));
    await rouvrir(a);
    expect((await a.app.call('items.list', { projectId: projet })).map((i) => i.id)).toContain(id);
    const racine = join(a.s.info.directory, '..');
    const archive = join(racine, 'copie.posbackup');
    await a.app.call('backup.create', { destination: archive, password: 'Mot-de-passe-solide-1' });
    await a.app.call('backup.restore', { path: archive, directory: join(racine, 'copie'), copy: {}, password: 'Mot-de-passe-solide-1' });
  }, 90_000);

  it('une copie de travail ne change pas de place : ni la clé de l’Espace de travail, ni un document privé ne partent', async () => {
    const { a, b, liste, projet } = await equipe({ documents: 'edit' });
    const dir = a.s.info.directory;
    const source = join(dir, '..', 'note.docx');
    writeFileSync(source, teamsDocx(['premier texte']));
    const doc = (await a.app.call('documents.importFile', { projectId: projet, typeKey: 'document', sourcePath: source, title: 'Note' } as never)) as { item: { id: string } };
    echanger(liste);
    const place = (): string => a.s.db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', doc.item.id)!.working_path;
    const avant = place();
    const prive = (await a.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'builtin.simple' })).id;
    writeFileSync(source, teamsDocx(['SECRET-PRIVE']));
    const secret = (await a.app.call('documents.importFile', { projectId: prive, typeKey: 'document', sourcePath: source, title: 'Secret' } as never)) as { item: { id: string } };
    const chemin = a.s.db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', secret.item.id)!.working_path;
    const cle = readdirSync(dir).find((f) => f === 'project-os-key.json')!;
    const contenu = readFileSync(join(dir, cle), 'utf8');
    for (const working_path of [chemin, cle]) a.recevoir([await forger(b, projet, [maj('document_details', [doc.item.id], { working_path })])]);
    expect(refus(a)).toEqual(['malformed', 'malformed']);
    expect(place()).toBe(avant);
    writeFileSync(source, teamsDocx(['second texte']));
    await a.app.call('documents.syncExternal', { projectId: projet } as never);
    await a.app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source } as never);
    expect(readFileSync(join(dir, cle), 'utf8')).toBe(contenu);
    expect(JSON.stringify(a.envoyer())).not.toContain('SECRET-PRIVE');
  }, 90_000);
});

describe('valeur illisible', () => {
  it('dans un champ : ce champ seul est mis de côté, le reste de la fiche et du projet se lit', async () => {
    const { a, b, c, projet, fiche: id, scope } = await equipe({ taches: 'edit' });
    await modifier(a, id, { fields: { description: 'Texte juste' } });
    echanger([a, b, c]);
    const lot = await forger(b, projet, [{ table: 'items', key: [id], kind: 'update', cells: [{ column: 'fields', key: 'description', value: '{"a":1}' }, { column: 'fields', key: 'inconnu', value: '"x"' }, { column: 'title', value: 'Titre de Bao' }] }]);
    for (const p of [a, c]) {
      p.recevoir([lot]);
      const [vue] = await p.app.call('items.list', { projectId: projet });
      expect(vue, p.nom).toMatchObject({ id, title: 'Titre de Bao' });
      expect(vue!.fields).not.toHaveProperty('inconnu');
      expect(vue!.fields).not.toHaveProperty('description');
      expect(await p.app.call('items.get', { id }), p.nom).toMatchObject({ title: 'Titre de Bao' });
      expect(miseDeCote(p, 'items')).toEqual([{ reason: 'invalid', hidden: 0 }]);
    }
    memeEtat([a, c], scope);
    // Réécrire le champ suffit : plus rien n'est de côté.
    await modifier(a, id, { fields: { description: 'Réécrit' } });
    c.recevoir(a.envoyer());
    expect(refus(c)).toEqual([]);
    expect(lire(c, id).fields).toMatchObject({ description: 'Réécrit' });
  }, 90_000);

  it('déjà dans la base, elle ne ferme que sa fiche', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const [{ id }, autre] = [await creer(a, projet, 'Abîmée'), await creer(a, projet, 'Autre')];
    a.s.tx(() => {
      a.s.db.run(`UPDATE items SET fields = '{"description":{"a":1}}' WHERE id = ?`, id);
    });
    const vues = await a.app.call('items.list', { projectId: projet });
    expect(vues.map((i) => i.id).sort()).toEqual([id, autre.id].sort());
    await expect(a.app.call('items.get', { id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    a.s.tx(() => void a.s.db.run("UPDATE items SET type_key = 'disparu' WHERE id = ?", id));
    expect((await a.app.call('items.list', { projectId: projet })).map((i) => i.id)).toEqual([autre.id]);
  }, 90_000);

  it('ailleurs que dans un champ : la fiche d’un autre garde ce qu’elle disait, et le reste du lot compte', async () => {
    const { a, b, c, projet, fiche: id, scope } = await equipe({ taches: 'edit' });
    const { origin } = colonnes(a, 'items', 'id = ?', id);
    const lots = [await forger(b, projet, [maj('items', [id], { origin: 'pas du JSON', title: 'Titre de Bao' })]), await forger(b, projet, [maj('items', [id], { origin: '{"kind":"inventé"}' })])];
    for (const p of [a, c]) {
      p.recevoir(lots);
      expect(colonnes(p, 'items', 'id = ?', id), p.nom).toMatchObject({ origin, title: 'Titre de Bao' });
      expect(miseDeCote(p, 'items')).toEqual([{ reason: 'invalid', hidden: 0 }]);
    }
    memeEtat([a, c], scope);
    await modifier(a, id, { title: 'Titre d’Ana' });
    c.recevoir(a.envoyer());
    expect(lire(c, id).title).toBe('Titre d’Ana');
  }, 90_000);
});

describe('méthode qui change', () => {
  it('une fiche d’un type retiré entre-temps est mise de côté chez tous, et revient avec le type', async () => {
    const { a, c, liste, projet, scope } = await equipe({ taches: 'edit' }, () => Promise.resolve('builtin.phases'));
    const suitMethode = (key: string, version: string): void => a.s.tx(() => void a.s.db.run('UPDATE projects SET method_key = ?, method_version = ? WHERE id = ?', key, version, projet));
    const avant = a.s.db.get<{ method_key: string; method_version: string }>('SELECT method_key, method_version FROM projects WHERE id = ?', projet)!;
    const { version } = a.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.simple' ORDER BY rowid ASC")!;
    suitMethode('builtin.simple', version);
    const livrable = await c.app.call('items.create', { projectId: projet, typeKey: 'livrable', title: 'Livrable de Cleo' });
    echanger(liste);
    expect(liste.flatMap(refus)).toEqual([]);
    for (const p of liste) {
      expect((await p.app.call('items.list', { projectId: projet })).map((i) => i.title), p.nom).toEqual(['Écrire le cahier des charges']);
      expect(miseDeCote(p, 'items')).toEqual([{ reason: 'invalid', hidden: 1 }]);
    }
    memeEtat(liste, scope);
    suitMethode(avant.method_key, avant.method_version);
    echanger(liste);
    for (const p of liste) expect(lire(p, livrable.id).title, p.nom).toBe('Livrable de Cleo');
    memeEtat(liste, scope);
  }, 90_000);
});

describe('numéro d’une fiche', () => {
  it('le plus grand possible est refusé ; après le plus grand permis, les fiches des autres passent encore', async () => {
    const { a, b, c, projet, fiche: id, scope } = await equipe({ taches: 'edit' });
    const item = colonnes(a, 'items', 'id = ?', id);
    const prefixe = String(item.ref).replace(/-\d+$/, '');
    const grande = (seq: number): TeamRow => plein(b, 'items', { ...item, id: idDe(b), ref: `${prefixe}-${seq}`, seq, title: `Grand ${seq}`, created_by: 'Bao' });
    const lots = [await forger(b, projet, [grande(4e15)]), await forger(b, projet, [grande(1.5e15)])];
    for (const p of [a, c]) p.recevoir(lots);
    for (const p of [a, c]) expect(refus(p)).toEqual(['malformed', 'malformed']);
    const permis = await forger(b, projet, [grande(1e15 + 2 * TEAM_LIMITS.rows)]);
    for (const p of [a, c]) p.recevoir([permis]);
    expect(a.s.db.get('SELECT 1 AS x FROM items WHERE seq > 1e15')).toBeDefined();
    const honnetes = [await creer(a, projet, 'Suite d’Ana'), await creer(a, projet, 'Encore')];
    c.recevoir(a.envoyer());
    honnetes.push(await creer(c, projet, 'Suite de Cleo'));
    a.recevoir(c.envoyer());
    for (const p of [a, c]) for (const h of honnetes) expect(lire(p, h.id).title, p.nom).toBe(h.title);
    memeEtat([a, c], scope);
  }, 90_000);
});

describe('nombre qui sert à donner le suivant', () => {
  it('rang d’un participant : les participants des autres passent encore', async () => {
    const { a, b, c, projet } = await equipe({ pilotage: 'edit', taches: 'edit', reunions: 'edit' });
    const reunion = (await a.app.call('items.create', { projectId: projet, typeKey: 'reunion', title: 'Point', fields: { date_reunion: '2026-12-24' } })).id;
    echanger([a, b, c]);
    const participant = (position: number): TeamRow => plein(b, 'meeting_participants', { id: idDe(b), meeting_id: reunion, name: `Rang ${position}`, position, attendance: 'unknown' });
    const deBao = [await forger(b, projet, [participant(Number.MAX_SAFE_INTEGER)]), await forger(b, projet, [participant(1e15)])];
    for (const p of [a, c]) p.recevoir(deBao);
    expect(refus(c)).toEqual(['malformed']);
    await c.app.call('meetings.addParticipant', { meetingId: reunion, name: 'Honnête' });
    a.recevoir(c.envoyer());
    expect(refus(a)).toEqual(['malformed']);
    expect(a.s.db.all('SELECT 1 AS x FROM meeting_participants')).toHaveLength(2);
  }, 90_000);

  it('numéro donné par qui a partagé le projet : les fiches des autres passent encore', async () => {
    const { a, b, c, projet, fiche: id } = await equipe({ taches: 'edit' });
    const item = colonnes(a, 'items', 'id = ?', id);
    const prefixe = String(item.ref).replace(/-\d+$/, '');
    const grande = await forger(a, projet, [plein(a, 'items', { ...item, id: idDe(a), ref: `${prefixe}-${1e15}`, seq: 1e15, title: 'Grand' })]);
    for (const p of [b, c]) p.recevoir([grande]);
    const suite = await creer(c, projet, 'Suite de Cleo');
    b.recevoir(c.envoyer());
    expect(lire(b, suite.id)).toMatchObject({ title: 'Suite de Cleo', ref: `${prefixe}-${1e15 + 1}` });
  }, 90_000);

  it('démesuré dans un projet qu’on partage de nouveau : le partage est refusé tout de suite, avec sa raison', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const { id } = await creer(a, projet, 'Grand');
    a.s.db.run("UPDATE items SET seq = 2000000000000000, ref = 'A-2000000000000000' WHERE id = ?", id);
    expect(() => a.changes.shareProject(projet)).toThrow('numéro démesuré');
    expect(a.changes.register.scopes().some((x) => x.project === projet)).toBe(false);
  }, 90_000);
});

describe('fiches aux très nombreuses valeurs inconnues', () => {
  it('les gestes suivants se reçoivent toujours vite', async () => {
    const { a, b, c, projet, fiche: id } = await equipe({ taches: 'edit' });
    const item = colonnes(a, 'items', 'id = ?', id);
    const fields = JSON.stringify(Object.fromEntries(Array.from({ length: 25_000 }, (_, n) => [n.toString(36).padStart(4, 'z'), 0])));
    a.recevoir([await forger(b, projet, Array.from({ length: 10 }, (_, i) => plein(b, 'items', { ...item, id: idDe(b), ref: `A-${i + 9}`, seq: i + 9, title: 'Lourde', created_by: 'Bao', fields })))]);
    expect(miseDeCote(a, 'items')).toHaveLength(10);
    await modifier(c, id, { title: 'Geste honnête' });
    const lots = c.envoyer();
    const debut = Date.now();
    a.recevoir(lots);
    expect(lire(a, id).title).toBe('Geste honnête');
    expect(Date.now() - debut).toBeLessThan(5_000);
  }, 90_000);
});

describe('même version de méthode publiée par deux membres', () => {
  it.each([true, false])('la fiche se lit avec tous ses champs, reçus en deux fois ou non (%s)', async (deux) => {
    const liste = (await postes('Ana', 'Bao', 'Cleo')) as [Poste, Poste, Poste];
    const [a, b, c] = liste;
    // Cleo publie d'abord, hors ligne ; Ana ensuite, et son projet s'en sert.
    c.changes.useLaw(regles());
    a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
    a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false) }, { kind: 'device-add', device: ordinateur(p) }]));
    suivre(liste, { kind: 'team' } as never);
    await c.app.call('methods.importDefinition', { definition: avecChamp(c, 'chez_cleo') } as never);
    const sienne = c.envoyer();
    await new Promise((r) => setTimeout(r, 20));
    await a.app.call('methods.importDefinition', { definition: avecChamp(a, 'chez_ana') } as never);
    const projet = (await a.app.call('projects.create', { name: 'P', methodKey: 'essai.commune', methodVersion: '1.0.0' } as never)).id;
    const f = (await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: 'F', fields: { chez_ana: 'valeur' } } as never)) as { id: string };
    const scope = a.changes.shareProject(projet) as TeamScope;
    suivre([b, c], scope);
    const deAna = a.envoyer();
    if (deux) {
      b.recevoir(deAna);
      expect(lire(b, f.id).title).toBe('F');
      b.recevoir(sienne);
    } else b.recevoir([...sienne, ...deAna]);
    expect(await b.app.call('items.get', { id: f.id })).toMatchObject({ title: 'F' });
    expect(JSON.stringify(b.s.methods.definition('essai.commune', '1.0.0'))).toContain('chez_cleo');
    // Le projet d'Ana suit la sienne, sous un autre nom court (`twin-methods.ts`).
    expect(lire(b, f.id).fields).toMatchObject({ chez_ana: 'valeur' });
    expect(miseDeCote(b, 'items')).toEqual([]);
  }, 90_000);
});

describe('sondage et référence de planning', () => {
  it.each([['layout', 'zzz'], ['layout', '[]'], ['questions', '[1,null]'], ['questions', '[{}]'], ['questions', '[{"field":{"key":"note","label":"Note","type":"number","min":0,"max":20000000},"display":"scale"}]']])('sondage, %s = %s : il garde ce qu’il disait', async (colonne, valeur) => {
    const { a, b, projet } = await equipe(partout('edit'));
    const s = (await a.app.call('survey.create', { projectId: projet, mode: 'named', questionnaire: fromTemplate('satisfaction') } as never)) as { id: string; rev: number };
    await a.app.call('survey.open', { id: s.id, rev: s.rev, definition: surveyDefinition(s as never) } as never);
    echanger([a, b]);
    a.recevoir([await forger(b, projet, [maj('survey_defs', [s.id], { [colonne]: valeur })])]);
    expect(miseDeCote(a, 'survey_defs')).toEqual([{ reason: 'invalid', hidden: 0 }]);
    for (const methode of ['survey.get', 'survey.results']) await expect(a.app.call(methode as never, { id: s.id } as never)).resolves.toBeTruthy();
  }, 90_000);

  it.each(['{"items":[null]}', '{"items":[],"milestones":1}', '{"items":[{"id":"x","ref":"A-1","typeKey":"action","title":"x","state":null,"start":null,"due":null}]}', '{"items":[{"id":"x","ref":"A-1","typeKey":"action","title":"x","state":null,"start":null,"due":"zzz","fields":{}}]}'])('référence %s : elle ne se montre pas, les autres se comparent', async (snapshot) => {
    const { a, b, projet } = await equipe({ pilotage: 'edit', taches: 'edit' });
    await a.app.call('baselines.capture', { projectId: projet, label: 'R1' } as never);
    echanger([a, b]);
    const r = colonnes(a, 'project_baselines', 'project_id = ?', projet);
    b.recevoir([await forger(a, projet, [plein(a, 'project_baselines', { ...r, id: idDe(a), number: 2, snapshot })])]);
    expect(await b.app.call('baselines.list', { projectId: projet } as never)).toHaveLength(1);
    await expect(b.app.call('baselines.compare', { projectId: projet, baselineId: r.id } as never)).resolves.toBeTruthy();
  }, 90_000);
});

describe('nom de fichier', () => {
  it('une marque de sens d’écriture dans le titre d’un document ne l’empêche pas d’arriver', async () => {
    const { a, b, liste, projet } = await equipe({ documents: 'edit' });
    const source = join(a.s.info.directory, '..', 'note.docx');
    writeFileSync(source, teamsDocx(['texte']));
    await a.app.call('documents.importFile', { projectId: projet, typeKey: 'document', sourcePath: source, title: 'Note \u200Ede mai' } as never);
    echanger(liste);
    expect(b.s.db.all('SELECT file_name FROM document_versions')).toHaveLength(1);
    expect(miseDeCote(b, 'document_versions')).toEqual([]);
  }, 90_000);

  it('document dont le fichier rangé porte encore une marque de sens d’écriture : il arrive', async () => {
    const [a, b] = (await postes('Ana', 'Bao')) as [Poste, Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const source = join(a.s.info.directory, '..', 'note.docx');
    writeFileSync(source, teamsDocx(['texte']));
    const doc = ((await a.app.call('documents.importFile', { projectId: projet, typeKey: 'document', sourcePath: source, title: 'Note' } as never)) as { item: { id: string } }).item.id;
    const v = colonnes(a, 'document_versions', 'document_id = ?', doc);
    const nom = 'v2-Note \u200Ede mai.docx';
    // Tel que l'écrivait la version d'avant.
    a.s.db.run(`INSERT INTO document_versions (${Object.keys(v).join(', ')}) VALUES (${Object.keys(v).map(() => '?').join(', ')})`, ...Object.values({ ...v, id: newId(), version: 2, file_name: nom, relative_path: `files/documents/${doc}/versions/${nom}` }));
    const scope = a.changes.shareProject(projet);
    suivre([b], scope);
    b.recevoir(a.envoyer());
    expect(refus(b)).toEqual([]);
    expect(b.s.db.all('SELECT version FROM document_versions ORDER BY version')).toEqual([{ version: 1 }, { version: 2 }]);
    memeEtat([a, b], scope);
  }, 90_000);
});

describe('changement de version de méthode avec une fiche abîmée', () => {
  it.each([['fields', '{"retire":"x","responsable":{"nom":"à garder"}}'], ['origin', '{"kind":"autre"}']])('%s : refusé, rien n’est perdu', async (colonne, valeur) => {
    const [a] = (await postes('Ana')) as [Poste];
    for (const definition of [avecChamp(a, 'retire'), { ...avecChamp(a, 'nouveau'), version: '1.1.0' }]) await a.app.call('methods.importDefinition', { definition } as never);
    const projet = (await a.app.call('projects.create', { name: 'P', methodKey: 'essai.commune', methodVersion: '1.0.0' } as never)).id;
    const f = (await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Abîmée', fields: { retire: 'x' } } as never)) as { id: string };
    a.s.db.run(`UPDATE items SET ${colonne} = ? WHERE id = ?`, valeur, f.id);
    await expect(a.app.call('projects.migrate', { id: projet, rev: a.s.projects.get(projet).rev, toVersion: '1.1.0', acceptDataLoss: true } as never)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(colonnes(a, 'items', 'id = ?', f.id)[colonne]).toBe(valeur);
    await expect(a.app.call('phases.overview', { projectId: projet } as never)).resolves.toBeTruthy();
  }, 90_000);
});

describe('version de méthode réécrite', () => {
  it('elle arrive après le projet et ses fiches : rien ne se montre avant, et les fiches se lisent selon elle ensuite', async () => {
    const [a, b] = (await postes('Ana', 'Bao')) as [Poste, Poste];
    a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
    suivre([a, b], { kind: 'team' } as never);
    b.recevoir(a.envoyer());
    for (const [version, champ] of [['1.0.0', 'un'], ['1.1.0', 'deux']] as const) await a.app.call('methods.importDefinition', { definition: { ...avecChamp(a, champ), version } } as never);
    const projet = (await a.app.call('projects.create', { name: 'P', methodKey: 'essai.commune', methodVersion: '1.0.0' } as never)).id;
    const f = (await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: 'F', fields: { un: 'x' } } as never)) as { id: string };
    const scope = a.changes.shareProject(projet);
    suivre([b], scope);
    const lots = a.envoyer();
    const [methodes, projets] = [lots.filter((e) => e.header.scope.kind === 'team'), lots.filter((e) => e.header.scope.kind === 'project')];
    expect([methodes.length > 0, projets.length > 0]).toEqual([true, true]);
    b.recevoir(projets);
    expect(b.s.db.all('SELECT 1 AS x FROM items')).toEqual([]);
    b.recevoir(methodes);
    expect((await b.app.call('items.get', { id: f.id })).fields).toMatchObject({ un: 'x' });
    memeEtat([a, b], scope);
    // Le projet passe à une version qui n'a pas ce champ, sans que la fiche soit écrite : elle se relit chez qui le reçoit.
    a.s.tx(() => void a.s.db.run("UPDATE projects SET method_version = '1.1.0' WHERE id = ?", projet));
    b.recevoir(a.envoyer());
    expect((await b.app.call('items.get', { id: f.id })).fields).not.toHaveProperty('un');
    expect(miseDeCote(b, 'items')).toEqual([{ reason: 'invalid', hidden: 0 }]);
  }, 90_000);

  it('un projet gardé pour soi, qui la suit, se lit encore', async () => {
    const liste = (await postes('Ana', 'Bao', 'Cleo')) as [Poste, Poste, Poste];
    const [a, b, c] = liste;
    c.changes.useLaw(regles());
    a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
    a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false) }, { kind: 'device-add', device: ordinateur(p) }]));
    suivre(liste, { kind: 'team' } as never);
    await c.app.call('methods.importDefinition', { definition: avecChamp(c, 'chez_cleo') } as never);
    const sienne = c.envoyer();
    await new Promise((r) => setTimeout(r, 20));
    await a.app.call('methods.importDefinition', { definition: avecChamp(a, 'chez_ana') } as never);
    const prive = (await a.app.call('projects.create', { name: 'Privé', methodKey: 'essai.commune', methodVersion: '1.0.0' } as never)).id;
    const f = (await a.app.call('items.create', { projectId: prive, typeKey: 'action', title: 'F', fields: { chez_ana: 'valeur' } } as never)) as { id: string };
    expect((await a.app.call('items.get', { id: f.id })).title).toBe('F');
    a.recevoir(sienne);
    expect((await a.app.call('items.get', { id: f.id })).title).toBe('F');
    // Le projet suit toujours la sienne, sous un autre nom court (`twin-methods.ts`).
    expect((await a.app.call('projects.get', { id: prive } as never)).project.methodKey).toMatch(/^essai\.commune_[0-9a-f]{8}$/);
    expect(miseDeCote(a, 'method_versions')).toEqual([]);
  }, 90_000);
});
