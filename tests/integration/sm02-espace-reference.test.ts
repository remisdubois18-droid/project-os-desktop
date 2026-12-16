/**
 * SM-02, étape 3 — espace de référence « avant Studio » (ARB-R-09) : un espace fabriqué avec le code de la tête actuelle,
 * avant toute migration du Studio (`core.0014` et suivantes absentes), rangé dans `tests/fixtures/espace-reference/` sous
 * forme de sauvegarde réelle (`backup.create`). L'essai montre qu'il se restaure dans un dossier vide, avec les données
 * attendues (`contenu.json`), et qu'il ne contient aucune donnée de l'après-Studio.
 *
 * Mode écriture réservé à `scripts/fixtures/espace-reference.mjs` (variable `SM02_ESPACE_DANS`) : fabrique l'archive et son
 * `contenu.json` dans un dossier temporaire. Sans cette variable : essai de restauration, aucune écriture dans le dépôt.
 * Ni date du jour, ni identifiant comparé : l'archive porte les siens ; seuls les contenus (noms, comptes, empreintes
 * de méthodes) sont contrôlés. Version installée de Project OS sur le poste du propriétaire : inconnue (ARB-E-05, point ouvert).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';
import { construireEspace, NOM_ARCHIVE, NOM_CONTENU, NOM_ESPACE, type ContenuEspace } from '../fixtures/espace-reference/construire';
import { methodesAttendues } from '../helpers/fournies-depuis-archive';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const ARCHIVE = join(DOSSIER, NOM_ARCHIVE);

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

/** Une migration du noyau d'un numéro égal ou supérieur à 14 est une migration du Studio (ou postérieure) : absente d'un espace « avant Studio ». */
const estDuStudio = (id: string) => /^core\.(\d{4})_/.test(id) && Number(/^core\.(\d{4})_/.exec(id)![1]) >= 14;

const ecrire = process.env.SM02_ESPACE_DANS;
if (ecrire !== undefined && ecrire !== '') {
  describe('SM-02 — fabrication de l’espace de référence (mode écriture du script)', () => {
    it('fabrique l’espace avec la tête actuelle, avant toute migration du Studio', async () => {
      mkdirSync(ecrire, { recursive: true });
      const contenu = await construireEspace(join(ecrire, NOM_ARCHIVE));
      expect(contenu.migrations.filter(estDuStudio), 'la tête porte déjà une migration du Studio : l’espace « avant Studio » ne peut plus être fabriqué ici').toEqual([]);
      writeFileSync(join(ecrire, NOM_CONTENU), `${JSON.stringify(contenu, null, 2)}\n`);
    });
  });
} else {
  describe('SM-02 — espace de référence « avant Studio »', () => {
    const contenu = (): ContenuEspace => JSON.parse(readFileSync(join(DOSSIER, NOM_CONTENU), 'utf8')) as ContenuEspace;

    it('l’archive et son contenu décrit sont rangés dans le dépôt, petits', () => {
      expect(existsSync(ARCHIVE)).toBe(true);
      expect(readFileSync(ARCHIVE).length).toBeLessThan(2 * 1024 * 1024);
      const c = contenu();
      expect(c.espace).toBe(NOM_ESPACE);
      expect(c.projets).toHaveLength(4);
      // « Avant Studio » : aucune migration du Studio (core.0014 et suivantes) dans l'archive.
      expect(c.migrations.filter(estDuStudio)).toEqual([]);
      expect(c.migrations).toContain('core.0013_project_trash');
    });

    it('se contrôle sans rien écrire : valide, non chiffrée, mêmes migrations que contenu.json', async () => {
      const inspection = await app.call('backup.inspect', { path: ARCHIVE });
      expect(inspection.valid).toBe(true);
      expect(inspection.encrypted).toBe(false);
      expect(inspection.workspace.name).toBe(NOM_ESPACE);
      expect(inspection.migrations).toEqual(contenu().migrations);
    });

    it('se restaure dans un dossier VIDE existant, puis dans un dossier neuf, avec les données attendues', async () => {
      const c = contenu();
      const vide = join(env.root, 'dossier-vide');
      mkdirSync(vide, { recursive: true });
      for (const cible of [vide, join(env.root, 'parent', 'neuf')]) {
        const r = await app.call('backup.restore', { path: ARCHIVE, directory: cible });
        expect(r.directory).toBe(cible);
        await app.call('workspace.open', { directory: cible, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
        // Projets : mêmes noms, méthodes, versions, nombres d'éléments et états d'étapes.
        const projets = [];
        for (const p of await app.call('projects.list', {})) {
          const items = await app.call('items.list', { projectId: p.id });
          const ov = await app.call('phases.overview', { projectId: p.id });
          projets.push({ nom: p.name, methode: p.methodKey, version: p.methodVersion, elements: items.length, etapes: ov.phases.map((x) => [x.key, x.status]) });
        }
        projets.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        expect(projets).toEqual(c.projets);
        // Méthodes : mêmes versions, mêmes états, mêmes empreintes de définition.
        const methodes = [];
        for (const m of await app.call('methods.list', {})) {
          const rec = await app.call('methods.get', { key: m.key, version: m.version });
          methodes.push({ cle: m.key, version: m.version, statut: m.status, origine: m.origin, empreinte: checksumOf(rec.definition) });
        }
        methodes.sort((a, b) => `${a.cle}@${a.version}`.localeCompare(`${b.cle}@${b.version}`));
        // Versions fournies d'office ajoutées depuis l'archive, installées à l'ouverture : `fournies-depuis-archive` (CH-342).
        expect(methodes).toEqual(methodesAttendues(c));
        await app.call('workspace.close');
      }
    });

    it('une restauration n’écrase jamais un dossier non vide', async () => {
      const cible = join(env.root, 'occupe');
      mkdirSync(cible, { recursive: true });
      writeFileSync(join(cible, 'present.txt'), 'à garder');
      await expect(app.call('backup.restore', { path: ARCHIVE, directory: cible })).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
      expect(readFileSync(join(cible, 'present.txt'), 'utf8')).toBe('à garder');
    });
  });
}
