/**
 * Jeu de données des mesures sur un gros espace : 60 projets de 500 éléments (volume retenu par le propriétaire, D-398) et un projet
 * de 3 000 éléments. Écrit par l'API réelle, avec un hasard fixe et des noms fictifs. Le garder d'un passage à l'autre évite de le
 * refaire : `MESURE_ESPACE=<dossier>` (créé au premier passage, réutilisé ensuite).
 */
import { expect, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { rubrique } from '../e2e/helpers/espaces';
import { api, createWorkspace, launch, sandbox, type Sandbox } from './aides';

export const PROJETS = Number(process.env.MESURE_PROJETS ?? 60);
export const PAR_PROJET = Number(process.env.MESURE_PAR_PROJET ?? 500);
export const GRAND = Number(process.env.MESURE_GRAND ?? 3000);
export const GRAND_PROJET = 'Grand projet';

/** Espace rempli, application fermée. */
export async function grosEspace(): Promise<Sandbox> {
  const root = process.env.MESURE_ESPACE;
  const s: Sandbox = root ? { root, userData: join(root, 'userData'), workspaces: join(root, 'workspaces'), profile: join(root, 'profile') } : sandbox();
  mkdirSync(s.workspaces, { recursive: true });
  // Témoin posé une seule fois, à la fin : un espace inachevé n'est jamais pris pour un espace rempli.
  if (readdirSync(s.root).includes('pret')) return s;
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Gros espace');
  await rubrique(page, 'Apparence');
  for (const key of ['pret.flux', 'pret.iterations_courtes']) {
    await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === key).at(-1) });
  }
  const t0 = Date.now();
  await remplir(page);
  process.stderr.write(`\nMESURE | espace rempli en ${Math.round((Date.now() - t0) / 1000)} s\n`);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Gros espace');
  await app.close();
  writeFileSync(join(s.root, 'pret'), new Date().toISOString(), { flag: 'wx' });
  return s;
}

