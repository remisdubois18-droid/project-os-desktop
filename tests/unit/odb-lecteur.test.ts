/**
 * Lecteur de bases LibreOffice propre à Project OS (D-751, D-752). Les bases viennent d'un vrai LibreOffice Base
 * (`tests/fixtures/imports/odb/generer-lecteur.py`) ; les cas piégés en changent une pièce.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { odbContents, readOdbIntegrated, type OdbPageReader } from '../../src/backend/modules/imports/odb-integrated';
import { ODB_READ_ERRORS, type OdbReadErrorKey } from '../../src/core/imports/odb-reader/errors';
import { readOdbBytes, type OdbReadInput } from '../../src/core/imports/odb-reader';
import { odbModifiee, octetsOdb, piecesOdb, type BaseOdb } from '../helpers/base-odb';

const INITIAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Paris'; // fuseau dans lequel les bases d'essai ont été écrites
});
afterAll(() => {
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

const lire = async (contenu: Uint8Array, sheet?: string, mapping?: string[]) => (await readOdbIntegrated(contenu, { ...(sheet && { sheet }), ...(mapping && { mapping }) }, null)).result;
const valeurs = async (contenu: Uint8Array, sheet: string) => (await lire(contenu, sheet)).rows.map((r) => r.cells.map((c) => (c === null ? null : c.kind === 'unsupported' ? '?' : c.value)));
const refus = (cle: OdbReadErrorKey) => ({ message: ODB_READ_ERRORS[cle].message, details: { reason: ODB_READ_ERRORS[cle].code } });
const journal = (instructions: string) => odbModifiee('lecteur-ouvert', { 'database/log': (texte) => `${texte}${instructions}\n` });

const SUJETS = [
  ['1', 'Élodie 测试 😀', 'ab', "ligne 1\nligne '2' \\u0041", '-300', '9007199254740993', '-1234567.80', '0.1', 'true', '2026-07-14T00:00:00', '?', '2026-10-12T13:14:15.25', '?'],
  ['2', '', 'é', '', '0', '-1', '0.05', '1e+300', 'false', '1905-03-04T00:00:00', '?', '1999-12-31T23:59:59', '?'],
  ['3', null, null, null, null, null, null, null, null, null, '?', null, '?'],
];

describe('bases écrites par LibreOffice', () => {
  it.each<BaseOdb>(['lecteur-ferme', 'lecteur-ouvert', 'lecteur-firebird'])('%s : tables, colonnes et valeurs exactes', async (nom) => {
    const result = await lire(octetsOdb(nom), 'Sujets');
    expect(result.tables).toEqual([
      { name: 'Notes', kind: 'local', selectable: true },
      { name: 'Sujets', kind: 'local', selectable: true },
      { name: 'Vide', kind: 'local', selectable: true },
      { name: 'Vue', kind: 'view', selectable: false },
    ]);
    const calcule = nom === 'lecteur-firebird';
    expect(await valeurs(octetsOdb(nom), 'Sujets')).toEqual(SUJETS.map((l) => (calcule ? [...l, '?'] : l)));
    expect(result.columns.filter((c) => !c.supported).map((c) => c.name)).toEqual(['Heure', 'Pièce', ...(calcule ? ['Calculé'] : [])]);
    expect(result.columns.filter((c) => c.calculated).map((c) => c.name)).toEqual(calcule ? ['Calculé'] : []);
    expect(result.columns.filter((c) => !c.nullable).map((c) => c.name)).toEqual(['ID']);
    expect(await valeurs(octetsOdb(nom), 'Notes')).toEqual([['2', 'deux'], ['1', 'un'], ['2', 'deux']]);
    expect((await lire(octetsOdb(nom), 'Vide')).rows).toEqual([]);
  });

  it('base rouverte puis enregistrée sans être fermée : les derniers changements comptent', async () => {
    const contenu = octetsOdb('lecteur-repris');
    const result = await lire(contenu, 'Notes');
    expect(result.tables.map((t) => t.name)).toEqual(['Notes', 'Sujets', 'Vue']);
    expect(result.columns.map((c) => c.name)).toEqual(['Rang', 'Contenu', 'Suite']);
    expect(await valeurs(contenu, 'Notes')).toEqual([['2', 'deux', 'à voir'], ['2', 'deux', 'à voir']]);
    const sujets = await valeurs(contenu, 'Sujets');
    expect(sujets.map((l) => [l[0], l[1], l[9]])).toEqual([['0', null, '2026-12-01T00:00:00'], ['1', 'Élodie 测试 😀', '2026-07-14T00:00:00'], ['2', 'Repris', '1905-03-04T00:00:00'], ['3', null, null]]);
  });

  it.each<BaseOdb>(['lecteur-ferme', 'lecteur-firebird'])('%s : une colonne écartée n’est pas rendue', async (nom) => {
    const { columns, rows } = await lire(octetsOdb(nom), 'Notes', ['', 'title']);
    expect(columns).toHaveLength(2);
    expect(rows[0]!.cells).toEqual([{ kind: 'excluded', value: '' }, { kind: 'text', value: 'deux' }]);
  });

  it('date écrite dans un autre fuseau : le jour reste juste, et l’écart est dit', async () => {
    try {
      process.env.TZ = 'America/New_York';
      const result = await lire(octetsOdb('lecteur-ferme'), 'Sujets');
      expect(result.rows.map((r) => r.cells[9]?.value ?? null)).toEqual(['2026-07-14T00:00:00', '1905-03-04T00:00:00', null]);
      expect(result.diagnostics.map((d) => d.columnIndex)).toContain(9);
    } finally {
      process.env.TZ = 'Europe/Paris';
    }
    expect((await lire(octetsOdb('lecteur-ferme'), 'Sujets')).diagnostics.map((d) => d.columnIndex)).not.toContain(9);
  });
});

describe('journal d’une base enregistrée ouverte', () => {
  const notes = (instructions: string) => valeurs(journal(instructions), 'Notes');
  it('ce qui n’a pas été validé est abandonné', async () => {
    expect(await notes('SET AUTOCOMMIT FALSE\nINSERT INTO "Notes" VALUES(9,\'perdu\')')).toHaveLength(3);
    expect(await notes('SET AUTOCOMMIT FALSE\nDELETE FROM "Notes" WHERE "Rang"=1 AND "Texte"=\'un\'\nROLLBACK\nCOMMIT')).toHaveLength(3);
    expect(await notes('SET AUTOCOMMIT FALSE\nINSERT INTO "Notes" VALUES(9,\'garde\')\nCOMMIT')).toHaveLength(4);
  });
  it('une seule ligne identique est effacée à la fois', async () => {
    expect(await notes('DELETE FROM "Notes" WHERE "Rang"=2 AND "Texte"=\'deux\'')).toEqual([['1', 'un'], ['2', 'deux']]);
  });
  it('table renommée puis remplacée : les lignes suivent la bonne table', async () => {
    const contenu = journal('ALTER TABLE "Notes" RENAME TO "Anciennes"\nCREATE TABLE "Notes" ("Rang" INTEGER)\nINSERT INTO "Notes" VALUES(7)');
    expect(await valeurs(contenu, 'Notes')).toEqual([['7']]);
    expect(await valeurs(contenu, 'Anciennes')).toHaveLength(3);
  });
  it('colonne élargie ou changée de type : valeurs converties comme le moteur le fait', async () => {
    expect(await notes('ALTER TABLE "Notes" ALTER COLUMN "Texte" VARCHAR(50)')).toEqual([['2', 'deux'], ['1', 'un'], ['2', 'deux']]);
    const grand = await valeurs(journal('ALTER TABLE "Sujets" ALTER COLUMN "Grand" DOUBLE'), 'Sujets');
    expect(grand.map((l) => l[5])).toEqual(['9007199254740992', '-1', null]);
  });
  it.each([
    ['instruction inconnue', 'MERGE INTO "Notes" USING "Vide"'],
    ['effacement d’une ligne absente', 'DELETE FROM "Notes" WHERE "Rang"=5 AND "Texte"=\'cinq\''],
    ['table absente', 'INSERT INTO "Absente" VALUES(1)'],
    ['nombre de valeurs différent', 'INSERT INTO "Notes" VALUES(1)'],
    ['texte raccourci par une colonne plus courte', 'ALTER TABLE "Notes" ALTER COLUMN "Texte" VARCHAR(3)'],
    ['texte de longueur fixe devenu libre', 'CREATE TABLE "T" ("A" CHAR(4))\nDROP TABLE "Notes"\nALTER TABLE "T" RENAME TO "Notes"\nINSERT INTO "Notes" VALUES(\'a   \')\nALTER TABLE "Notes" ALTER COLUMN "A" VARCHAR(4)'],
    ['valeur par défaut que le moteur arrondirait', 'ALTER TABLE "Notes" ADD "Prix" DECIMAL(5,1) DEFAULT 1.55'],
    ['forme changée pendant une saisie en attente', '/*C2*/SET AUTOCOMMIT FALSE\nDELETE FROM "Notes" WHERE "Rang"=1 AND "Texte"=\'un\'\n/*C1*/ALTER TABLE "Notes" DROP COLUMN "Rang"\nALTER TABLE "Notes" ADD "Note" VARCHAR(20)'],
    ['texte non fermé', 'INSERT INTO "Notes" VALUES(1,\'un)'],
  ])('%s : refus, jamais une table devinée', async (_cas, instruction) => {
    await expect(lire(journal(instruction), 'Notes')).rejects.toMatchObject(refus('journal'));
  });
  it('au-delà de 5 000 lignes : refus', async () => {
    const lignes = Array.from({ length: 5000 }, (_, i) => `INSERT INTO "Notes" VALUES(${i},'x')`).join('\n');
    await expect(lire(journal(lignes), 'Notes')).rejects.toMatchObject(refus('rows'));
    expect((await lire(journal(lignes), 'Sujets')).rows).toHaveLength(3);
  });
});

