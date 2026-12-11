/**
 * Mandat D-288, tranche X-S, ligne S32-b — épreuve d'accès limité : un invité d'une réunion, ou un membre sans le module Documents,
 * fait la même recherche et n'obtient ni titre, ni extrait, ni numéro de version, ni état de visa du procès-verbal, ni par la
 * recherche globale, ni par `documents.search`, ni par ses rappels. Espace d'équipe simulé sur un seul poste, trois comptes :
 * l'administratrice (sponsor), un membre qui lit les actions seulement, une invitée de la réunion « Comité » (aucun rôle).
 *
 * Preuve par **jumeaux** (modèle `t10-recherche-droits`) : deux espaces identiques à ceci près qu'un seul contient le PV (deux
 * versions, un visa) ; la réponse de chaque compte est la même, identifiants mis à part. En V1 (D-289, Q4), la famille « Documents »
 * n'est proposée à personne dans un espace d'équipe (choix de la session, à confirmer). La partie « export du dossier » de la ligne
 * est reportée avec S36-a (hors de cette tranche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { SearchResult } from '../../src/core/contracts/api/search';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { computeReminders, type ReminderProject } from '../../src/core/reminders/compute';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});

const PHRASE = 'Le bordereau trimestriel des cotisations est transmis sans écart.';
const TITLE = 'PV de recette confidentiel';
const TODAY = '2026-12-07';
/** Ce que l'invitée et le membre ne doivent jamais voir, sous aucune forme. */
const SECRETS = [TITLE, 'confidentiel', 'trimestriel', 'cotisations', 'remplacé', 'Procès', 'Version 1', 'Version 2', 'visa', 'DOC-'];
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WS = { kind: 'workspace' } as const;

async function world(withPv: boolean) {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Refonte paie', code: 'PAI', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le bordereau de paie', fields: { echeance: '2026-11-02' } });
  const { meeting } = await app.call('meetings.schedule', { projectId: project.id, title: 'Comité bordereau de paie', date: '2026-12-01' });
  if (withPv) {
    const path = writeDocx(join(env.root, 'pv.docx'), [p('Procès-verbal'), p(PHRASE), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join(''), 'En-tête');
    const d = await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: path, title: TITLE, fields: { echeance: '2026-11-01' } });
    const opened = await app.call('docReview.open', { documentId: d.item.id, versionId: d.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }] });
    await app.call('docReview.inscribeVisa', { reviewerId: opened.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel' });
    const native = await app.call('documents.readNative', { documentId: d.item.id });
    const at = native.blocks.findIndex((b) => b.kind === 'text' && b.text.includes('bordereau'));
    const edits: NativeEditBlock[] = native.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    edits[at] = { kind: 'text', text: 'Texte remplacé en version 2.', from: at };
    await app.call('documents.saveNativeVersion', { documentId: d.item.id, baseVersion: 1, blocks: edits });
  }
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const member = await app.call('access.createAccount', { name: 'Membre' });
  const role = await app.call('access.createRole', { name: 'Actions seulement', permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }] });
  await app.call('access.assign', { accountId: member.id, roleId: role.id, scope: WS });
  const guest = await app.call('access.createAccount', { name: 'Invitée' });
  await app.call('meetings.addParticipant', { meetingId: meeting.id, accountId: guest.id });
  return { app, project, accounts: { sponsor: owner.id, membre: member.id, invitee: guest.id } };
}

type Who = 'sponsor' | 'membre' | 'invitee';
const QUERIES = ['bordereau', 'bordereau trimestriel cotisations', 'confidentiel', 'recette', 'paie', 'texte remplacé', 'procès verbal'];

/** Réponse sans identifiants : ce que la personne voit. */
const seen = (r: SearchResult) => ({
  hits: r.hits.map((h) => ({ kind: h.kind, title: h.title, ref: h.ref, type: h.typeLabel, state: h.state, project: h.projectName, snippet: h.snippet, field: h.snippetField })),
  total: r.total,
  more: r.more,
  capped: r.capped,
});

