/**
 * SCR-P (UC-13, UC-30, UC-32) : pack de méthode « réunions de projet » — BROUILLON à valider par le propriétaire.
 *
 * Le pack `tests/fixtures/packs/reunions-projet-brouillon.pack.json` est construit ici à partir de la méthode fournie `builtin.simple` 1.3.0
 * (lecture seule) : types Réserve et Remarque, type de réunion à sections `items`, conditions de clôture `linked`.
 * Pour le régénérer après une modification de `construire()` : `SCR_P_REGEN=1 npx vitest run tests/integration/scr-p-pack.test.ts`.
 * Aucun code du noyau n'est touché ; le pack n'est pas dans la bibliothèque (importé sur demande).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MeetingsConfig } from '../../src/core/contracts/api/meetings';
import type { Condition, MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { buildPack, parsePack, serializePack } from '../../src/core/studio/pack';
import { testEnv, type TestEnv } from '../helpers/backend';

const PACK_FILE = resolve(__dirname, '../../tests/fixtures/packs/reunions-projet-brouillon.pack.json');
const KEY = 'pack.reunions_projet_brouillon';
const AVALIDER = 'à valider par le propriétaire';

/** Catégories d'acteur reprises de `docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md` : TOUTES à valider. */
const ACTEURS = [
  ['demandeur', 'Demandeur'],
  ['sponsor', 'Sponsor'],
  ['dsi', 'DSI'],
  ['rssi', 'RSSI'],
  ['dpo', 'DPO'],
  ['exploitation_support', 'Exploitation et support'],
  ['avis_divergent', 'Avis divergent'],
  ['hypothese', 'Hypothèse'],
  ['info_phase_suivante', 'Information pour la phase suivante'],
] as const;

const LIEN = 'meetings.agenda_item';

/** Conditions de clôture de la première version (FPD V1.96.0), à valider ; « présences non qualifiées » est déjà un contrôle du module Réunions. */
const CLOTURE: Condition[] = [
  { op: 'linked', typeKey: 'reserve', via: { link: LIEN }, states: ['bloquante'], require: 'none', message: '{n} réserve(s) bloquante(s) encore ouverte(s) : levez-les ou changez leur état avant de clore la réunion.' },
  { op: 'linked', typeKey: 'action', via: { link: LIEN }, require: 'filled', field: 'responsable', message: 'Au moins une action de la réunion n’a pas de responsable.' },
  { op: 'linked', typeKey: 'action', via: { link: LIEN }, require: 'filled', field: 'echeance', message: 'Au moins une action de la réunion n’a pas d’échéance.' },
  { op: 'linked', typeKey: 'decision', via: { link: LIEN }, states: ['a_instruire'], require: 'none', message: '{n} décision(s) non finalisée(s) : enregistrez-les ou abandonnez-les avant de clore la réunion.' },
];

const MEETINGS: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'reunion_projet',
      label: `Réunion de projet (brouillon ${AVALIDER})`,
      description: `Proposition inspirée de la première version : réserves ouvertes et remarques par acteur ; catégories et contrôles ${AVALIDER}.`,
      sections: [
        { key: 'participants', kind: 'participants', title: 'Participants' },
        { key: 'ordre_du_jour', kind: 'agenda', title: 'Ordre du jour' },
        { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
        { key: 'reserves_ouvertes', kind: 'items', title: 'Réserves ouvertes', items: { typeKey: 'reserve', states: ['ouverte', 'bloquante'] } },
        { key: 'remarques', kind: 'items', title: 'Remarques (acteur indiqué sur chaque ligne)', items: { typeKey: 'remarque', fields: ['acteur'] } },
        { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
        { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
        { key: 'incertain', kind: 'uncertain', title: 'Points incertains' },
      ],
    },
  ],
};

/** Construit la méthode du pack à partir de `builtin.simple` 1.3.0 (copie : la méthode fournie reste figée). */
function construire(): MethodDefinition & { modules: Record<string, unknown> } {
  const def = structuredClone(simpleMethod_1_3_0) as MethodDefinition & { modules?: Record<string, unknown> };
  def.key = KEY;
  def.version = '0.1.0';
  def.name = `Réunions de projet — BROUILLON ${AVALIDER}`;
  def.description =
    `Pack facultatif proposé d’après la première version de Project OS (FPD V1.96.0). Tout son contenu est un brouillon ${AVALIDER} : ` +
    'types Réserve et Remarque, catégories d’acteur, état des réserves, type de réunion et conditions de clôture. ' +
    'Il ne fait pas partie du noyau et n’est pas la méthode de la DSI de Exempleville.';
  def.objectTypes.push(
    {
      key: 'reserve',
      label: `Réserve (${AVALIDER})`,
      pluralLabel: 'Réserves',
      refPrefix: 'RS',
      traits: [],
      workflow: 'reserve',
      fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
      roles: { description: 'description' },
    },
    {
      key: 'remarque',
      label: `Remarque (${AVALIDER})`,
      pluralLabel: 'Remarques',
      refPrefix: 'RM',
      traits: [],
      fields: [
        {
          key: 'acteur',
          label: 'Acteur',
          type: 'enum',
          required: true,
          description: `Catégories d’acteur reprises de la première version : liste ${AVALIDER}.`,
          options: ACTEURS.map(([key, label]) => ({ key, label })),
        },
        { key: 'texte', label: 'Remarque', type: 'longtext' },
      ],
      roles: { description: 'texte' },
    },
  );
  def.workflows.push({
    key: 'reserve',
    label: `États d’une réserve (${AVALIDER})`,
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  });
  const reunion = def.workflows.find((w) => w.key === 'reunion')!;
  reunion.transitions = [
    { from: ['planifiee'], to: 'tenue', label: 'Clore la réunion', derogable: false, conditions: CLOTURE },
    { from: '*', to: 'annulee' },
  ];
  def.modules = { ...(def.modules ?? {}), meetings: MEETINGS };
  return def as MethodDefinition & { modules: Record<string, unknown> };
}

