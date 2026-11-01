/**
 * F1A étape 3 (UC-42 partiel ; SEC-REPLAY-NOYAU, SEC-REPLAY-IDENTIFIANTS, SEC-OUVERTURE-PROGRAMMES) — vérification d'un fichier
 * du projet reçu. Deux familles fabriquées à partir d'un vrai fichier : (A) abîmés (intégrité), (B) bien formés mais forgés,
 * longueur et code de contrôle recalculés pour passer l'intégrité — c'est ici que se joue la sécurité. Chaque refus : phrase
 * française sans valeur du fichier, rien d'écrit chez le receveur, l'autre projet du receveur intact, aucun temporaire.
 */
import { copyFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import type { SecretStore } from '../../src/backend/app/secrets';
import { verifyProjectFile } from '../../src/backend/modules/projectfile/verify';
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { HOSTILE_CANARY, resignHeader, judgeOf, cell, forge, forgeText, hostileKit, joinFile, poste, setCell, spaceFingerprint, splitFile, table, type Kit, type Seed, type TestEnv } from './f1a-montage';

const CANARY = HOSTILE_CANARY;
let env: TestEnv;
let a: BackendApp;
let b: BackendApp;
let bSecrets: SecretStore;
let aSecrets: SecretStore;
/** En-tête écrit à la main puis resigné par Paul (reconnu de Marie) : le fichier forgé reste signé, seule l'assertion d'origine est jugée. */
const signedLine = (h: object): Buffer => Buffer.from(JSON.stringify(resignHeader(h as Record<string, any>, aSecrets)));
let seed: Seed;
let good: Buffer;
let goodPath: string;
let bOther: { projectId: string; itemId: string };
let refused: Kit['refused'];
let put: Kit['put'];
let history: Kit['history'];
let inspectOk: Kit['inspectOk'];
const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

beforeAll(async () => {
  const k = await hostileKit();
  ({ env, a, b, seed, good, goodPath, bOther, refused, put, history, inspectOk } = k);
  bSecrets = k.bSecrets;
  aSecrets = k.aSecrets;
}, 180_000);
afterAll(() => env?.cleanup());

describe('F1A — un fichier intact est accepté', () => {
  it('aperçu complet : projet, auteurs, comptages, méthode, fichiers, relation « absent », aucun obstacle', async () => {
    const r = await inspectOk(goodPath);
    expect(r.project).toMatchObject({ name: 'Déménagement', code: 'DEM' });
    expect(r.relation).toBe('absent');
    expect(r.blockers).toEqual([]);
    expect(r.canApply).toBe(true);
    expect(r.documentsFolderSet).toBe(true);
    expect(r.authors[0]).toMatchObject({ name: 'Paul' });
    expect(r.method).toMatchObject({ key: 'exemple.demenagement', version: '1.0.0', status: 'present' });
    expect(typeof r.method.name).toBe('string'); // F2 : nom français de la méthode, ajout additif de l'aperçu
    expect(r.bodySha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.deletedItems).toBe(1);
    expect(r.warnings.join(' ')).toMatch(/1 élément supprimé voyage avec le projet/);
    expect(r.files.map((f: any) => f.state)).toEqual(['missing', 'missing', 'missing']);
    expect(r.counts.items).toBeGreaterThan(5);
  });
});

describe('F1A — famille A : fichiers abîmés', () => {
  const eol = (): number => good.indexOf(10);
  it('un octet changé dans le corps', async () => {
    const copy = Buffer.from(good);
    copy[eol() + 20] = copy[eol() + 20] === 65 ? 66 : 65;
    await refused(put(copy), 'altered');
  });
  it('un octet ajouté', async () => {
    await refused(put(Buffer.concat([good, Buffer.from('x')])), 'altered');
  });
  it('un octet retiré à la fin', async () => {
    await refused(put(good.subarray(0, good.length - 1)), ['truncated', 'altered']);
  });
  it('coupé au milieu du corps', async () => {
    await refused(put(good.subarray(0, eol() + 1 + Math.floor((good.length - eol()) / 2))), 'truncated');
  });
  it('coupé juste après l’en-tête', async () => {
    await refused(put(good.subarray(0, eol() + 1)), 'truncated');
    await refused(put(good.subarray(0, eol())), 'truncated');
  });
  it('en-tête seul sans fin de ligne, vide, géant, binaire, BOM, CRLF, autre format', async () => {
    await refused(put(Buffer.alloc(0)), 'not_project_file');
    await refused(put(Buffer.alloc(PROJECT_FILE_LIMITS.headerBytes + 10, 32)), 'not_project_file');
    await refused(put(Buffer.from([0, 1, 2, 255, 254, 253, 10, 9, 9])), 'not_project_file');
    await refused(put(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), good])), 'not_project_file');
    const crlf = Buffer.concat([good.subarray(0, eol()), Buffer.from('\r\n'), good.subarray(eol() + 1)]);
    await refused(put(crlf), 'not_project_file');
    await refused(put(Buffer.from('{"format":"project-os/export","formatVersion":1}\n{}')), 'not_project_file');
    await refused(put(Buffer.from('Ceci est un texte quelconque.\n')), 'not_project_file');
  });
  it('corps qui n’est pas du JSON, longueur et code de contrôle cohérents', async () => {
    const { header } = splitFile(good);
    await refused(put(joinFile(header, 'pas du json')), 'hostile');
  });
  it('longueur ou code de contrôle annoncés discordants : le fichier entier est refusé', async () => {
    const { header, bodyText } = splitFile(good);
    const bytes = Buffer.from(bodyText, 'utf8');
    await refused(put(Buffer.concat([signedLine({ ...header, body: { ...header.body, bytes: bytes.length + 5 } }), Buffer.from('\n'), bytes])), ['truncated', 'altered']);
    await refused(put(Buffer.concat([signedLine({ ...header, body: { ...header.body, bytes: bytes.length - 5 } }), Buffer.from('\n'), bytes])), 'altered');
    await refused(put(Buffer.concat([signedLine({ ...header, body: { ...header.body, sha256: 'a'.repeat(64) } }), Buffer.from('\n'), bytes])), 'altered');
  });
  it('en-tête qui ment sur le corps (comptage, tête, projet) : refusé', async () => {
    const { header, bodyText } = splitFile(good);
    for (const lie of [
      { counts: { ...header.counts, items: header.counts.items + 1 } },
      { history: { ...header.history, events: header.history.events + 1 } },
      { project: { ...header.project, name: 'Autre nom' } },
    ])
      await refused(put(joinFile({ ...header, ...lie }, bodyText)), 'altered');
  });
  it('un format plus récent', async () => {
    const { header, bodyText } = splitFile(good);
    await refused(put(joinFile({ ...header, formatVersion: 3 }, bodyText)), 'too_new');
  });
});

