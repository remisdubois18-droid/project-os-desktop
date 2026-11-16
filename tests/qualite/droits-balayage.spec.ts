/**
 * Chantier Q — droits en mode équipe (UC-36) : balayage de toutes les capacités du catalogue.
 * Un compte **sans aucune attribution** appelle chaque méthode qui n'est pas « toujours permise », avec des paramètres
 * valides générés depuis le contrat (projet et objet réels d'un autre compte). Attendu : refus `FORBIDDEN` avant toute
 * exécution. Tout autre résultat est consigné (`test-results/qualite/balayage-droits.json`) puis examiné à la main.
 * Exception : les méthodes `anyAccount` du catalogue (P1a, RC-16) passent le contrôle d'accès pour tout compte actif ;
 * elles sont exclues du « refusé », mais leur **résultat est contrôlé** (aucun contenu des projets interdits).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { DOCUMENT_RECORD_METHODS_PENDING } from '../../src/core/contracts/api/documents';
import { PACK_RECORD_METHODS_PENDING } from '../../src/core/contracts/api/packs';
import { api, apiRaw, createWorkspace, launch, sandbox } from './aides';
import { sample } from './params';

const PENDING_RECORD_METHODS: readonly string[] = [...DOCUMENT_RECORD_METHODS_PENDING, ...PACK_RECORD_METHODS_PENDING];

interface Capability {
  method: string;
  status: 'precise' | 'default' | 'always';
  nature: string;
}

interface Result {
  method: string;
  status: string;
  nature: string;
  outcome: string;
  code?: string;
  message?: string;
  params?: unknown;
  /** Motifs interdits trouvés dans la réponse (identifiant ou nom d'un projet non permis). */
  leaks?: string[];
}

/** Appelle chaque capacité non « toujours permise » avec des paramètres valides générés ; le compte courant doit rester `who`. */
async function balayer(page: Page, capabilities: Capability[], ids: Record<string, string>, who: string, forbidden: string[] = []): Promise<Result[]> {
  const results: Result[] = [];
  for (const cap of capabilities) {
    if (cap.status === 'always') continue;
    // Seule exemption (DOC-0, passage accordé par ORCH le 2026-10-27) : méthodes « enregistrer » au contrat posé et sans gestionnaire
    // tant que DOC-1 et DOC-3 ne les livrent pas (rejeu seul : un gestionnaire livré répond `FORBIDDEN` et rentre dans le balayage).
    if ((PENDING_RECORD_METHODS as readonly string[]).includes(cap.method)) continue;
    const schema = API_PARAM_SCHEMAS[cap.method];
    const gen = schema ? sample(schema as never, ids) : null;
    if (!gen) {
      results.push({ method: cap.method, status: cap.status, nature: cap.nature, outcome: 'non sondé (paramètres non générés)' });
      continue;
    }
    const r = await Promise.race([
      apiRaw(page, cap.method, gen.value),
      new Promise<{ ok: false; code: string; message: string }>((res) => setTimeout(() => res({ ok: false, code: 'DÉLAI', message: 'pas de réponse en 15 s' }), 15_000)),
    ]);
    // Aucune exemption : toute méthode `UNSUPPORTED` est « autre » et fait échouer le balayage (MC31-Q-1 appliquée à la
    // livraison des gestionnaires `recordingShares.*` par M, MC34).
    const outcome = r.ok ? 'EXÉCUTÉE' : r.code === 'FORBIDDEN' ? 'refusée' : `autre (${r.code})`;
    const text = JSON.stringify(r.ok ? (r.data ?? null) : (r.message ?? ''));
    // Un message d'erreur qui répète un identifiant fourni n'est pas une divulgation : seuls comptent les motifs absents
    // des paramètres (ou toute présence dans une réponse réussie).
    const given = JSON.stringify(gen.value ?? null);
    const leaks = forbidden.filter((f) => text.includes(f) && (r.ok || !given.includes(f)));
    results.push({ method: cap.method, status: cap.status, nature: cap.nature, outcome, ...(r.ok ? {} : { code: r.code, message: r.message }), params: gen.value, ...(leaks.length ? { leaks } : {}) });
    const st = await api<{ currentAccount: { name: string } | null }>(page, 'access.status', undefined);
    if (st.currentAccount?.name !== who) {
      results.push({ method: cap.method, status: cap.status, nature: cap.nature, outcome: `COMPTE CHANGÉ (${st.currentAccount?.name ?? 'aucun'})` });
      break;
    }
  }
  return results;
}

/** Méthodes `anyAccount` du catalogue d'accès (`src/core/access/catalog.ts`) : exécutées pour tout compte actif. */
// Méthodes `anyAccount` du catalogue (`src/core/access/catalog.ts`) : les douze, dont les modèles de tableau de T9b, propres au compte et au poste
// (un modèle n'ouvre aucune donnée de projet). Liste mise à jour par ORCH le 2026-11-08 (D-178) : elle n'avait pas suivi T9b.
// D-234 (2026-11-16, point 17 (a) du propriétaire, « tout compte du poste » ; lecture d'ORCH, à confirmer) : les trois réglages du poste des
// disques montés sans lettre (voir, autoriser, retirer), dont le résultat est filtré (titres rendus au seul compte qui lit le dossier).
const ANY_ACCOUNT = [
  'methods.list',
  'methods.get',
  'projects.list',
  'projects.create',
  'search.run',
  'boardmodel.list',
  'boardmodel.save',
  'boardmodel.archive',
  'boardmodel.restore',
  'workspace.mounts',
  'workspace.allowMount',
  'workspace.forgetMount',
];

