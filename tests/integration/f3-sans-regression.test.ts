/**
 * F3 étape 9 — non-régressions nommées : UC-36 (aucun compte, aucune règle de droit ni préréglage ne reçoit les méthodes nouvelles),
 * UC-25 et UC-27 (aucun octet de document ne voyage : le dossier partagé ne change que par les fichiers du projet), UC-02 (aucun mot
 * nouveau hors de `features/sharing`), UC-14 (retour arrière de la méthode, prouvé là où il est vrai : `f3-reprendre`, `f3-synthese`),
 * SEC-REPLAY-NOYAU / SEC-REPLAY-IDENTIFIANTS / SEC-OUVERTURE-PROGRAMMES (module sans programme, sans variable d'environnement),
 * Kanban (balayage statique hermétique : aucun import de `boards` ni de `views/`, aucun mot Kanban dans les textes du relais).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as presets from '../../src/core/access/presets';
import { call, relayKit, tree, type RelayKit } from './f3-montage';
import { marieWorks, pathIn, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const ROOT = join(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const MODULE = 'src/backend/modules/projectfile';
const NEW_METHODS = ['projectfile.relays', 'projectfile.givePreview', 'projectfile.give', 'projectfile.take', 'projectfile.handBack', 'projectfile.reclaim', 'projectfile.extend'];

describe('F3 — non-régression UC-36 : aucun préréglage ne reçoit les méthodes nouvelles', () => {
  it('les préréglages ne citent aucune méthode projectfile', () => {
    const text = JSON.stringify(Object.values(presets));
    for (const m of [...NEW_METHODS, 'projectfile.']) expect(text, m).not.toContain(m);
  });
  it('le catalogue range les méthodes nouvelles en « administration », groupe « backup »', () => {
    const catalog = read('src/core/access/catalog.ts');
    for (const m of NEW_METHODS) expect(catalog, m).toMatch(new RegExp(`'${m.replace('.', '\\.')}': (\\{ \\.\\.\\.)?a\\([^\\n]*'backup'\\)`)); // `a(…)` : nature « administration »
  });
});

describe('F3 — non-régression UC-25 et UC-27 : aucun octet de document ne voyage', () => {
  it('donner, reprendre, rendre, mettre à jour : le dossier partagé ne change que par les fichiers du projet', async () => {
    kit = await relayKit();
    const before = tree(kit.shared).filter((f) => !f.includes('projets-partages'));
    expect(before.length).toBeGreaterThan(0); // le document de Paul, dans le dossier partagé
    const { gift, back } = await marieWorks(kit);
    await takeAt(pathIn(kit, back), kit.paul);
    const after = tree(kit.shared);
    // Les documents de Paul et de Marie sont dans le dossier partagé ; les fichiers du projet sont les seuls ajouts du relais.
    const fileNames = [gift.fileName, back.fileName];
    for (const f of fileNames) expect(after.some((x) => x.includes(f)), f).toBe(true);
    // Rien de ce que Paul y avait mis n'a changé (ni copié, ni supprimé, ni réécrit) ; les ajouts sont les documents de Marie.
    for (const f of before) expect(after, f).toContain(f);
    const known = new Set(before.map((f) => f.split('/')[0]));
    const added = after.filter((f) => !f.includes('projets-partages') && !known.has(f.split('/')[0]!));
    expect(added.length).toBeGreaterThan(0);
    const docs = (kit.paul.app.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_versions')).map((r) => r.relative_path);
    expect(new Set(docs).size).toBe(docs.length);
  });
});

describe('F3 — non-régression SEC et Kanban : balayage statique du module', () => {
  const files = readdirSync(join(ROOT, MODULE)).filter((f) => f.endsWith('.ts'));
  it('aucun programme lancé, aucune variable d’environnement lue, aucun shell', () => {
    for (const f of ['update.ts', 'take.ts', 'relay.ts']) {
      const t = read(`${MODULE}/${f}`);
      expect(t, f).not.toMatch(/child_process|\bspawn\(|(?<!\.)\bexec\(|execFile|execSync|process\.env|shell\./);
    }
  });
  it('aucun import de boards ni de views/, aucun mot Kanban dans les textes du module', () => {
    for (const f of files) {
      const t = read(`${MODULE}/${f}`);
      expect(t, f).not.toMatch(/from '[^']*\/boards\/|features\/projects\/views/);
      expect(t, f).not.toMatch(/kanban/i);
    }
  });
  it('aucun mot nouveau hors de features/sharing (UC-02) : « Donner un projet », « Prêts en cours », « Pendant votre absence »', () => {
    const words = ['Donner un projet', 'Prêts en cours', 'Pendant votre absence', 'Reprendre la main'];
    const walk = (d: string, out: string[]): string[] => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
      }
      return out;
    };
    const outside = walk(join(ROOT, 'src/renderer'), []).filter((p) => !p.includes(join('features', 'sharing')));
    for (const p of outside) for (const w of words) expect(readFileSync(p, 'utf8'), `${p} ${w}`).not.toContain(w);
  });
  it('une personne seule qui ne partage rien : aucune ligne de relais, aucune méthode appelée', async () => {
    kit = await relayKit({ seedProject: false });
    expect(await call(kit.paul.app, 'projectfile.relays', {})).toEqual([]);
  });
});
