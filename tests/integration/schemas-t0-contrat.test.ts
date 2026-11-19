/**
 * SCHEMAS T0 — contrat des documents : un schéma est un document du projet, chaque enregistrement fait une version.
 * Par l'API réelle : création (version 1), nouvelle version (`baseVersion` exigée), relecture, refus nommés en français,
 * aucune écriture après un refus, projet non modifiable, droits (équipe), libellés du Journal, texte de recherche.
 */
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { DIAGRAM_LIMITS, parseDiagramBytes } from '../../src/core/diagrams';
import { PROGRAM_EXTENSIONS } from '../../src/core/documents/program-files';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const create = (content: unknown, title = 'Carte du projet') => app.call('documents.createDiagram', { projectId, typeKey: 'document', title, content: content as never });
const counts = () => {
  const db = app.requireSession().db;
  return {
    items: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n),
    details: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_details')!.n),
    versions: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n),
  };
};
const refusal = async (call: Promise<unknown>): Promise<{ code: string; text: string }> => {
  try {
    await call;
  } catch (e) {
    const err = e as { code: string; message: string; details?: unknown };
    return { code: err.code, text: `${err.message} ${JSON.stringify(err.details ?? '')}` };
  }
  throw new Error('Un refus était attendu.');
};
const summaries = async () => (await app.call('history.list', { projectId, limit: 200 })).map((e) => (e.data as { summary?: string } | null)?.summary).filter(Boolean);

describe('SCHEMAS T0 — créer, enregistrer, relire', () => {
  it('création : document du type choisi, version 1, fichier .posschema validé, plan textuel rangé pour la recherche', async () => {
    const d = await create(sampleMindmap());
    expect(d.item.typeKey).toBe('document');
    expect(d.versions).toHaveLength(1);
    const v = d.versions[0]!;
    expect(v.version).toBe(1);
    expect(v.source).toBe('imported');
    expect(v.fileName.endsWith('.posschema')).toBe(true);
    expect(v.intact).toBe(true);
    expect(parseDiagramBytes(readFileSync(v.absolutePath))).toEqual(sampleMindmap());
    // Texte de recherche : le plan, sans identifiant ni titre de tâche.
    const text = app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE id = ?', v.id)!.content_text;
    expect(text).toContain('- Refonte du site');
    expect(text).toContain('    - Hébergement');
    expect(text).not.toContain('tache-secrete-0001');
    expect((await app.call('documents.search', { projectId, query: 'Hébergement' })).map((h) => h.document.item.id)).toEqual([d.item.id]);
    expect(await app.call('documents.search', { projectId, query: 'tache-secrete' })).toEqual([]);
    expect(await summaries()).toContain('Schéma créé');
  });

  it('relecture : même schéma, numéro de version, plan ; une version ancienne se relit par son identifiant', async () => {
    const d = await create(sampleMindmap());
    const read = await app.call('documents.readDiagram', { documentId: d.item.id });
    expect(read).toMatchObject({ documentId: d.item.id, version: 1, latestVersion: 1, title: 'Carte du projet' });
    expect(read.content).toEqual(sampleMindmap());
    expect(read.outline).toContain('- Contenus');
    const next = { ...sampleMindmap(), nodes: [...sampleMindmap().nodes, { id: 'n5', label: 'Calendrier', x: 260, y: 280, parent: 'n1' }] };
    const d2 = await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: next });
    expect(d2.versions.map((x) => x.version)).toEqual([1, 2]);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(next);
    const old = await app.call('documents.readDiagram', { documentId: d.item.id, versionId: d.versions[0]!.id });
    expect(old).toMatchObject({ version: 1, latestVersion: 2 });
    expect(old.content).toEqual(sampleMindmap());
    expect(await summaries()).toContain('Version 2 du schéma enregistrée');
  });

  it('une procédure se range et se relit de même', async () => {
    const d = await create(sampleProcedure(), 'Instruction');
    const read = await app.call('documents.readDiagram', { documentId: d.item.id });
    expect(read.content).toEqual(sampleProcedure());
    expect(read.outline.split('\n')[2]).toBe('3. Décision : Dossier complet ? (couloir : Service instructeur) — si « Oui » alors étape 4 ; si « Non » alors étape 2');
  });

  it('liste des schémas : seuls les documents dont le fichier est un schéma, archivés sur demande', async () => {
    const txt = join(env.root, 'note.txt');
    writeFileSync(txt, 'Une note.\n');
    await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: txt, title: 'Note' });
    const a = await create(sampleMindmap(), 'Carte A');
    const b = await create(sampleProcedure(), 'Procédure B');
    expect((await app.call('documents.listDiagrams', { projectId })).map((d) => d.item.title).sort()).toEqual(['Carte A', 'Procédure B']);
    expect(await app.call('documents.list', { projectId })).toHaveLength(3);
    await app.call('documents.setArchived', { documentId: b.item.id, archived: true });
    expect((await app.call('documents.listDiagrams', { projectId })).map((d) => d.item.id)).toEqual([a.item.id]);
    expect(await app.call('documents.listDiagrams', { projectId, includeArchived: true })).toHaveLength(2);
    const other = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' })).id;
    expect(await app.call('documents.listDiagrams', { projectId: other })).toEqual([]);
  });

  it('`.posschema` n’est pas une extension de programme', () => {
    expect(PROGRAM_EXTENSIONS).not.toContain('.posschema');
  });
});

