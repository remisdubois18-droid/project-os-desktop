/**
 * F3 étape 6b — leçon 1 (résumé d'événement) : après chaque geste du relais, `portfolio.overview`, `history.list` et le Journal
 * (`backup.auditQuery`) lisent des libellés français, jamais les textes des événements de T3 (nom du destinataire, motif, date
 * saisie) dans un résumé : le motif et le nom ne se lisent que dans `changes`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit, type Station } from './f3-montage';
import { inspectAt, pathIn, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const NAME = 'Destinataire-CANARI-31';
const MOTIVE = 'Motif-CANARI-77';
const DATE = '2026-12-24';
const CANARIES = [NAME, MOTIVE, DATE];
const today = '2026-11-05';

/** Rend ce que le poste lit des événements. */
async function readings(s: Station): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const tryCall = async (key: string, m: string, p: unknown): Promise<void> => {
    try {
      out[key] = JSON.stringify(await call(s.app, m, p));
    } catch (e) {
      out[key] = `refusé:${(e as Error).message.length}`;
    }
  };
  await tryCall('portfolio', 'portfolio.overview', { today });
  await tryCall('history', 'history.list', { projectId: kit.seed.projectId, includeIncomingLinks: true });
  await tryCall('journal', 'backup.auditQuery', { limit: 200 });
  return out;
}

/** Résumés seuls (pas `changes`) : les champs `summary`, `subject`, `lastActivity.summary` des réponses. */
function summariesOf(json: string): string {
  const found: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'changes') continue;
        if (typeof x === 'string' && /summary|subject|label|description/i.test(k)) found.push(x);
        walk(x);
      }
    }
  };
  try {
    walk(JSON.parse(json));
  } catch {
    /* refus : pas de JSON */
  }
  return found.join('\n');
}

describe('F3 — résumé d’événement : aucun texte saisi hors de `changes`', () => {
  it('Paul : don, prolongation, reprise de la main', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: NAME, until: '2026-11-14' });
    await call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: DATE });
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: MOTIVE });
    const seen = await readings(kit.paul);
    for (const [key, text] of Object.entries(seen)) expect(summariesOf(text), `propriétaire ${key}`).not.toMatch(new RegExp(CANARIES.join('|')));
    // Le Journal porte des libellés français, et le motif dans `changes`.
    expect(seen.journal).toContain(MOTIVE);
    expect(seen.journal).toMatch(/Projet donné|Main reprise|Date de fin/);
  });

  it('Marie : reprise sans accord (motif) et mise à jour par un retour — événements qui voyagent', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    await takeAt(pathIn(kit, ordinary), kit.marie, MOTIVE);
    const seen = await readings(kit.marie);
    for (const [key, text] of Object.entries(seen)) expect(summariesOf(text), `propriétaire ${key}`).not.toMatch(new RegExp(CANARIES.join('|')));
    expect(seen.history).toContain(MOTIVE); // le motif ne se lit que dans `changes`
    void inspectAt;
  });
});