describe('F1A — source du fichier', () => {
  it('fichier inexistant, dossier, lien symbolique', async () => {
    await refused(join(env.root, 'recus', 'absent.posprojet'), 'unreadable_source');
    await refused(join(env.root, 'recus'), 'unreadable_source');
    const link = join(env.root, 'recus', 'lien.posprojet');
    try {
      symlinkSync(goodPath, link);
    } catch {
      return;
    }
    await refused(link, 'unreadable_source');
  });
  it('fichier plus grand que la borne : refusé avant lecture (borne injectée)', async () => {
    await expect(readProjectFile(goodPath, judgeOf({ app: b, secrets: bSecrets }), { fileBytes: 1000 })).rejects.toMatchObject({ details: { reason: 'too_big' } });
  });
  it('fichier qui change pendant la lecture', async () => {
    const path = put(Buffer.from(good), 'bouge.posprojet');
    await expect(readProjectFile(path, judgeOf({ app: b, secrets: bSecrets }), PROJECT_FILE_LIMITS, { afterBlock: () => writeFileSync(path, Buffer.concat([good, Buffer.from(' ')])) })).rejects.toMatchObject({ details: { reason: 'unreadable_source' } });
  });
});

describe('F1A — famille B : bien formés mais forgés', () => {
  it('migrations inconnues ou manquantes', async () => {
    await refused(put(forge(good, (_b, h) => h.schema.migrations.push('core.9999_futur'))), 'schema_differs');
    await refused(put(forge(good, (_b, h) => h.schema.migrations.pop())), 'schema_differs');
    await refused(put(forge(good, (_b, h) => h.schema.migrations.splice(0, 1, 'core.9998_autre'))), 'schema_differs');
  });
  it.each(['access_accounts', 'actors', 'sqlite_master', 'x" WHERE 1=1;--'])('table inconnue ou du poste « %s »', async (name) => {
    // Un nom qui n'est pas un nom de table est refusé dès l'en-tête (comptages) : ce n'est pas un fichier du projet.
    await refused(put(forge(good, (body) => body.tables.push({ name, columns: ['id'], rows: [[CANARY]] }))), ['hostile', 'not_project_file']);
  });
  it('colonne inconnue, colonne manquante, table manquante', async () => {
    await refused(put(forge(good, (body) => { const t = table(body, 'items'); t.columns.push('surprise'); t.rows.forEach((r) => r.push(CANARY)); })), 'schema_differs');
    await refused(put(forge(good, (body) => { const t = table(body, 'items'); const i = t.columns.indexOf('title'); t.columns.splice(i, 1); t.rows.forEach((r) => r.splice(i, 1)); })), 'schema_differs');
    await refused(put(forge(good, (body) => { body.tables = body.tables.filter((t: any) => t.name !== 'labels'); })), 'schema_differs');
  });
  it('type faux, valeur non scalaire, booléen', async () => {
    for (const bad of [true, { a: 1 }, [1]])
      await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', bad))), 'hostile');
  });
  it('clés __proto__ et constructor dans la méthode', async () => {
    await refused(put(forgeText(good, (t) => t.replace('"method":{', '"method":{"__proto__":{"x":1},'))), 'hostile');
    await refused(put(forgeText(good, (t) => t.replace('"method":{', '"method":{"constructor":{"x":1},'))), 'hostile');
  });
  it('caractère nul et moitié de paire UTF-16', async () => {
    await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', `a\u0000${CANARY}`))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', `a\ud800${CANARY}`))), 'hostile');
  });
  it('bornes dépassées : lignes d’une table, colonnes, chaîne', async () => {
    await refused(put(forge(good, (body) => { const t = table(body, 'labels'); const row = t.rows[0]!; while (t.rows.length <= PROJECT_FILE_LIMITS.rowsPerTable) t.rows.push([...row]); })), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', 'x'.repeat(PROJECT_FILE_LIMITS.stringChars + 1)))), 'hostile');
  }, 60_000);
  it('JSON invalide dans items.fields, events.changes, projects.fields', async () => {
    await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'fields', `{${CANARY}`))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'events'), 0, 'changes', `{${CANARY}`))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'projects'), 0, 'fields', `[${CANARY}`))), 'hostile');
  });
  it('définition de méthode invalide, ou dont la clé diffère de celle du projet', async () => {
    await refused(put(forge(good, (body) => { body.method.objectTypes = 'faux'; })), 'hostile');
    await refused(put(forge(good, (body) => { body.method.key = 'exemple.autre'; })), 'hostile');
  });
  it('contrainte de la base non respectée (NOT NULL, unicité) ', async () => {
    await refused(put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', null))), 'hostile');
    await refused(put(forge(good, (body) => { const t = table(body, 'items'); setCell(t, 1, 'ref', cell(t, 0, 'ref')); })), 'hostile');
    await refused(put(forge(good, (body, h) => { const t = table(body, 'projects'); setCell(t, 0, 'status', 'inconnu'); h.project.status = 'inconnu'; })), 'hostile');
  });
  it('en-tête qui annonce la taille maximale alors que le fichier est bien plus court : incomplet', async () => {
    const { header, bodyText } = splitFile(good);
    const bytes = Buffer.from(bodyText, 'utf8');
    await refused(put(Buffer.concat([signedLine({ ...header, body: { bytes: PROJECT_FILE_LIMITS.fileBytes, sha256: header.body.sha256 } }), Buffer.from('\n'), bytes])), 'truncated');
  });
});

