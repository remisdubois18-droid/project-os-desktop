/**
 * Chantier SAV-ANON-COURRIELS — outils communs des essais de l'export anonymisé (`sav-anon-*.test.ts`) : espace d'équipe
 * réel (« exportateur » et « Bernard », administrateur, qui saisit les données), comptes et envois par l'API réelle contre
 * les serveurs simulés existants, export déchiffré et relu. Aucune écriture directe dans les tables de traces.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { buildExportAnonymizer, FICTITIOUS_DOMAIN, type ExportAnonymizer } from '../../src/backend/modules/backup/anonymize';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import type { SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import type { SimulatedMail } from '../helpers/simulated/mail-server';
import { testEnv, type TestEnv } from '../helpers/backend';

export const PW = 'mot-de-passe-de-test';
/** Adresse fictive de l'export anonymisé, entière. */
export const FICTITIOUS = new RegExp(`^personne-\\d+@${FICTITIOUS_DOMAIN.replace(/\./g, '\\.')}$`);
export const PSEUDONYM = /^Personne \d+$/;

export interface Dump {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}
export interface ExportedEvent {
  entityKind: string;
  entityId: string;
  action: string;
  actorName: string;
  data: { title?: string; summary?: string; ref?: string } & Record<string, unknown>;
}
export interface Exported {
  raw: string;
  doc: { anonymized?: boolean; tables: Dump[]; events: ExportedEvent[]; items: { title: string; fields: Record<string, unknown> }[]; documentation: Record<string, string> };
  table(name: string): Dump;
  /** Événements d'un genre, chacun en texte (titre, résumé, données). */
  eventsOf(kind: string): ExportedEvent[];
}

export interface Space {
  env: TestEnv;
  app: BackendApp;
  projectId: string;
  /** Profil du poste, devenu le premier compte de l'équipe. */
  creator: { id: string; name: string };
  /** Compte qui exporte (le profil du poste, ou un troisième compte). */
  exporter: { id: string; name: string };
  bernardId: string;
  sorties: string;
  /** Compte actif : l'exportateur (avant un export) ou Bernard (pour saisir). */
  as(who: 'exporter' | 'bernard'): Promise<void>;
  exported(anonymize: boolean): Promise<Exported>;
}

/**
 * Espace d'équipe neuf : méthode « hybride » (champ `responsable` de genre personne), Bernard actif à la sortie.
 * `before` : saisies faites **avant** le passage en équipe, par le profil du poste (l'assistant ne remplit un champ qu'en
 * espace individuel). `exporter: 'third'` : l'export est fait par un troisième compte (« Exportatrice »), si bien que le
 * profil du poste est lui aussi « un autre compte » ; par défaut, l'exportateur est le profil du poste.
 */