describe('fichiers refusés', () => {
  const external = { reason: 'EXTERNAL_CONNECTION' };
  it('connexion à un autre fichier ou à un serveur : jamais suivie', async () => {
    await expect(lire(octetsOdb('external'))).rejects.toMatchObject({ details: external });
    const ailleurs = odbModifiee('lecteur-ferme', { 'content.xml': (t) => t.replace('sdbc:embedded:hsqldb', 'jdbc:hsqldb:hsql://exemple.invalid/') });
    await expect(lire(ailleurs)).rejects.toMatchObject({ details: external });
  });
  it('macro : ignorée, jamais lue ni gardée ; la table est lue', () => {
    const pris = odbContents(octetsOdb('macro'));
    expect(Object.keys(pris)).toEqual(expect.arrayContaining(['engine']));
    expect(JSON.stringify(Object.keys(pris))).not.toMatch(/basic|script\.xml|macro/i);
  });
  it('table reliée à un autre fichier : montrée, jamais ouverte', async () => {
    const result = await lire(octetsOdb('linked-firebird')).catch((e: unknown) => e);
    if (result instanceof Error) expect(result).toMatchObject(refus('table'));
    else expect((result as Awaited<ReturnType<typeof lire>>).tables.some((t) => t.kind !== 'local' && !t.selectable)).toBe(true);
    const texte = journal('CREATE TEXT TABLE "Reliee" ("A" VARCHAR(10))');
    expect((await lire(texte)).tables).toContainEqual({ name: 'Reliee', kind: 'external', selectable: false });
    await expect(lire(texte, 'Reliee')).rejects.toMatchObject(refus('table'));
    await expect(lire(octetsOdb('lecteur-ferme'), 'Vue')).rejects.toMatchObject(refus('table'));
  });
  it('base sans aucune table : c’est ce qui est dit, pas « abîmée »', async () => {
    await expect(lire(octetsOdb('lecteur-firebird-vide'))).rejects.toMatchObject(refus('table'));
    for (const nom of ['lecteur-ferme', 'lecteur-firebird'] as const) {
      const pieces = [...piecesOdb(octetsOdb(nom)).keys()].filter((p) => p.startsWith('database/'));
      await expect(lire(odbModifiee(nom, Object.fromEntries(pieces.map((p) => [p, null])))), nom).rejects.toMatchObject(refus('table'));
    }
  });
  it('fichier chiffré ou protégé par un mot de passe', async () => {
    const chiffre = odbModifiee('lecteur-ferme', { 'META-INF/manifest.xml': (t) => t.replace('</manifest:manifest>', '<manifest:file-entry manifest:full-path="database/data"><manifest:encryption-data/></manifest:file-entry></manifest:manifest>') });
    await expect(lire(chiffre)).rejects.toMatchObject(refus('encrypted'));
    const protege = odbModifiee('lecteur-ferme', { 'content.xml': (t) => t.replace(/<db:login[^>]*\/>/, '<db:login db:is-password-required="true"/>') });
    await expect(lire(protege)).rejects.toMatchObject({ details: { reason: 'ENCRYPTED_UNSUPPORTED' } });
  });
  it('autre fichier, conteneur abîmé, moteur plus récent, donnée absente', async () => {
    await expect(lire(Buffer.from('ceci n’est pas une base'))).rejects.toMatchObject(refus('corrupt'));
    await expect(lire(odbModifiee('lecteur-ferme', { mimetype: 'application/vnd.oasis.opendocument.text' }))).rejects.toMatchObject({ details: { reason: 'CORRUPT_SOURCE' } });
    await expect(lire(odbModifiee('lecteur-ferme', { 'database/properties': (t) => t.replace('version=1.8.0', 'version=2.7.1').replace(/\nversion=1\.8\.0/, '\nversion=2.7.1') }))).rejects.toMatchObject(refus('version'));
    await expect(lire(odbModifiee('lecteur-ferme', { 'database/data': null }), 'Sujets')).rejects.toMatchObject(refus('corrupt'));
    await expect(lire(odbModifiee('lecteur-firebird', { 'database/firebird.fbk': null, 'database/firebird.fdb': 'x' }))).rejects.toMatchObject(refus('version'));
  });
  it('index qui boucle ou qui sort du fichier : arrêt immédiat', async () => {
    for (const position of ['1', '3', '999999', '2147483647']) {
      const contenu = odbModifiee('lecteur-ferme', { 'database/script': (t) => t.replace(/SET TABLE "Notes" INDEX'\d+ 0'/, `SET TABLE "Notes" INDEX'${position} 0'`) });
      await expect(lire(contenu, 'Notes'), position).rejects.toMatchObject(refus('corrupt'));
    }
    // Chaque nœud de l'arbre désigne la racine : une lecture naïve ne finirait jamais.
    const donnees = piecesOdb(octetsOdb('lecteur-ferme')).get('database/data')!.slice();
    const vue = new DataView(donnees.buffer);
    vue.setInt32(400 + 8, 50);
    vue.setInt32(400 + 12, 50);
    await expect(lire(odbModifiee('lecteur-ferme', { 'database/data': donnees }), 'Notes')).rejects.toMatchObject(refus('corrupt'));
  });
  it('conteneur qui gonfle : arrêté avant d’être développé', async () => {
    const enorme = odbModifiee('lecteur-ferme', { 'database/script': new Uint8Array(33 * 1024 * 1024) });
    expect(enorme.byteLength).toBeLessThan(1024 * 1024);
    await expect(lire(enorme)).rejects.toMatchObject(refus('limits'));
  });
  it('toute coupure et tout octet changé donnent un refus ou une table cohérente, jamais une erreur imprévue', async () => {
    const fbk = piecesOdb(octetsOdb('lecteur-firebird')).get('database/firebird.fbk')!;
    const ferme = Object.fromEntries([...piecesOdb(octetsOdb('lecteur-ferme'))].flatMap(([nom, o]) => (nom.startsWith('database/') ? [[nom.slice(9), o]] : [])));
    const essais: OdbReadInput[] = [];
    for (let i = 0; i < fbk.length; i += 7) {
      essais.push({ engine: 'firebird', backup: fbk.slice(0, i), table: 'Sujets', excluded: [] });
      const change = fbk.slice();
      change[i] = change[i]! ^ 0xff;
      essais.push({ engine: 'firebird', backup: change, table: 'Sujets', excluded: [] });
    }
    for (let i = 32; i < ferme.data!.length; i++) {
      const data = ferme.data!.slice();
      data[i] = data[i]! ^ 0xff;
      essais.push({ engine: 'hsqldb', files: { ...ferme, data }, table: 'Sujets', excluded: [] });
    }
    for (const essai of essais) {
      const issue = await readOdbBytes(essai);
      if (issue.ok) expect(issue.result.rows.every((r) => r.cells.length === issue.result.columns.length)).toBe(true);
      else expect(Object.keys(ODB_READ_ERRORS)).toContain(issue.error);
    }
  });
});