function packText(): string {
  return serializePack(buildPack(construire(), { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf));
}

if (process.env.SCR_P_REGEN === '1') writeFileSync(PACK_FILE, packText());

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('SCR-P : pack brouillon « réunions de projet »', () => {
  it('le fichier du dépôt est le pack construit (aucune dérive) et son empreinte est valide', () => {
    expect(existsSync(PACK_FILE)).toBe(true);
    const text = readFileSync(PACK_FILE, 'utf8');
    expect(text).toBe(packText());
    const { pack, issues } = parsePack(text, checksumOf);
    expect(issues).toEqual([]);
    expect(pack.method.key).toBe(KEY);
  });

  it('tout ce qui vient de la première version est marqué « à valider » dans le pack et dans la note', () => {
    const { pack } = parsePack(readFileSync(PACK_FILE, 'utf8'), checksumOf);
    const m = pack.method;
    expect(m.name).toContain(AVALIDER);
    expect(m.description).toContain(AVALIDER);
    for (const k of ['reserve', 'remarque']) expect(m.objectTypes.find((t) => t.key === k)!.label).toContain(AVALIDER);
    const acteur = m.objectTypes.find((t) => t.key === 'remarque')!.fields.find((f) => f.key === 'acteur')!;
    expect(acteur.description).toContain(AVALIDER);
    expect(acteur.options!.map((o) => o.key)).toEqual(ACTEURS.map(([k]) => k));
    expect(m.workflows.find((w) => w.key === 'reserve')!.label).toContain(AVALIDER);
    const type = (m.modules!.meetings as MeetingsConfig).meetingTypes[0]!;
    expect(type.label).toContain(AVALIDER);
    expect(type.description).toContain(AVALIDER);
    const note = readFileSync(resolve(__dirname, '../../tests/fixtures/packs/LISEZ-MOI.md'), 'utf8');
    expect(note).toContain(AVALIDER);
    for (const [, label] of ACTEURS) expect(note).toContain(label);
    expect(note).toMatch(/non inclus par défaut/i);
  });

  it('pack facultatif : absent de la bibliothèque et des méthodes de l’espace tant qu’il n’est pas importé', async () => {
    expect(METHOD_LIBRARY.some((e) => JSON.stringify(e).includes(KEY))).toBe(false);
    expect((await app.call('methods.list')).some((m) => m.key === KEY)).toBe(false);
  });

  it('import, réunion, réserve bloquante : clôture refusée puis acceptée, section du brouillon', async () => {
    const preview = await app.call('studio.readPack', { path: PACK_FILE });
    const imported = await app.call('studio.importPack', { path: PACK_FILE, checksum: preview.checksum });
    expect(imported.created).toBe(true);
    expect((await app.call('methods.list')).some((m) => m.key === KEY)).toBe(true);

    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: KEY })).id;
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance 1', date: '2026-10-26', meetingType: 'reunion_projet' });
    const mk = (typeKey: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey, title, fields });
    const link = (itemId: string) => app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId });

    const reserve = await mk('reserve', 'Sauvegarde non testée');
    const bloquante = await app.call('items.transition', { id: reserve.id, rev: reserve.rev, to: 'bloquante' });
    const decision = await mk('decision', 'Choix du prestataire');
    const action = await mk('action', 'Relancer le fournisseur');
    const remarque = await mk('remarque', 'Le DPO demande une analyse', { acteur: 'dpo', texte: 'Analyse d’impact à prévoir' });
    for (const i of [reserve, decision, action, remarque]) await link(i.id);
    await expect(mk('remarque', 'Sans catégorie valide', { acteur: 'inconnu' })).rejects.toBeTruthy();

    const clore = () => app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' });
    const refus = await clore().then(() => null, (e) => e);
    expect(refus).toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const raisons = (refus.details as { reasons: string[] }).reasons.join(' | ');
    expect(raisons).toContain('1 réserve(s) bloquante(s)');
    expect(raisons).toContain('pas de responsable');
    expect(raisons).toContain('pas d’échéance');
    expect(raisons).toContain('1 décision(s) non finalisée(s)');

    // Sans dérogation : un motif ne suffit pas (choix de prudence du brouillon).
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue', derogation: { reason: 'Urgence' } })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });

    // Le brouillon généré avant la clôture liste la réserve ouverte et la remarque avec son acteur.
    const brouillon = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const section = (k: string) => brouillon.sections.find((s) => s.key === k)!.body;
    expect(section('reserves_ouvertes')).toContain(`${reserve.ref} Sauvegarde non testée`);
    expect(section('reserves_ouvertes')).toContain('Bloquante');
    expect(section('remarques')).toContain('Acteur : DPO');

    // Une réserve levée sort de la section « réserves ouvertes ».
    await app.call('items.transition', { id: bloquante.id, rev: bloquante.rev, to: 'levee' });
    await app.call('items.update', { id: decision.id, rev: decision.rev, fields: { decideur: 'Ana', date_decision: '2026-10-26' } });
    const d = await app.call('items.get', { id: decision.id });
    await app.call('items.transition', { id: decision.id, rev: d.rev, to: 'prise' });
    await app.call('items.update', { id: action.id, rev: action.rev, fields: { responsable: 'Ana', echeance: '2026-11-15' } });
    await expect(clore()).resolves.toMatchObject({ state: 'tenue' });

    const apres = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(apres.sections.find((s) => s.key === 'reserves_ouvertes')!.body).not.toContain('Sauvegarde non testée');
  });
});