export async function openSpace(opts: { before?: (app: BackendApp, projectId: string) => Promise<void>; exporter?: 'creator' | 'third' } = {}): Promise<Space> {
  const env = testEnv();
  const app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'pret.hybride' })).id;
  await opts.before?.(app, projectId);
  const creator = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
  const account = async (name: string) => {
    const a = await app.call('access.createAccount', { name });
    await app.call('access.assign', { accountId: a.id, roleId: admin.id, scope: { kind: 'workspace' } });
    return a;
  };
  const bernard = await account('Bernard');
  const exporter = opts.exporter === 'third' ? await account('Exportatrice') : creator;
  await app.call('access.selectAccount', { accountId: bernard.id });
  const sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  let n = 0;
  const as = async (who: 'exporter' | 'bernard') => void (await app.call('access.selectAccount', { accountId: who === 'exporter' ? exporter.id : bernard.id }));
  const exported = async (anonymize: boolean): Promise<Exported> => {
    await as('exporter');
    const dest = join(sorties, `${anonymize ? 'anonyme' : 'clair'}-${(n += 1)}.json`);
    await app.call('backup.exportData', { destination: dest, password: PW, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
    const raw = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const doc = JSON.parse(raw) as Exported['doc'];
    await as('bernard');
    return {
      raw,
      doc,
      table: (name) => {
        const t = doc.tables.find((x) => x.name === name);
        if (!t) throw new Error(`table absente de l’export : ${name}`);
        return t;
      },
      eventsOf: (kind) => doc.events.filter((e) => e.entityKind === kind),
    };
  };
  return { env, app, projectId, creator: { id: creator.id, name: creator.name }, exporter: { id: exporter.id, name: exporter.name }, bernardId: bernard.id, sorties, as, exported };
}

/** Relie un compte Microsoft 365 chez le faux fournisseur (le compte actif en devient le propriétaire). */
export async function linkM365(app: BackendApp, sim: SimulatedM365, label: string) {
  const a = await app.call('connectors.m365Create', { label, clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
  for (let i = 0; i < 300; i++) {
    const now = (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!;
    if (now.state !== 'pending') return now;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

export async function m365Mail(app: BackendApp, input: { id: string; projectId: string; to: string[]; subject: string; body?: string }) {
  const full = { body: 'Bonjour.', ...input };
  const preview = await app.call('connectors.m365MailPreview', full);
  return app.call('connectors.m365MailSend', { ...full, fingerprint: preview.fingerprint, consent: true });
}

export async function m365Invite(app: BackendApp, input: { id: string; projectId: string; attendees: string[]; subject: string }) {
  const full = { body: 'Ordre du jour.', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', ...input };
  const preview = await app.call('connectors.m365InvitePreview', full);
  return app.call('connectors.m365InviteSend', { ...full, fingerprint: preview.fingerprint, consent: true });
}

/** Compte de messagerie (IMAP/SMTP simulés), mot de passe au coffre. */
export async function mailAccount(app: BackendApp, mail: SimulatedMail, projectId: string, label: string, from = 'expediteur.projet@exemple.test') {
  const a = await app.call('connectors.mailCreate', {
    projectId,
    label,
    imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from },
  });
  return app.call('connectors.mailSetSecret', { id: a.id, secret: mail.password });
}

export async function mailSend(app: BackendApp, input: { id: string; to: string[]; subject: string; body?: string }) {
  const full = { body: 'Bonjour.', ...input };
  const preview = await app.call('connectors.mailPreviewSend', full);
  return app.call('connectors.mailSend', { ...full, fingerprint: preview.fingerprint, consent: true });
}

export function resetMail(mail: SimulatedMail): void {
  mail.inbox.length = 0;
  mail.imapLog.length = 0;
  mail.smtpLog.length = 0;
  mail.received.length = 0;
  mail.fail = {};
  mail.mode = {};
}

/** Liste JSON rangée en texte, relue (échoue si ce n'est plus une liste de textes). */
export function listOf(v: unknown): string[] {
  expect(typeof v).toBe('string');
  const list = JSON.parse(v as string) as unknown;
  expect(Array.isArray(list)).toBe(true);
  for (const x of list as unknown[]) expect(typeof x).toBe('string');
  return list as string[];
}

/** Aucune des valeurs, sous aucune casse, dans le texte. */
export function expectAbsent(text: string, values: readonly string[], where = 'export anonymisé'): void {
  const folded = text.toLowerCase();
  const found = values.filter((v) => folded.includes(v.toLowerCase()));
  expect(found, `valeurs encore en clair dans ${where}`).toEqual([]);
}

/**
 * Aide de l'export bâtie sur la session réelle de l'espace, avec des tables ligne à ligne **données par l'essai** (formes
 * que l'API refuse à l'entrée ou qu'un essai ne peut pas produire : copie restaurée, version plus ancienne, chemin Windows).
 * Les sections structurées sont vides ; l'annuaire des comptes est celui de l'espace.
 */
export function anonymizerOver(app: BackendApp, tables: Dump[], more: Partial<Parameters<typeof buildExportAnonymizer>[1]> = {}): ExportAnonymizer {
  return buildExportAnonymizer(app.requireSession(), { methods: [], projects: [], items: [], links: [], proposals: [], events: [], tables, ...more });
}

/** Table ligne à ligne faite de lignes données (colonnes : celles de la première ligne). */
export const dump = (name: string, rows: Record<string, unknown>[]): Dump => ({ name, columns: Object.keys(rows[0] ?? {}), rows });

/** Personne citée dans un champ « personne » et dans la liste des personnes. */
export const PERSON = 'Mia Durand-Vasseur';

/** Liste des personnes : une personne et son autre écriture (fusion confirmée), un refus mémorisé pour deux écritures voisines. */
export async function seedPeople(app: BackendApp): Promise<void> {
  await app.call('people.add', { name: PERSON });
  await app.call('people.add', { name: 'Ana Prestataire' });
  await app.call('people.merge', { keep: 'Ana Prestataire', absorb: 'A. Prestataire', confirmed: true });
  await app.call('people.markDistinct', { names: ['Jean Martin', 'J. Martin'] });
}

const ASSISTANT_KEY = 'sk-cle-factice-SAVANON-0001';
export const assistantServerOptions = { key: ASSISTANT_KEY };

/**
 * Assistant (serveur simulé, sur la boucle locale) : connexion activée, remplissage d'un champ, demande de formule, puis
 * réglage et accord des données de l'IA. Rend l'élément rempli.
 */
export async function seedAssistant(app: BackendApp, server: { base: { openai: string }; set(o: { mode: 'ok'; delayMs: number; reply: () => string }): void }, projectId: string): Promise<{ itemId: string; configId: string }> {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: ASSISTANT_KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'administration'] });
  const itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: `Relancer le prestataire avec ${PERSON}`, fields: { description: 'Ancienne description', responsable: PERSON } })).id;
  server.set({ mode: 'ok', delayMs: 0, reply: () => 'Relancer le prestataire et confirmer la date.' });
  const fill = { configId: c.id, itemId, fieldKey: 'description', instruction: 'Rédige une description courte.' };
  const fillPreview = await app.call('assistantFill.preview', fill);
  await app.call('assistantFill.fill', { ...fill, fingerprint: fillPreview.fingerprint });
  const line = hybride_1_0_0.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ formula: { op: 'sub', args: [{ field: 'montant_prevu' }, { field: 'montant_engage' }] } }) });
  const formula = { configId: c.id, typeLabel: line.label, fields: line.fields.map((f) => ({ key: f.key, label: f.label, type: f.type })), targetKey: 'montant_realise', instruction: 'Le reste à engager : prévu moins engagé.' };
  const formulaPreview = await app.call('assistantFill.formulaPreview', formula);
  await app.call('assistantFill.formula', { ...formula, fingerprint: formulaPreview.fingerprint });
  await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
  await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.amounts'], consent: true });
  return { itemId, configId: c.id };
}
