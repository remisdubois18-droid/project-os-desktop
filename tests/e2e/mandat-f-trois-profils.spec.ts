/**
 * Tranche X-F2 du mandat D-288 (extension F, EXT-F-4b) sur le produit assemblé : les trois parcours du protocole d'ergonomie
 * (`docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md`) **rejoués automatiquement** sur un même espace d'équipe, en comptant les
 * changements d'écran et les ressaisies. Ce relevé n'est pas l'essai humain : il dit seulement ce que l'interface impose (écrans traversés,
 * valeurs à taper deux fois), jamais ce qu'une personne comprend ou abandonne — cela reste à qualifier avec des personnes réelles.
 *
 * - Auteur de méthode (Aline, Administratrice) : depuis le Studio, nouvelle version de la méthode Atelier, publiée.
 * - Chef de projet (Paul, Responsable de projet) : projet créé avec cette méthode, action en retard, jalon proche, décision confiée à Dora ;
 *   à l'ouverture de « Mon travail », il lit ce qui attend une décision, qui doit agir et quel jalon risque de glisser.
 * - Décideur (Dora, Valideur) : depuis « Mon travail », il ouvre la décision qui l'attend et l'enregistre, sans chercher le projet.
 *
 * Instruments : un « écran » est le titre principal de la page plus la fenêtre ouverte (dialogue) ; chaque geste qui change l'un ou l'autre
 * est compté. Une ressaisie est une valeur tapée une seconde fois, où que ce soit dans le parcours. Les gestes de préparation (comptes,
 * import de la méthode V1 reçue de la DSI) passent par le pont d'API et ne sont pas comptés.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { atelierAvecJalons } from '../helpers/sm22-atelier';
import { isoToday, launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

type Profil = 'auteur' | 'chef de projet' | 'décideur';
interface Releve {
  ecrans: string[];
  changements: number;
  gestes: number;
  ressaisies: string[];
}

/** Relevé des parcours : écrans traversés, gestes, ressaisies, par profil. */
function instruments(page: Page) {
  const releves: Record<Profil, Releve> = {
    auteur: { ecrans: [], changements: 0, gestes: 0, ressaisies: [] },
    'chef de projet': { ecrans: [], changements: 0, gestes: 0, ressaisies: [] },
    décideur: { ecrans: [], changements: 0, gestes: 0, ressaisies: [] },
  };
  const tapees = new Set<string>();
  let dernier = '';
  const ecran = async () =>
    (await page.evaluate(`(() => {
      const h1 = document.querySelector('main h1, .page h1, h1');
      const d = Array.from(document.querySelectorAll('[role="dialog"]')).pop();
      const titre = d ? (d.getAttribute('aria-label') || (d.querySelector('h2') && d.querySelector('h2').textContent) || 'fenêtre') : '';
      return ((h1 && h1.textContent) || '').trim() + (titre ? ' › ' + titre.trim() : '');
    })()`)) as string;
  /** Après un geste : compte un changement d'écran s'il y en a un. */
  const noter = async (profil: Profil) => {
    const r = releves[profil];
    r.gestes++;
    const e = await ecran();
    if (e !== dernier) {
      r.changements++;
      r.ecrans.push(e);
      dernier = e;
    }
  };
  return {
    releves,
    /** Clic compté. */
    async clic(profil: Profil, cible: Locator) {
      await cible.click();
      await page.waitForTimeout(150);
      await noter(profil);
    },
    /** Saisie comptée ; une valeur déjà tapée dans le parcours est une ressaisie. */
    async saisir(profil: Profil, cible: Locator, valeur: string) {
      if (tapees.has(valeur)) releves[profil].ressaisies.push(valeur);
      tapees.add(valeur);
      await cible.fill(valeur);
      await noter(profil);
    },
    async depart() {
      dernier = await ecran();
    },
  };
}