describe('SCHEMAS T0 — refus nommés, sans aucune écriture', () => {
  it.each([
    ['champ inconnu', () => ({ ...sampleMindmap(), html: '<b>x</b>' }), /champ inconnu « html »/],
    ['champ inconnu dans un nœud', () => ({ ...sampleMindmap(), nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, style: 'color:red' }], edges: [] }), /Nœud : champ inconnu « style »/],
    ['version de format inconnue', () => ({ ...sampleMindmap(), schemaVersion: 2 }), /Version de format inconnue/],
    ['borne dépassée (nœuds)', () => ({ ...sampleMindmap(), edges: [], nodes: Array.from({ length: DIAGRAM_LIMITS.nodes + 1 }, (_, k) => ({ id: `n${k}`, label: '', x: 0, y: 0 })) }), /plus de 2000 nœuds/],
    ['borne dépassée (libellé)', () => ({ ...sampleMindmap(), edges: [], nodes: [{ id: 'n1', label: 'x'.repeat(301), x: 0, y: 0 }] }), /plus de 300 caractères/],
    ['position hors bornes', () => ({ ...sampleMindmap(), edges: [], nodes: [{ id: 'n1', label: 'A', x: 1e6, y: 0 }] }), /position hors des bornes/],
    ['couleur libre', () => ({ ...sampleMindmap(), edges: [], nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, color: 'red;background:url(x)' }] }), /couleur inconnue/],
    ['cycle', () => ({ ...sampleMindmap(), edges: [], nodes: [{ id: 'a', label: 'A', x: 0, y: 0, parent: 'b' }, { id: 'b', label: 'B', x: 0, y: 0, parent: 'a' }] }), /Cycle/],
    ['SVG à la place du schéma', () => '<svg onload="alert(1)"/>', /forme inattendue/],
  ])('création refusée : %s', async (_name, content, message) => {
    const before = counts();
    const r = await refusal(create(content()));
    expect(r.code).toBe('VALIDATION');
    expect(r.text).toMatch(message);
    expect(counts()).toEqual(before);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });

  it('octets au-delà de la borne : refusés avant toute écriture (création et version)', async () => {
    // Dans les bornes de nombre, au-delà de la borne d'octets : 2 000 nœuds et 10 000 liens aux libellés pleins.
    const nodes = Array.from({ length: 2000 }, (_, k) => ({ id: `n${k}`, label: 'é'.repeat(300), x: k, y: k }));
    const edges = Array.from({ length: 6000 }, (_, k) => ({ from: `n${k % 2000}`, to: `n${(k % 2000 + 1 + Math.floor(k / 2000)) % 2000}`, label: 'é'.repeat(300) }));
    const huge = { schemaVersion: 1, kind: 'mindmap', nodes, edges };
    const before = counts();
    const r = await refusal(create(huge));
    expect(r.code).toBe('VALIDATION');
    expect(r.text).toMatch(/dépasse 4 Mio/);
    expect(counts()).toEqual(before);
    const d = await create(sampleMindmap());
    const after = counts();
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: huge as never }))).text).toMatch(/dépasse 4 Mio/);
    expect(counts()).toEqual(after);
  });

  it('nouvelle version : `baseVersion` exigée, refusée si une version plus récente existe', async () => {
    const d = await create(sampleMindmap());
    const id = d.item.id;
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: id, content: sampleMindmap() } as never))).code).toBe('VALIDATION');
    await app.call('documents.saveDiagramVersion', { documentId: id, baseVersion: 1, content: sampleMindmap() });
    const before = counts();
    const r = await refusal(app.call('documents.saveDiagramVersion', { documentId: id, baseVersion: 1, content: sampleMindmap() }));
    expect(r.code).toBe('CONFLICT');
    expect(r.text).toMatch(/version 2, plus récente que la version 1/);
    expect(counts()).toEqual(before);
    // Contenu refusé : aucune version non plus.
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: id, baseVersion: 2, content: { ...sampleMindmap(), schemaVersion: 3 } as never }))).text).toMatch(/Version de format inconnue/);
    expect(counts()).toEqual(before);
  });

  it('copie de travail modifiée hors de l’application : conservée comme version avant la nouvelle (rien n’est perdu)', async () => {
    const d = await create(sampleMindmap());
    writeFileSync(d.workingPath!, JSON.stringify(sampleProcedure()));
    const d2 = await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap(), note: 'Reprise' });
    expect(d2.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported'], [2, 'external'], [3, 'imported']]);
    expect(d2.versions[2]!.note).toBe('Reprise');
    expect((await app.call('documents.readDiagram', { documentId: d.item.id, versionId: d2.versions[1]!.id })).content).toEqual(sampleProcedure());
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).version).toBe(3);
  });

  it('un document qui n’est pas un schéma ne reçoit pas de version de schéma et ne se lit pas comme un schéma', async () => {
    const txt = join(env.root, 'note.txt');
    writeFileSync(txt, 'Une note.\n');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: txt, title: 'Note' });
    const before = counts();
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap() }))).text).toMatch(/n’est pas un schéma/);
    expect((await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).text).toMatch(/^Ce document n’est pas un schéma\. /);
    expect(counts()).toEqual(before);
    // Même si son contenu a la forme d'un schéma : seul un fichier `.posschema`, écrit par l'application, se lit comme un schéma.
    const json = join(env.root, 'modele.json');
    writeFileSync(json, JSON.stringify(sampleMindmap()));
    const lookalike = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: json, title: 'Faux schéma' });
    expect((await refusal(app.call('documents.readDiagram', { documentId: lookalike.item.id }))).text).toMatch(/^Ce document n’est pas un schéma\. /);
    expect((await app.call('documents.listDiagrams', { projectId })).map((x) => x.item.id)).toEqual([]);
  });

  it('type qui n’est pas un type de document : refusé', async () => {
    const before = counts();
    const r = await refusal(app.call('documents.createDiagram', { projectId, typeKey: 'action', title: 'X', content: sampleMindmap() }));
    expect(r.text).toMatch(/n’est pas un type de document/);
    expect(counts()).toEqual(before);
  });

  it('projet non modifiable (clos, puis archivé) : création et version refusées, lecture gardée', async () => {
    const d = await create(sampleMindmap());
    const p = await app.call('projects.get', { id: projectId });
    const closed = await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const before = counts();
    // Projet clos : refusé (par le garde des droits d'abord ; le service appelle aussi `assertWritable` et `assertDocWritable`,
    // ce que garde `f3b-garde-inventaire`).
    expect(['FORBIDDEN', 'IMMUTABLE']).toContain((await refusal(create(sampleMindmap(), 'Autre'))).code);
    expect(['FORBIDDEN', 'IMMUTABLE']).toContain((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap() }))).code);
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    await expect(create(sampleMindmap(), 'Autre')).rejects.toBeDefined();
    await expect(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap() })).rejects.toBeDefined();
    expect(counts()).toEqual(before);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).version).toBe(1);
  });
});