/** Rappels du compte : calculés sur ce que ses appels lui rendent (`projects.list`, `projects.get`, `items.list`), comme l'écran. */
async function reminders(app: BackendApp): Promise<unknown> {
  const inputs: ReminderProject[] = [];
  const list = await app.call('projects.list').catch(() => [] as ProjectSummary[]);
  for (const s of list) {
    try {
      const detail = await app.call('projects.get', { id: s.id });
      const items = await app.call('items.list', { projectId: s.id });
      inputs.push({ id: s.id, name: s.name, definition: detail.method.definition, items });
    } catch {
      // projet non lisible en entier : rien n'en est tiré (comme l'écran, qui ne fait pas l'appel)
    }
  }
  return computeReminders(inputs, TODAY);
}

async function observe(app: BackendApp, accountId: string, projectId: string) {
  await app.call('access.selectAccount', { accountId });
  const searches: Record<string, unknown> = {};
  for (const q of QUERIES) {
    for (const flags of [{}, { kinds: ['document' as const] }, { includeArchived: true, includeTrash: true }]) {
      searches[`${q}|${JSON.stringify(flags)}`] = seen(await app.call('search.run', { query: q, ...flags }));
    }
  }
  const docSearch = await app.call('documents.search', { projectId, query: 'bordereau' }).then(
    (r) => ({ ok: true as const, n: r.length, text: JSON.stringify(r.map((h) => ({ title: h.document.item.title, excerpt: h.excerpt }))) }),
    (e: { code?: string }) => ({ ok: false as const, code: e.code }),
  );
  return { searches, docSearch, reminders: JSON.stringify(await reminders(app)) };
}

describe('S32-b — invitée et membre sans le module Documents : rien du PV, réponse identique avec ou sans lui', () => {
  it('jumeaux : chaque compte obtient la même réponse ; personne n’a de ligne « Documents » en équipe ; ni titre ni extrait du PV', async () => {
    const results: Record<Who, Awaited<ReturnType<typeof observe>>>[] = [];
    for (const withPv of [false, true]) {
      const w = await world(withPv);
      const out = {} as Record<Who, Awaited<ReturnType<typeof observe>>>;
      for (const who of ['sponsor', 'membre', 'invitee'] as Who[]) out[who] = await observe(w.app, w.accounts[who], w.project.id);
      results.push(out);
    }
    const [without, withPv] = results as [Record<Who, Awaited<ReturnType<typeof observe>>>, Record<Who, Awaited<ReturnType<typeof observe>>>];
    for (const who of ['membre', 'invitee'] as Who[]) {
      // Recherche globale et rappels : identiques avec ou sans le PV.
      expect(withPv[who].searches, who).toEqual(without[who].searches);
      expect(withPv[who].reminders, who).toEqual(without[who].reminders);
      // `documents.search` : refusé à l'invitée et au membre (module Documents non accordé), dans les deux mondes.
      expect(withPv[who].docSearch, who).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(without[who].docSearch, who).toEqual({ ok: false, code: 'FORBIDDEN' });
      // Les valeurs rendues seulement (les clés de l'essai citent les mots tapés).
      const all = JSON.stringify([Object.values(withPv[who].searches), withPv[who].docSearch, withPv[who].reminders]);
      for (const secret of SECRETS) expect(all.includes(secret), `${who} : « ${secret} »`).toBe(false);
    }
    // Les réponses ne sont pas vides : l'invitée retrouve la réunion par son titre, le membre l'action.
    expect(JSON.stringify(withPv.invitee.searches)).toContain('Comité bordereau de paie');
    expect(JSON.stringify(withPv.membre.searches)).toContain('Relancer le bordereau de paie');
    expect(JSON.stringify(withPv.membre.searches)).not.toContain('Comité bordereau de paie');
    // En équipe, aucune ligne « Documents » pour personne, même pour l'administratrice (choix de la session, Q4).
    for (const who of ['sponsor', 'membre', 'invitee'] as Who[]) {
      for (const r of Object.values(withPv[who].searches) as ReturnType<typeof seen>[]) expect(r.hits.filter((h) => h.kind === 'document'), who).toEqual([]);
    }
    // Contrôle positif : l'administratrice lit le PV ailleurs (onglet Documents, rappels) ; la garde ne cache rien de plus.
    expect(withPv.sponsor.docSearch).toMatchObject({ ok: true });
    expect(withPv.sponsor.reminders).toContain(TITLE);
    expect(without.sponsor.reminders).not.toContain(TITLE);
  });
});