test('EXT-F-4b — trois profils rejoués : auteur de méthode, chef de projet, décideur ; écrans traversés et ressaisies comptés', async () => {
  test.setTimeout(400_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Trois profils');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'TroisProfils'));
  await page.getByLabel('Votre nom').fill('Aline Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Préparation (non comptée) : méthode Atelier V1 reçue de la DSI, équipe de trois comptes.
  await api(page, 'methods.importDefinition', { definition: atelierAvecJalons() });
  const aline = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const WS = { kind: 'workspace' } as const;
  const compte = async (nom: string, preset: string) => {
    const a = await api<{ id: string }>(page, 'access.createAccount', { name: nom });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `${preset} (${nom})`, fromPreset: preset });
    await api(page, 'access.assign', { accountId: a.id, roleId: role.id, scope: WS });
    return a.id;
  };
  const paul = await compte('Paul Girard', 'responsable-projet');
  const dora = await compte('Dora Lefèvre', 'valideur');
  const today = isoToday();
  const m = instruments(page);

  // 1. Auteur de méthode : nouvelle version publiée depuis le Studio.
  await m.depart();
  await m.clic('auteur', nav.getByRole('button', { name: 'Méthodes', exact: true }));
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await m.clic('auteur', page.getByRole('button', { name: /^Nouvelle version de « Méthode Atelier » v1\.0\.0/ }).first());
  await m.clic('auteur', page.getByRole('button', { name: 'Créer le brouillon' }));
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
  await m.clic('auteur', page.getByRole('button', { name: 'Publier…' }).first());
  const publication = page.getByRole('dialog', { name: /^Publier « Méthode Atelier » version 1\.1\.0/ });
  await expect(publication).toBeVisible();
  const reconnaitre = publication.getByRole('checkbox');
  if ((await reconnaitre.count()) > 0) await m.clic('auteur', reconnaitre.first());
  await m.clic('auteur', publication.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }));
  await expect(publication).toBeHidden();
  expect((await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).filter((x) => x.key === 'user.atelier_f2').map((x) => `${x.version}:${x.status}`).sort()).toEqual([
    '1.0.0:published',
    '1.1.0:published',
  ]);

  // 2. Chef de projet : projet, action en retard, jalon proche, décision confiée à Dora ; puis « Mon travail ».
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: paul });
  await expect(page.getByTestId('current-account')).toContainText('Paul Girard');
  await m.depart();
  await m.clic('chef de projet', nav.getByRole('button', { name: 'Projets', exact: true }));
  await m.clic('chef de projet', page.getByRole('button', { name: 'Nouveau projet' }).first());
  await m.clic('chef de projet', page.getByRole('radio', { name: /Méthode Atelier/ }).first());
  await m.clic('chef de projet', page.getByRole('button', { name: 'Continuer' }));
  await m.saisir('chef de projet', page.getByLabel('Nom du projet'), 'Portail des associations');
  await m.clic('chef de projet', page.getByRole('button', { name: 'Créer le projet' }));
  await expect(page.getByRole('heading', { name: /Portail des associations/ })).toBeVisible();
  const dialog = page.getByRole('dialog');
  await m.clic('chef de projet', page.getByRole('button', { name: '+ Action' }));
  await m.saisir('chef de projet', dialog.getByLabel('Titre'), 'Recueillir les besoins des associations');
  await m.saisir('chef de projet', dialog.getByLabel('Échéance'), addDays(today, -3));
  await m.clic('chef de projet', dialog.getByRole('button', { name: 'Créer' }));
  await expect(dialog).toBeHidden();
  const autre = page.getByRole('button', { name: 'Créer un autre type d’élément' });
  await m.clic('chef de projet', autre);
  await m.clic('chef de projet', page.getByRole('menuitem', { name: 'Jalon' }));
  await m.saisir('chef de projet', dialog.getByLabel('Titre'), 'Mise en ligne du portail');
  await m.saisir('chef de projet', dialog.getByLabel('Date du jalon'), addDays(today, 1));
  await m.saisir('chef de projet', dialog.getByLabel('Porteur du jalon'), 'Paul Girard');
  await m.clic('chef de projet', dialog.getByRole('button', { name: 'Créer' }));
  await expect(dialog).toBeHidden();
  await m.clic('chef de projet', autre);
  await m.clic('chef de projet', page.getByRole('menuitem', { name: 'Décision' }));
  await m.saisir('chef de projet', dialog.getByLabel('Titre'), 'Choisir l’hébergeur du portail');
  await m.saisir('chef de projet', dialog.getByLabel('Décideur'), 'Dora Lefèvre');
  await m.saisir('chef de projet', dialog.getByLabel('Date de décision'), addDays(today, 2));
  await m.clic('chef de projet', dialog.getByRole('button', { name: 'Créer' }));
  await expect(dialog).toBeHidden();
  // À l'ouverture de « Mon travail » : ce qui attend une décision, qui doit agir, quel jalon risque de glisser.
  await m.clic('chef de projet', nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await m.clic('chef de projet', page.getByRole('button', { name: 'Tous mes projets' }));
  await expect(page.locator('[data-cockpit="my-work-decisions"]')).toContainText('Choisir l’hébergeur du portail');
  await expect(page.locator('[data-cockpit="my-work-decisions"]')).toContainText('décideur : Dora Lefèvre');
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Recueillir les besoins des associations');
  await expect(page.locator('[data-cockpit="my-work-milestones"]')).toContainText('Mise en ligne du portail');
  await expect(page.locator('[data-cockpit="my-work-milestones"]')).toContainText('responsable : Paul Girard · proche');

  // 3. Décideur : la décision qui l'attend, prise depuis « Mon travail », sans chercher le projet.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: dora });
  await expect(page.getByTestId('current-account')).toContainText('Dora Lefèvre');
  await m.depart();
  await m.clic('décideur', nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  const decisions = page.locator('[data-cockpit="my-work-decisions"]');
  await m.clic('décideur', decisions.getByRole('button', { name: /Choisir l’hébergeur du portail/ }));
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeEnabled();
  await m.clic('décideur', dialog.getByRole('button', { name: 'Enregistrer la décision' }));
  await expect(dialog.locator('[data-state="prise"]')).toBeVisible();
  await m.clic('décideur', dialog.getByRole('button', { name: 'Annuler' }));
  await m.clic('décideur', nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await expect(decisions).not.toContainText('Choisir l’hébergeur du portail');

  // Relevé : aucune ressaisie imposée ; écrans traversés écrits pour la note de livraison (comparés à l'essai humain, à qualifier).
  for (const [profil, r] of Object.entries(m.releves)) {
    console.log(`TROIS-PROFILS | ${profil} : ${r.gestes} gestes, ${r.changements} changements d’écran, ${r.ressaisies.length} ressaisie(s) ; écrans : ${r.ecrans.join(' → ')}`);
  }
  expect(Object.values(m.releves).flatMap((r) => r.ressaisies)).toEqual([]);
  // Le décideur va de « Mon travail » à la décision sans passer par la liste des projets ni par le projet.
  expect(m.releves.décideur.ecrans.some((e) => e.startsWith('Projets'))).toBe(false);
  expect(erreurs).toEqual([]);
  await api(page, 'access.selectAccount', { accountId: aline.currentAccount.id });
  await app.close();
});