describe('page isolée : ce qui en revient est revérifié', () => {
  const contenu = octetsOdb('lecteur-ferme');
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
  const vraie: OdbPageReader = async (input) => {
    const issue = await readOdbBytes(input);
    return { ok: true, value: issue.ok ? { ok: true, json: json(issue.result) } : issue };
  };
  const avec = (page: OdbPageReader, sheet = 'Notes') => readOdbIntegrated(contenu, { sheet }, page);
  it('même résultat que la lecture sur place ; la page ne reçoit que les données de la base', async () => {
    let recu: OdbReadInput | null = null;
    const { result, identity } = await avec((input) => { recu = input; return vraie(input); });
    expect(result).toEqual(await lire(contenu, 'Notes'));
    expect(identity).toEqual({ protocol: 1, isolationProfile: 'sealed-page-v1', readerVersion: '1' });
    expect(Object.keys(recu!).sort()).toEqual(['engine', 'excluded', 'files', 'table']);
    expect(Object.keys((recu as unknown as { files: object }).files).sort()).toEqual(['backup', 'data', 'log', 'properties', 'script']);
  });
  it.each<[string, unknown, OdbReadErrorKey]>([
    ['délai dépassé', { ok: false, reason: 'timeout' }, 'limits'],
    ['mémoire dépassée', { ok: false, reason: 'memory' }, 'limits'],
    ['page arrêtée', { ok: false, reason: 'stopped' }, 'corrupt'],
    ['issue sans forme', 'oui', 'corrupt'],
    ['valeur inattendue', { ok: true, value: { ok: true, json: 'texte' } }, 'corrupt'],
    ['texte illisible', { ok: true, value: { ok: true, json: new Uint8Array([0xff, 0xfe]) } }, 'corrupt'],
    ['refus inconnu', { ok: true, value: { ok: false, error: 'toString' } }, 'corrupt'],
    ['refus connu', { ok: true, value: { ok: false, error: 'journal' } }, 'journal'],
  ])('%s : phrase de l’application, rien n’est lu', async (_cas, issue, cle) => {
    await expect(avec(async () => issue)).rejects.toMatchObject(refus(cle));
  });
  it('table d’un autre nom, d’un autre moteur ou mal formée : refusée', async () => {
    const bonne = await lire(contenu, 'Notes');
    const rend = (value: unknown): OdbPageReader => async () => ({ ok: true, value: { ok: true, json: json(value) } });
    await expect(avec(rend(bonne), 'Sujets')).rejects.toMatchObject(refus('corrupt'));
    await expect(avec(rend({ ...bonne, engine: 'project-os-firebird', fileFormat: 'odb-firebird', databaseVersion: 'format 10' }))).rejects.toThrow();
    await expect(avec(rend({ ...bonne, enPlus: 1 }))).rejects.toThrow();
    await expect(avec(rend({ ...bonne, rows: [{ index: 0, cells: [] }] }))).rejects.toThrow();
    await expect(avec(rend({ ...bonne, rows: new Array(100_000).fill(0) }))).rejects.toThrow();
  });
});