describe('SCHEMAS T0 — le service refuse lui-même un projet non modifiable (sans le garde des droits)', () => {
  it('projet clos : `createDiagram` et `saveDiagramVersion` du service refusent (« plus modifiable »), rien n’est écrit', async () => {
    const d = await create(sampleMindmap());
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const before = counts();
    const service = app.requireSession().service('documents', (s) => new DocumentService(s));
    expect(() => service.createDiagram({ projectId, typeKey: 'document', title: 'Autre', content: sampleMindmap() })).toThrowError(/plus modifiable/);
    expect(() => service.saveDiagramVersion({ documentId: d.item.id, baseVersion: 1, content: sampleMindmap() })).toThrowError(/plus modifiable/);
    expect(counts()).toEqual(before);
  });
});

describe('SCHEMAS T0 — lecture d’un fichier hostile', () => {
  const tamper = (path: string, bytes: Buffer | string) => {
    chmodSync(path, 0o644);
    writeFileSync(path, bytes);
  };

  it('copie de travail modifiée hors de l’application : relevée comme version, puis refusée à la lecture avec un message clair', async () => {
    const d = await create(sampleMindmap());
    expect(d.workingPath && existsSync(d.workingPath)).toBe(true);
    writeFileSync(d.workingPath!, JSON.stringify({ ...sampleMindmap(), nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, onload: 'alert(1)' }], edges: [] }));
    const changes = await app.call('documents.syncExternal', { documentId: d.item.id });
    expect(changes).toHaveLength(1);
    const r = await refusal(app.call('documents.readDiagram', { documentId: d.item.id }));
    expect(r.code).toBe('VALIDATION');
    expect(r.text).toMatch(/Schéma refusé : Nœud : champ inconnu « onload »/);
    // La version saine d'avant se relit toujours.
    expect((await app.call('documents.readDiagram', { documentId: d.item.id, versionId: d.versions[0]!.id })).content).toEqual(sampleMindmap());
  });

  it('copie de travail remplacée par autre chose que du JSON, ou par un fichier géant : refus sans analyse', async () => {
    const d = await create(sampleMindmap());
    writeFileSync(d.workingPath!, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await app.call('documents.syncExternal', { documentId: d.item.id });
    expect((await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).text).toMatch(/n’est pas un schéma lisible/);
    // Géant : des crochets imbriqués qui épuiseraient l'analyseur s'il était appelé.
    writeFileSync(d.workingPath!, Buffer.alloc(DIAGRAM_LIMITS.maxBytes + 1, '['));
    await app.call('documents.syncExternal', { documentId: d.item.id });
    expect((await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).text).toMatch(/dépasse 4 Mio/);
  });

  it('fichier de version altéré sur le disque : refusé par son empreinte, jamais lu', async () => {
    const d = await create(sampleMindmap());
    tamper(d.versions[0]!.absolutePath, JSON.stringify(sampleProcedure()));
    expect((await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).code).toBe('WORKSPACE_INVALID');
  });
});