async function remplir(page: Page): Promise<void> {
  const personnes = Array.from({ length: 30 }, (_, i) => `${['Alice', 'Bruno', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo', 'Inès', 'Jules'][i % 10]} ${['Martin', 'Bernard', 'Petit'][Math.floor(i / 10)]}`);
  for (const name of personnes) await api(page, 'people.add', { name });
  const qui = ['Camille Qualité', ...personnes];
  const cles = ['builtin.simple', 'builtin.phases', 'pret.flux', 'pret.iterations_courtes'];
  const auto: string[][] = [];
  for (let p = 0; p <= PROJETS; p++) {
    const grand = p === PROJETS;
    const ids = await page.evaluate(
      async ({ p, name, methodKey, nombre, qui, autres, aujourdhui }) => {
        const b = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown, o?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { message: string; issues?: unknown; details?: unknown } }> } }).projectOs;
        const ok = async <T>(m: string, params?: unknown, o?: unknown): Promise<T> => {
          const r = await b.invoke(m, params, o);
          if (!r.ok) throw new Error(`${name} — ${m} : ${r.error!.message} ${JSON.stringify(r.error!.issues ?? r.error!.details ?? '')}`);
          return r.data as T;
        };
        let graine = 7 + p * 7919;
        const hasard = () => (graine = (graine * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
        const parmi = <T>(a: readonly T[]): T => a[Math.floor(hasard() * a.length)]!;
        const jour = (n: number) => new Date(aujourdhui + n * 86_400_000).toISOString().slice(0, 10);
        const projet = await ok<{ id: string }>('projects.create', { name, code: `P${String(p + 1).padStart(3, '0')}`, methodKey, fields: {} });
        const projectId = projet.id;
        const def = (await ok<{ method: { definition: { objectTypes: { key: string; traits: string[]; fields: { key: string }[] }[] } } }>('projects.get', { id: projectId })).method.definition;
        const type = (trait: string) => def.objectTypes.find((t) => t.traits.includes(trait))?.key;
        const action = type('action')!;
        const champs = new Map(def.objectTypes.map((t) => [t.key, new Set(t.fields.map((f) => f.key))]));
        // Passages possibles, appris une fois par type et par statut.
        type Passage = { to: string; requiresComment?: boolean; ask?: unknown[] };
        const passages = new Map<string, Passage[]>();
        const actions: string[] = [];
        for (let i = 0; i < nombre; ) {
          const { id: batch } = await ok<{ id: string }>('batch.begin');
          for (const fin = Math.min(nombre, i + 250); i < fin; i++) {
            const r = hasard();
            const debut = Math.floor(hasard() * 360) - 270;
            let typeKey = action;
            let fields: Record<string, unknown> = { responsable: parmi(qui), debut: jour(debut), echeance: jour(debut + 3 + Math.floor(hasard() * 20)), description: `Travail à mener avec ${parmi(qui)}. Voir le compte rendu précédent et la liste des points en attente.` };
            if (champs.get(action)!.has('priorite')) fields.priorite = parmi(['basse', 'normale', 'haute']);
            if (r > 0.95 && type('cost')) [typeKey, fields] = [type('cost')!, { montant_prevu: 1000 + Math.floor(hasard() * 9000), montant_engage: Math.floor(hasard() * 9000), responsable: parmi(qui) }];
            else if (r > 0.88) [typeKey, fields] = [type('risk')!, { probabilite: parmi(['rare', 'possible', 'probable', 'quasi_certain']), impact: parmi(['faible', 'modere', 'fort', 'critique']), proprietaire: parmi(qui), echeance_traitement: jour(debut) }];
            else if (r > 0.81) [typeKey, fields] = [type('decision')!, { decideur: parmi(qui), date_decision: jour(debut) }];
            fields = Object.fromEntries(Object.entries(fields).filter(([k]) => champs.get(typeKey)!.has(k)));
            let it = await ok<{ id: string; rev: number; state: string | null }>('items.create', { projectId, typeKey, title: `${parmi(['Préparer', 'Vérifier', 'Rédiger', 'Installer', 'Contrôler', 'Présenter'])} ${parmi(['le dossier', 'la maquette', 'le serveur', 'la formation', 'le budget', 'la réunion', 'le contrat'])} ${i + 1}`, fields }, { batch });
            if (typeKey === action) {
              actions.push(it.id);
              // Ce qui est passé est surtout terminé ; le reste avance un peu.
              for (let pas = debut < -20 ? 4 : Math.floor(hasard() * 2); pas > 0 && it.state; pas--) {
                const cle = `${typeKey} ${it.state}`;
                if (!passages.has(cle)) passages.set(cle, (await ok<Passage[]>('items.availableTransitions', { id: it.id }, { batch })).filter((t) => !t.requiresComment && !/annul|aband|bloqu/.test(t.to)));
                const vers = passages.get(cle)!.at(debut < -20 ? -1 : 0);
                if (!vers) break;
                const suite = await b.invoke('items.transition', { id: it.id, rev: it.rev, to: vers.to }, { batch });
                if (!suite.ok) break;
                it = suite.data as typeof it;
                if (/termin|fait|livr/.test(it.state ?? '')) break;
              }
              if (hasard() < 0.05) await ok('comment.add', { itemId: it.id, text: 'Point fait en réunion, la suite est notée ici.' }, { batch });
              if (actions.length > 1 && hasard() < 0.15) await b.invoke('links.create', { projectId, fromId: it.id, toId: actions[actions.length - 2 - Math.floor(hasard() * Math.min(20, actions.length - 1))], kind: 'depends_on' }, { batch });
              else if (autres.length && hasard() < 0.02) await b.invoke('links.create', { projectId, fromId: it.id, toId: parmi(autres), kind: 'depends_on' }, { batch });
            }
          }
          await ok('batch.commit', { id: batch });
        }
        for (let i = 0; i < 12; i++) await ok('meetings.schedule', { projectId, title: `Point d’avancement ${i + 1}`, date: jour(i * 14 - 120) });
        return actions;
      },
      {
        p,
        name: grand ? GRAND_PROJET : `Projet ${String(p + 1).padStart(3, '0')}`,
        methodKey: grand ? 'builtin.simple' : cles[p % cles.length]!,
        nombre: grand ? GRAND : PAR_PROJET,
        qui,
        autres: auto.flat().slice(-3000),
        aujourdhui: Date.now(),
      },
    );
    auto.push(ids);
  }
}
