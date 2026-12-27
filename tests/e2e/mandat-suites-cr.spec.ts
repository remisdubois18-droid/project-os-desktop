/**
 * Mandat D-288, tranche suites-cr (CH-392 ; D-310 Q6, Q7, Q8) — les trois gestes dans l'interface assemblée, un poste.
 *
 * Préparation par le pont (déclarée, hors gestes) : espace créé à l'écran ; méthode d'essai « Simple » + type « Réserve »
 * (ouverte, levée), sa liste et une section « Réserves ouvertes » au compte rendu ; projet ; deux réserves au registre ;
 * messagerie d'envoi seul vers le relais SMTP simulé local.
 *
 * Gestes : réunion planifiée (RS-1 et RS-2 inscrites à l'ordre du jour par le pont) ; participants notés, l'un avec une adresse, l'autre
 * sans (Q6) ; RS-2 levée depuis la liste pendant la réunion ; clôture : le brouillon propose « Réserve RS-2 « … » levée le … »
 * sous le point (Q7), Claire la garde ; V1 publiée ; RS-1 levée après la réunion : le compte rendu dit le changement en mots,
 * reste publiable sans régénérer, et la V2 (coquille corrigée) garde RS-1 en « Réserves ouvertes » (Q8). Envoi : « Ajouter les
 * participants » remplit les destinataires connus et dit qui n'a pas d'adresse ; le relais reçoit la V2 à cette adresse.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatDateFr } from '../../src/core/domain/dates';
import { startSimulatedRelay } from '../helpers/simulated/mandat-envois-relais';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { join } from 'node:path';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function methodeReserves(page: Page): Promise<string> {
  const draft = await api<{
    key: string;
    version: string;
    definition: MethodDefinition;
  }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'essai.suites',
    name: 'Méthode des réserves',
  });
  const definition = draft.definition as MethodDefinition & {
    modules?: Record<string, unknown>;
  };
  definition.objectTypes.push({
    key: 'reserve',
    label: 'Réserve',
    pluralLabel: 'Réserves',
    refPrefix: 'RS',
    traits: [],
    workflow: 'reserve',
    fields: [{ key: 'acteur', label: 'Acteur', type: 'text' }],
  } as never);
  definition.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  } as never);
  definition.views.push({
    key: 'reserves',
    label: 'Réserves',
    kind: 'list',
    typeKeys: ['reserve'],
    columns: ['ref', 'title', 'state', 'acteur'],
  } as never);
  definition.modules = {
    ...(definition.modules ?? {}),
    meetings: {
      meetingTypes: [
        {
          key: 'comite',
          label: 'Comité',
          sections: [
            {
              key: 'participants',
              kind: 'participants',
              title: 'Participants',
            },
            { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
            {
              key: 'reserves',
              kind: 'items',
              title: 'Réserves ouvertes',
              items: {
                typeKey: 'reserve',
                states: ['ouverte'],
                fields: ['acteur'],
              },
            },
          ],
        },
      ],
    },
  };
  await api(page, 'methods.updateDraft', {
    key: draft.key,
    version: draft.version,
    definition,
  });
  await api(page, 'methods.publish', {
    key: draft.key,
    version: draft.version,
  });
  return draft.key;
}

/** Réserve levée depuis la liste « Réserves » (fiche de l'élément). */
async function lever(page: Page, ref: string, title: string): Promise<void> {
  await ongletProjet(page, 'Réserves', { exact: true });
  const ligne = page.locator(`.view-list tr[data-item-ref="${ref}"]`);
  await ligne.getByRole('button', { name: title, exact: true }).click();
  const fiche = page.getByRole('dialog');
  await fiche.getByRole('button', { name: 'Levée' }).click();
  await expect(fiche.getByRole('button', { name: 'Levée' })).toHaveCount(0);
  await fiche.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(ligne).toContainText('Levée');
}

const ouvrirReunion = async (page: Page, ref: string): Promise<Locator> => {
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator(`.meetings-row[data-item-ref="${ref}"]`).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const m = page.locator(`.meetings-meeting[data-meeting-ref="${ref}"]`);
  await expect(m).toBeVisible();
  return m;
};