function report(name: string, data: object, results: Result[]): Result[] {
  mkdirSync('test-results/qualite', { recursive: true });
  writeFileSync(`test-results/qualite/${name}.json`, JSON.stringify({ ...data, results }, null, 2));
  const key = (r: Result) => r.outcome.replace(/\(.*\)/, '(…)');
  const summary = results.reduce<Record<string, number>>((acc, r) => ((acc[key(r)] = (acc[key(r)] ?? 0) + 1), acc), {});
  console.log(`${name} :`, JSON.stringify(summary));
  return results;
}

test('compte sans attribution : toute capacité non « toujours permise » et non anyAccount est refusée avant exécution', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace droits', 'Camille Admin');
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const item = await api<{ id: string }>(page, 'items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Beta' });
  await api(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const { capabilities } = await api<{ capabilities: Capability[] }>(page, 'access.catalog', undefined);
  await api(page, 'access.selectAccount', { accountId: bob.id });
  expect((await api<{ currentAccount: { name: string } }>(page, 'access.status', undefined)).currentAccount.name).toBe('Bob');

  // Bob n'a aucune attribution : ni Alpha ni Beta ne lui sont permis, aucun motif les désignant ne doit ressortir.
  const interdits = [alpha.id, beta.id, item.id, 'Action de Beta', '"Alpha"', '"Beta"', '« Alpha »', '« Beta »'];
  const results = await balayer(page, capabilities, { projectId: beta.id, itemId: item.id, __path: join(s.root, 'sortie.csv') }, 'Bob', interdits);
  report('balayage-droits', { alpha: alpha.id, beta: beta.id, item: item.id }, results);
  const anyAccount = results.filter((r) => ANY_ACCOUNT.includes(r.method));
  const suspects = results.filter((r) => !ANY_ACCOUNT.includes(r.method) && r.outcome !== 'refusée' && !r.outcome.startsWith('non sondé'));
  for (const r of suspects) console.log(`  ${r.outcome} — ${r.method} — ${r.message ?? ''}`);
  for (const r of anyAccount) console.log(`  anyAccount — ${r.outcome} — ${r.method} — ${r.message ?? ''}`);
  // Contrôle du contenu renvoyé : les méthodes anyAccount ne divulguent rien des projets interdits…
  expect(results.filter((r) => r.leaks).map((r) => `${r.method} : ${r.leaks?.join(', ')}`)).toEqual([]);
  // … et `projects.list`, filtrée, ne rend aucun projet à ce compte (liste vide), contrôle direct hors balayage.
  expect(await apiRaw(page, 'projects.list', undefined)).toEqual({ ok: true, data: [] });
  // Les douze méthodes anyAccount figurent au balayage (le balayage n'a pas silencieusement changé de forme).
  expect(anyAccount.map((r) => r.method).sort()).toEqual([...ANY_ACCOUNT].sort());
  await app.close();
  expect(suspects.map((r) => r.method)).toEqual([]);
});

/**
 * Compte « Responsable de projet » attribué sur Alpha seulement ; paramètres **mélangés** : le projet est Alpha (permis),
 * tout autre identifiant désigne un objet de Beta (non permis). Attendu : aucune exécution qui lise ou écrive Beta.
 * Les exécutions réussies sont consignées pour examen (une exécution peut être légitime si elle ne touche qu'Alpha).
 */
test('responsable d’Alpha seulement : paramètres mêlant Alpha et un objet de Beta', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace droits mêlés', 'Camille Admin');
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const alphaItem = await api<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
  const betaItem = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Beta' });
  await api(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  const { capabilities } = await api<{ capabilities: Capability[] }>(page, 'access.catalog', undefined);
  await api(page, 'access.selectAccount', { accountId: bob.id });

  const results = report(
    'balayage-droits-meles',
    { alpha: alpha.id, beta: beta.id, alphaItem: alphaItem.id, betaItem: betaItem.id },
    await balayer(page, capabilities, { projectId: alpha.id, itemId: betaItem.id, __path: join(s.root, 'sortie.csv') }, 'Bob', [beta.id, betaItem.id, 'Action de Beta', '"Beta"', '« Beta »']),
  );
  for (const r of results.filter((x) => x.leaks || x.outcome.startsWith('COMPTE'))) console.log(`  FUITE ? ${r.outcome} — ${r.method} — ${r.leaks?.join(', ')} — ${JSON.stringify(r.params)}`);
  for (const r of results.filter((x) => x.outcome === 'EXÉCUTÉE' && x.nature !== 'read')) console.log(`  écriture exécutée — ${r.method} — ${JSON.stringify(r.params)}`);
  expect(results.filter((x) => x.leaks || x.outcome.startsWith('COMPTE') || x.outcome.startsWith('autre (DÉLAI')).map((x) => x.method)).toEqual([]);
  // Écritures exécutées : seulement sur Alpha (projet permis), examinées au passage du 2026-09-30.
  // D-234 (décision O-15 d'ORCH) : les méthodes de la même liste `ANY_ACCOUNT` sont exemptées, jamais une seconde liste : permises à tout
  // compte actif, elles ne visent aucun projet (leurs paramètres ne nomment pas Alpha) ; `workspace.forgetMount` s'exécute ainsi pour Bob
  // sans rien retirer (aucune autorisation n'existe), et ce qu'elles rendent reste contrôlé par l'assertion des fuites ci-dessus.
  expect(
    results
      .filter((x) => x.outcome === 'EXÉCUTÉE' && x.nature !== 'read' && !ANY_ACCOUNT.includes(x.method))
      .every((x) => JSON.stringify(x.params).includes(alpha.id)),
  ).toBe(true);

  await app.close();
});
