/**
 * Chantier Q — droits en mode équipe (UC-36) : balayage de toutes les capacités du catalogue.
 * Un compte **sans aucune attribution** appelle chaque méthode qui n'est pas « toujours permise », avec des paramètres
 * valides générés depuis le contrat (projet et objet réels d'un autre compte). Attendu : refus `FORBIDDEN` avant toute
 * exécution. Tout autre résultat est consigné (`test-results/qualite/balayage-droits.json`) puis examiné à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { RECORDING_SHARE_CAPTURED_METHODS, RECORDING_SHARE_READ_METHODS } from '../../src/core/contracts/api/recordingShares';
import { api, apiRaw, createWorkspace, launch, sandbox } from './aides';
import { sample } from './params';

/**
 * Méthodes du contrat sans gestionnaire livré (LIV-20261002-1135-Q, lot K-14) : elles répondent `UNSUPPORTED` avant tout
 * contrôle, ce qui est voulu. Liste fermée importée du contrat, jamais recopiée : la classe « non livrée » ne vaut que pour
 * elles et se resserre d'elle-même quand M livre ses gestionnaires ; toute autre méthode `UNSUPPORTED` reste un échec.
 * Suite (MC31-Q-1, choix réversible de la coordination) : à la livraison des gestionnaires `recordingShares.*` par M,
 * cette exemption est retirée (toute méthode `UNSUPPORTED` refait échouer le balayage).
 */
const NON_LIVREES: ReadonlySet<string> = new Set<string>([...RECORDING_SHARE_CAPTURED_METHODS, ...RECORDING_SHARE_READ_METHODS]);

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
    const outcome = r.ok ? 'EXÉCUTÉE' : r.code === 'FORBIDDEN' ? 'refusée' : r.code === 'UNSUPPORTED' && NON_LIVREES.has(cap.method) ? 'non livrée (UNSUPPORTED)' : `autre (${r.code})`;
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

function report(name: string, data: object, results: Result[]): Result[] {
  mkdirSync('test-results/qualite', { recursive: true });
  writeFileSync(`test-results/qualite/${name}.json`, JSON.stringify({ ...data, results }, null, 2));
  const key = (r: Result) => r.outcome.replace(/\(.*\)/, '(…)');
  const summary = results.reduce<Record<string, number>>((acc, r) => ((acc[key(r)] = (acc[key(r)] ?? 0) + 1), acc), {});
  console.log(`${name} :`, JSON.stringify(summary));
  return results;
}

test('compte sans attribution : toute capacité non « toujours permise » est refusée avant exécution', async () => {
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

  const results = await balayer(page, capabilities, { projectId: beta.id, itemId: item.id, __path: join(s.root, 'sortie.csv') }, 'Bob');
  report('balayage-droits', { alpha: alpha.id, beta: beta.id, item: item.id }, results);
  const suspects = results.filter((r) => r.outcome !== 'refusée' && !r.outcome.startsWith('non sondé') && !r.outcome.startsWith('non livrée'));
  for (const r of suspects) console.log(`  ${r.outcome} — ${r.method} — ${r.message ?? ''}`);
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
  expect(results.filter((x) => x.outcome === 'EXÉCUTÉE' && x.nature !== 'read').every((x) => JSON.stringify(x.params).includes(alpha.id))).toBe(true);

  await app.close();
});