test('suites du compte rendu : adresse facultative et « Ajouter les participants », levée proposée au brouillon, correction qui garde l’état du jour', async () => {
  test.setTimeout(300_000);
  const relay = await startSimulatedRelay();
  relay.open = true;
  const s = sandbox();
  const today = isoToday();
  const problems: string[] = [];
  const { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    // ---- Préparation par le pont.
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Suites');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Suites'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Suites');
    const methodKey = await methodeReserves(page);
    const projectId = (
      await api<{ id: string }>(page, 'projects.create', {
        name: 'Tablettes',
        methodKey,
        fields: {},
      })
    ).id;
    await api(page, 'items.create', {
      projectId,
      typeKey: 'reserve',
      title: 'Test hors ligne non fait',
      fields: { acteur: 'Marie Martin' },
    });
    await api(page, 'items.create', {
      projectId,
      typeKey: 'reserve',
      title: 'Housses manquantes',
      fields: { acteur: 'Paul Durand' },
    });
    await api(page, 'connectors.mailCreate', {
      projectId,
      label: 'Relais de la maison',
      smtp: {
        host: '127.0.0.1',
        port: relay.port,
        security: 'none',
        username: '',
        from: 'projet@exemple.test',
      },
    });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Tablettes');

    // ---- Réunion planifiée.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const plan = page.getByRole('dialog');
    await plan.getByLabel('Objet').fill('Comité de suivi');
    await plan.getByLabel('Date de la réunion').fill(today);
    await plan.getByRole('button', { name: 'Planifier' }).click();
    await expect(plan).toBeHidden();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await expect(r1).toBeVisible();
    // Inscription des deux réserves à l'ordre du jour par le pont (préparation déclarée : le geste est couvert par tablettes-e2e).
    const meetingId = (
      await api<{ item: { id: string } }[]>(page, 'meetings.list', {
        projectId,
      })
    )[0]!.item.id;
    for (const r of await api<{ id: string }[]>(page, 'items.list', {
      projectId,
      typeKeys: ['reserve'],
    }))
      await api(page, 'meetings.addAgendaPoint', { meetingId, itemId: r.id });
    await expect(r1.locator('.meetings-agenda li', { hasText: 'RS-2' })).toBeVisible();

    // ---- Q6 : participants, l'un avec une adresse (facultative), l'autre sans.
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await r1.getByLabel('Nom du participant').fill('Marie Martin');
    await r1.getByText('Rôle, adresse et présence', { exact: true }).click();
    await r1.getByLabel('Adresse électronique (facultative)').fill('marie.martin@exemple.test');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(r1.locator('tr[data-participant="Marie Martin"]')).toBeVisible();
    await r1.getByLabel('Nom du participant').fill('Directrice générale des services');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    const dgs = r1.locator('tr[data-participant="Directrice générale des services"]');
    await expect(dgs).toBeVisible();
    await expect(r1.getByLabel('Adresse de Marie Martin')).toHaveValue('marie.martin@exemple.test');
    await expect(r1.getByLabel('Adresse de Directrice générale des services')).toHaveValue('');
    // Adresse ajoutée puis retirée depuis la liste : le participant reste valable sans adresse.
    await r1.getByLabel('Adresse de Directrice générale des services').fill('dgs@exemple.test');
    await r1
      .getByRole('button', {
        name: 'Enregistrer l’adresse de Directrice générale des services',
      })
      .click();
    await expect(
      r1.getByRole('button', {
        name: 'Enregistrer l’adresse de Directrice générale des services',
      }),
    ).toHaveCount(0);
    await r1.getByLabel('Adresse de Directrice générale des services').fill('');
    await r1
      .getByRole('button', {
        name: 'Enregistrer l’adresse de Directrice générale des services',
      })
      .click();
    await expect(
      r1.getByRole('button', {
        name: 'Enregistrer l’adresse de Directrice générale des services',
      }),
    ).toHaveCount(0);
    const participants = await api<{
      participants: { name: string; email: string | null }[];
    }>(page, 'meetings.get', { meetingId });
    expect(participants.participants.map((p) => [p.name, p.email])).toEqual([
      ['Marie Martin', 'marie.martin@exemple.test'],
      ['Directrice générale des services', null],
    ]);
    await shot(page, 'mandat-suites-cr-01-participants', {
      hideNotifications: true,
    });

    // ---- Q7 : RS-2 levée depuis la liste pendant la réunion ; clôture ; le brouillon propose la ligne sous le point.
    await lever(page, 'RS-2', 'Housses manquantes');
    let m = await ouvrirReunion(page, 'R-1');
    await m.getByRole('button', { name: 'Fiche et statut' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tenue', exact: true }).click();
    await fermerFiche(page.getByRole('dialog'));
    await expect(m.locator('[data-meeting-state="held"]')).toBeVisible();
    await m.getByRole('tab', { name: 'Compte rendu' }).click();
    const levee = `Réserve RS-2 « Housses manquantes » levée le ${formatDateFr(today)}`;
    await expect(m.getByLabel('Faits et échanges')).toHaveValue(`1. RS-1 — Test hors ligne non fait\n\n2. RS-2 — Housses manquantes\n   ${levee}`);
    await expect(m.getByLabel('Réserves ouvertes')).toHaveValue('- RS-1 Test hors ligne non fait (Acteur : Marie Martin) — état : Ouverte');
    await shot(page, 'mandat-suites-cr-02-levee-proposee', {
      hideNotifications: true,
    });
    await m.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(m.locator('details[data-version="1"]')).toContainText('Figée');
    await expect(m.locator('details[data-version="1"]')).toContainText(levee);
    await expect(m.locator('[data-day-state="same"]')).toContainText('Rien n’a changé depuis.');

    // ---- Q8 : RS-1 levée après la réunion ; la correction garde l'état du jour, le changement est dit en mots.
    await lever(page, 'RS-1', 'Test hors ligne non fait');
    m = await ouvrirReunion(page, 'R-1');
    await m.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(m.locator('[data-day-state="changed"]')).toContainText('RS-1 « Test hors ligne non fait » ne figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée).');
    await expect(m.locator('[data-source-changed]')).toHaveCount(0);
    await expect(m.getByLabel('Réserves ouvertes')).toHaveValue(/RS-1 Test hors ligne non fait/);
    // Ctrl+S sans cesser d'écrire : le brouillon se recharge sous les doigts, la saisie et le curseur restent (recette Windows du 22/12/2026).
    const faits = m.getByLabel('Faits et échanges');
    const motif = m.getByLabel('Motif de la correction');
    // Ordinateur lent : la copie de secours est lue alors que la personne a déjà tapé plus loin (recette Windows du 25/12/2026).
    const lenteur = await page.context().newCDPSession(page);
    await lenteur.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await faits.fill('2. RS-2 — Housses manquantes ');
    await page.keyboard.press('Control+s');
    await page.keyboard.type('(coquille corrigée)', { delay: 15 });
    await expect(faits).toHaveValue('2. RS-2 — Housses manquantes (coquille corrigée)');
    await faits.press('Enter');
    await page.keyboard.insertText(`   ${levee}`);
    await motif.click();
    await page.keyboard.type('Coq', { delay: 15 });
    await page.keyboard.press('Control+s');
    await page.keyboard.type('uille', { delay: 15 });
    await expect(motif).toHaveValue('Coquille');
    await lenteur.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await lenteur.detach();
    await expect(m.getByRole('button', { name: 'Enregistrer les corrections' })).toBeDisabled();
    await m.getByRole('button', { name: 'Valider la version 2' }).click();
    const v2 = m.locator('details[data-version="2"]');
    await expect(v2).toContainText('Figée');
    // Ce qui a été tapé est enregistré et publié : rien n'est annoncé comme « retrouvé ».
    await expect(m.getByText('Saisie non enregistrée retrouvée')).toHaveCount(0);
    await expect(v2).toContainText('RS-1 Test hors ligne non fait');
    await shot(page, 'mandat-suites-cr-03-etat-du-jour', {
      hideNotifications: true,
    });

    // ---- Q6 : « Ajouter les participants » à l'envoi : adresse connue reprise, participant sans adresse dit en mots.
    const panel = m.locator('[data-mailsend-meeting]');
    await panel.getByLabel('Destinataires').fill('direction@exemple.test');
    await panel.getByRole('button', { name: 'Ajouter les participants' }).click();
    await expect(panel.getByLabel('Destinataires')).toHaveValue('direction@exemple.test, marie.martin@exemple.test');
    await expect(panel.locator('[data-add-participants-notice]')).toHaveText('1 adresse ajoutée aux destinataires. 1 participant n’a pas d’adresse : Directrice générale des services.');
    // Second clic : aucun doublon.
    await panel.getByRole('button', { name: 'Ajouter les participants' }).click();
    await expect(panel.getByLabel('Destinataires')).toHaveValue('direction@exemple.test, marie.martin@exemple.test');
    await panel.getByLabel('Compte rendu à joindre').selectOption('2');
    await panel.getByLabel('Format de la pièce jointe').selectOption('html');
    await panel.getByRole('button', { name: 'Voir le message exact' }).click();
    const preview = panel.getByLabel('Message exact');
    await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v2.html');
    expect(relay.received).toHaveLength(1);
    expect(relay.received[0]!.to).toEqual(['direction@exemple.test', 'marie.martin@exemple.test']);
    await shot(page, 'mandat-suites-cr-04-envoi', { hideNotifications: true });

    // Relance 1 : choix explicite « Reprendre l'état d'aujourd'hui » en régénérant ; RS-1 sort des « Réserves ouvertes ».
    await m.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
    await m.getByLabel(/Reprendre l’état d’aujourd’hui des éléments liés/).check();
    await m.getByRole('button', { name: 'Confirmer la régénération' }).click();
    await expect(m.getByLabel('Réserves ouvertes')).toHaveValue('');
    await expect(m.locator('[data-day-state="same"]')).toContainText('repris à votre demande');

    // Journal de la réunion : jamais l'adresse d'un participant en clair (la trace d'envoi garde ses destinataires, règle des envois).
    const journal = JSON.stringify(
      (
        await api<{ entityKind: string }[]>(page, 'history.list', {
          projectId,
          limit: 500,
        })
      ).filter((e) => e.entityKind === 'meeting'),
    );
    expect(journal).toContain('(adresse retirée)');
    expect(journal).not.toContain('marie.martin@exemple.test');
    expect(journal).not.toContain('dgs@exemple.test');
    expect(problems).toEqual([]);
  } finally {
    await app.close();
    await relay.close();
  }
});