describe('SCHEMAS T0 — droits', () => {
  it('règles : création comme `documents.importFile` (nouvel objet du type), version = écriture du document, lecture = lecture du document', () => {
    const importFile = ACCESS_RULES.get('documents.importFile')!;
    const createRule = ACCESS_RULES.get('documents.createDiagram')!;
    expect([createRule.nature, createRule.group, createRule.target]).toEqual([importFile.nature, importFile.group, importFile.target]);
    const importVersion = ACCESS_RULES.get('documents.importVersion')!;
    const saveRule = ACCESS_RULES.get('documents.saveDiagramVersion')!;
    expect([saveRule.nature, saveRule.group, saveRule.target]).toEqual([importVersion.nature, importVersion.group, importVersion.target]);
    const get = ACCESS_RULES.get('documents.get')!;
    const readRule = ACCESS_RULES.get('documents.readDiagram')!;
    expect([readRule.nature, readRule.group, readRule.target]).toEqual([get.nature, get.group, get.target]);
  });

  it('équipe : un lecteur lit le schéma, ne crée ni n’enregistre ; un tiers ne lit pas ; rien n’est écrit', async () => {
    const d = await create(sampleMindmap());
    const owner = await app.call('access.enableTeam', { confirm: true });
    const lecture = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }] });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    await app.call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'project', projectId } });
    const tiers = await app.call('access.createAccount', { name: 'Tiers' });
    const before = counts();
    await app.call('access.selectAccount', { accountId: lecteur.id });
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(sampleMindmap());
    expect((await refusal(create(sampleMindmap(), 'Interdit'))).code).toBe('FORBIDDEN');
    expect((await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap() }))).code).toBe('FORBIDDEN');
    expect((await app.call('documents.listDiagrams', { projectId })).map((x) => x.item.id)).toEqual([d.item.id]);
    await app.call('access.selectAccount', { accountId: tiers.id });
    expect((await refusal(app.call('documents.readDiagram', { documentId: d.item.id }))).code).toBe('FORBIDDEN');
    expect((await refusal(app.call('documents.listDiagrams', { projectId }))).code).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
    expect(counts()).toEqual(before);
  });
});
