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

describe('chemin d’un fichier', () => {
  it('faux dans un modèle : la version ne se montre pas, l’Espace de travail se rouvre', async () => {
    const { a, b } = await equipe({ taches: 'edit' });
    b.changes.useLaw(regles());
    const t = idDe(b);
    b.s.tx(() => b.s.db.run("INSERT INTO document_templates (id, name, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, 'M', 'builtin.simple', 'document', 'docx', ?, 'Bao', ?, 'Bao')", t, quand, quand));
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

  it('déjà dans la base, il ne ferme pas l’Espace de travail et n’empêche pas la sauvegarde', async () => {
    const { a, fiche: id, projet } = await equipe({});
    a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, project_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by) VALUES (?, ?, ?, 1, 'imported', 'v1-x.docx', '../../x.docx', 1, ?, '', ?, 'Bao')", newId(), id, projet, 'a'.repeat(64), quand));
    await rouvrir(a);
    expect((await a.app.call('items.list', { projectId: projet })).map((i) => i.id)).toContain(id);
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
    const lots = [await forger(b, projet, [grande(4e15)]), await forger(b, projet, [grande(899_999_999)])];
    for (const p of [a, c]) p.recevoir(lots);
    for (const p of [a, c]) expect(refus(p)).toEqual(['malformed', 'malformed']);
    const permis = await forger(b, projet, [grande(1_000_000 + 2 * TEAM_LIMITS.rows)]);
    for (const p of [a, c]) p.recevoir([permis]);
    expect(a.s.db.get('SELECT 1 AS x FROM items WHERE seq > 1000000')).toBeDefined();
    const honnetes = [await creer(a, projet, 'Suite d’Ana'), await creer(a, projet, 'Encore')];
    c.recevoir(a.envoyer());
    honnetes.push(await creer(c, projet, 'Suite de Cleo'));
    a.recevoir(c.envoyer());
    for (const p of [a, c]) for (const h of honnetes) expect(lire(p, h.id).title, p.nom).toBe(h.title);
    memeEtat([a, c], scope);
  }, 90_000);
});