describe('F1A — obstacles : valide mais non applicable ici', () => {
  it('méthode du même nom et de la même version mais de contenu différent : method_conflict', async () => {
    const r = await inspectOk(put(forge(good, (body) => { body.method.name = 'Autre nom de méthode'; })));
    expect(r.blockers.map((x: any) => x.reason)).toEqual(['method_conflict']);
    expect(r.canApply).toBe(false);
  });
  it('méthode fournie « builtin.* » inconnue du receveur, méthode « pret.* » absente de la bibliothèque : method_unavailable', async () => {
    for (const key of ['builtin.inconnue', 'pret.inexistante']) {
      const r = await inspectOk(put(forge(good, (body, h) => { body.method.key = key; h.project.methodKey = key; setCell(table(body, 'projects'), 0, 'method_key', key); })));
      expect(r.blockers.map((x: any) => x.reason)).toContain('method_unavailable');
      expect(r.blockers.find((x: any) => x.reason === 'method_unavailable').message).toMatch(/Project OS/);
    }
  });
  it('code de projet pris par un autre projet du receveur : code_taken', async () => {
    const r = await inspectOk(put(forge(good, (body, h) => { h.project.code = 'MAR'; setCell(table(body, 'projects'), 0, 'code', 'MAR'); })));
    expect(r.blockers.map((x: any) => x.reason)).toEqual(['code_taken']);
  });
  it('documents sans Dossier des documents réglé sur ce poste : documents_folder_required', async () => {
    const lea = (await poste(env, 'Léa')).app;
    await call(lea, 'projectfile.recognize', { filePath: goodPath, name: 'Paul' });
    const r = await call(lea, 'projectfile.inspect', { filePath: goodPath });
    expect(r.documentsFolderSet).toBe(false);
    expect(r.blockers.map((x: any) => x.reason)).toContain('documents_folder_required');
    expect(r.canApply).toBe(false);
  });
  it('projet déjà présent : already_present, avec la relation des historiques (identique, plus récent, copie locale plus récente, divergent)', async () => {
    const inspectA = (path: string) => call(a, 'projectfile.inspect', { filePath: path });
    const same = await inspectA(goodPath);
    expect(same.relation).toBe('identical');
    expect(same.blockers.map((x: any) => x.reason)).toContain('already_present');
    const extra = (body: any) => {
      const t = table(body, 'events');
      const row = [...t.rows[t.rows.length - 1]!];
      setCell({ columns: t.columns, rows: [row] }, 0, 'id', '01a00000-0000-7000-8000-00000000f001');
      t.rows.push(row);
    };
    expect((await inspectA(put(forge(good, extra)))).relation).toBe('file-newer');
    expect((await inspectA(put(forge(good, (body) => { table(body, 'events').rows.pop(); })))).relation).toBe('local-newer');
    expect((await inspectA(put(forge(good, (body) => { table(body, 'events').rows.pop(); extra(body); })))).relation).toBe('diverged');
  });
  it('actions faites sous le profil du receveur avec un autre nom, et auteurs de même nom : signalés sans refus', async () => {
    const mine = b.profile();
    const r = await inspectOk(put(forge(good, (body) => { const t = table(body, 'events'); setCell(t, 0, 'actor_id', mine.id); setCell(t, 0, 'actor_name', 'Quelqu’un d’autre'); })));
    expect(r.homonyms.join(' ')).toMatch(/votre profil sous un autre nom/);
    const same = await inspectOk(put(forge(good, (body) => { const t = table(body, 'events'); for (let i = 0; i < t.rows.length; i++) { setCell(t, i, 'actor_name', 'Marie'); } })));
    expect(same.homonyms.join(' ')).toMatch(/même nom que le vôtre \(« Marie »\)/);
    expect(same.blockers.map((x: any) => x.reason)).not.toContain('hostile');
  });
  it('espace d’équipe : aucune application, aucun aperçu', async () => {
    const x = (await poste(env, 'Camille')).app;
    await x.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const e = await call(x, 'projectfile.inspect', { filePath: goodPath }).then(() => null, (y) => y);
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.details.reason).toBe('team_space');
  });
});

describe('F1A — la base de contrôle est libérée et le fichier lu n’est jamais modifié', () => {
  it('lecture répétée : même résultat, fichier intact', async () => {
    const before = (await import('node:fs')).readFileSync(goodPath);
    const r1 = await inspectOk(goodPath);
    const r2 = await inspectOk(goodPath);
    expect(r1).toEqual(r2);
    expect((await import('node:fs')).readFileSync(goodPath).equals(before)).toBe(true);
    copyFileSync(goodPath, join(env.root, 'recus', 'copie.posprojet'));
  });
  it('verifyProjectFile ne touche pas l’espace (empreinte avant et après)', async () => {
    const s = b.requireSession();
    const before = spaceFingerprint(s.db);
    const read = await readProjectFile(goodPath, judgeOf({ app: b, secrets: bSecrets }));
    await verifyProjectFile({ session: s, modules: b.modules, profile: b.profile(), path: goodPath, read });
    expect(spaceFingerprint(s.db)).toBe(before);
  });
});
