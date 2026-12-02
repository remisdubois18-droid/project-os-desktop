/**
 * Contrôle d'accès, logique pure (chantier K, UC-36 ; R-21, RC-03) : catalogue déduit et exhaustif, règle par défaut,
 * refus par défaut, union des attributions, portées espace, projet, type et objet, règle explicite, préréglages.
 */
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { AccessAccount, AccessAssignment, AccessPermission, AccessRole } from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS, API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import {
  ACCESS_GROUPS,
  ACCESS_PRESETS,
  CAPABILITY_PRECISIONS,
  WORKSPACE_TARGET,
  buildRules,
  catalogEntries,
  decide,
  effectiveCapability,
  intersectScope,
  resolveTarget,
  selectorCovers,
  resolveCallTarget,
  canDelegate,
  heldPermissions,
  scopeContains,
  scopeCovers,
  type AccessState,
  type CallTarget,
  type TargetLookup,
  profileGrants,
} from '../../src/core/access';
import { SECRET_PARAM } from '../../src/core/contracts/capture';

const RULES = buildRules(API_MODULE_PARAMS);

describe('REP-IMP-4 A : imports.apply suit le droit d’imports.execute', () => {
  it('une attribution par capacité d’imports.execute couvre imports.apply, jamais l’inverse ni une autre méthode', () => {
    const apply = RULES.get('imports.apply')!;
    const execute = RULES.get('imports.execute')!;
    expect(apply.equivalentTo).toBe('imports.execute');
    expect(selectorCovers({ kind: 'capability', method: 'imports.execute' }, apply)).toBe(true);
    expect(selectorCovers({ kind: 'capability', method: 'imports.apply' }, execute)).toBe(false);
    expect(selectorCovers({ kind: 'capability', method: 'imports.preview' }, apply)).toBe(false);
    // seules les méthodes de rejeu ont une équivalence : imports.apply et, depuis DOC-0, les cinq méthodes « enregistrer »
    // (`equivalentTo` accepte une liste ; essais complets : `collab-doc-contrats.test.ts`)
    expect([...RULES.values()].filter((r) => r.equivalentTo).map((r) => r.method).sort()).toEqual([
      'baselines.apply',
      'documents.recordCreation',
      'documents.recordTemplate',
      'documents.recordTemplateVersion',
      'documents.recordVersion',
      'imports.apply',
      'packs.record',
      // BAO-7 (D10) : rejeu d'un point d'avancement (`equivalentTo: 'report.create'`).
      'report.record',
      // SONDAGES (D7) : rejeu de la clôture d'un sondage anonyme.
      'survey.recordClosing',
    ]);
    // liste : l'attribution de l'un quelconque des gestes remplacés couvre la méthode « enregistrer », jamais l'inverse
    const record = RULES.get('documents.recordVersion')!;
    for (const m of ['documents.generate', 'documents.importVersion', 'documents.syncExternal', 'documents.setArchived']) {
      expect(selectorCovers({ kind: 'capability', method: m }, record)).toBe(true);
      expect(selectorCovers({ kind: 'capability', method: 'documents.recordVersion' }, RULES.get(m)!)).toBe(false);
    }
    expect(selectorCovers({ kind: 'capability', method: 'documents.importFile' }, record)).toBe(false);
    // S3 de COLLAB_CONFLITS : le rejeu d'une référence de base suit exactement le droit de la capturer (forme `string`)
    const baseline = RULES.get('baselines.apply')!;
    expect(baseline.equivalentTo).toBe('baselines.capture');
    expect(selectorCovers({ kind: 'capability', method: 'baselines.capture' }, baseline)).toBe(true);
    expect(selectorCovers({ kind: 'capability', method: 'baselines.apply' }, RULES.get('baselines.capture')!)).toBe(false);
    expect(selectorCovers({ kind: 'capability', method: 'baselines.compare' }, baseline)).toBe(false);
  });
});
const P1 = 'p1';
const P2 = 'p2';
const names = (id: string) => ({ p1: 'Alpha', p2: 'Bêta' })[id] ?? id;

const account: AccessAccount = { id: 'a', name: 'Alice', active: true, note: '', createdAt: '', createdBy: '', rev: 1 };
function state(perms: AccessPermission[][], scopes: AccessAssignment['scope'][]): AccessState {
  const roles: AccessRole[] = perms.map((p, i) => ({ id: `r${i}`, name: `Rôle ${i}`, description: '', permissions: p, fromPreset: null, createdAt: '', rev: 1 }));
  const assignments: AccessAssignment[] = scopes.map((scope, i) => ({ id: `as${i}`, accountId: 'a', roleId: `r${i}`, scope, createdAt: '', createdBy: '' }));
  return { accounts: [account], roles, assignments, profileGrants: profileGrants([account], roles, assignments, []) };
}
/** S3a-1b : le champ `profileGrants` est obligatoire et toujours calculé (jamais `[]` posé à la main). */
const withGrants = (s: Omit<AccessState, 'profileGrants'>): AccessState => ({ ...s, profileGrants: profileGrants(s.accounts, s.roles, s.assignments, []) });
const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission => ({ grant: { kind: 'capability', method }, scope, ...(rule ? { rule } : {}) });
const check = (method: string, target: CallTarget, s: AccessState, acc: AccessAccount | null = account) =>
  decide({ rule: RULES.get(method)!, target, account: acc, state: s, projectName: names });

describe('catalogue des capacités déduit des méthodes (RC-03)', () => {
  it('chaque méthode de API_PARAM_SCHEMAS reçoit exactement une règle, précisée, toujours permise ou par défaut', () => {
    const methods = Object.keys(API_PARAM_SCHEMAS).sort();
    expect([...RULES.keys()].sort()).toEqual(methods);
    for (const m of methods) {
      const r = RULES.get(m)!;
      expect(['precise', 'default', 'always']).toContain(r.status);
      expect(['read', 'write', 'admin']).toContain(r.nature);
      expect(r.label.length).toBeGreaterThan(0);
    }
    // Pour information : méthodes sous la règle par défaut (jamais un échec, RC-03) et précisions sans méthode.
    const defaults = methods.filter((m) => RULES.get(m)!.status === 'default');
    const orphans = Object.keys(CAPABILITY_PRECISIONS).filter((m) => !RULES.has(m));
    console.info(`[access] ${methods.length} méthodes ; sous la règle par défaut : ${defaults.length ? defaults.join(', ') : 'aucune'} ; précisions sans méthode : ${orphans.length ? orphans.join(', ') : 'aucune'}`);
  });

  it('une méthode ajoutée par un autre chantier figure au catalogue sous la règle par défaut, sans rien modifier', () => {
    const extended = buildRules({ ...API_MODULE_PARAMS, futur: { 'futur.faire': z.strictObject({}), 'futur.lire': z.strictObject({ projectId: z.string() }) } });
    const r = extended.get('futur.faire')!;
    expect(r).toMatchObject({ status: 'default', nature: 'write', group: 'default', target: { kind: 'workspace' }, module: 'futur' });
    expect(extended.size).toBe(RULES.size + 2);
    const entry = catalogEntries(extended).find((e) => e.method === 'futur.lire')!;
    expect(entry.status).toBe('default');
    // Jamais permise par défaut : même « toutes les écritures » ne l'accorde pas ; son nom, le groupe `default` ou « toutes » oui.
    const target = WORKSPACE_TARGET;
    const d = (perms: AccessPermission[]) => decide({ rule: r, target, account, state: state([perms], [WS]), projectName: names }).allowed;
    expect(d([])).toBe(false);
    expect(d([{ grant: { kind: 'nature', nature: 'write' }, scope: WS }])).toBe(false);
    expect(d([{ grant: { kind: 'group', group: 'items' }, scope: WS }])).toBe(false);
    expect(d([cap('futur.faire')])).toBe(true);
    expect(d([{ grant: { kind: 'group', group: 'default' }, scope: WS }])).toBe(true);
    expect(d([{ grant: { kind: 'all' }, scope: WS }])).toBe(true);
  });

  it('toutes les précisions désignent un groupe connu ; la liste des méthodes toujours permises est courte et motivée', () => {
    const groups = new Set(ACCESS_GROUPS.map((g) => g.key));
    for (const [m, p] of Object.entries(CAPABILITY_PRECISIONS)) expect(groups.has(p.group), m).toBe(true);
    const always = [...RULES.values()].filter((r) => r.status === 'always');
    // Liste courte et motivée : 26 au 2026-09-28 (dont `providers.transcribe` et `recordings.redeemSendConsent`, décidées par la coordination).
    // Plafond relevé à 31 (mission 3, revue M3-K-5) : `sync.register` s'ajoute, motif écrit dans le catalogue ; chaque
    // méthode toujours permise a son motif (vérifié ci-dessus). Relevé à 33 (vague 7, C4) : `sync.conflicts` et
    // `sync.resolveConflict` (conflits de ses propres écritures, présentés même après un retrait de droits). 34 à
    // l'intégration de R (`shell.chooseSaveTarget`, R-6, même motif que `shell.chooseSaveFile`). 36 (P-8, coordination) :
    // `shell.copySecret` et `shell.clearCopiedSecret` (presse-papiers du poste, nature écriture). 37 (MC36-M-2) :
    // `sync.operationState` (état d'une opération locale lu par un module, comme `sync.node`). 38 (MC44-K-3) :
    // `sync.operationStates` (même lecture pour une liste, méthode distincte). 44 (R-48 L0 ; MC71-UC-15, MC73-UA-5) : les
    // six méthodes `ui.*` de la disposition du compte courant ou du poste, motif commun vérifié ci-dessous.
    // 46 (MC105, L4.5) : `meetings.listInvited` et `meetings.getGuestCopy` — copies de réunion reçues par ce
    // poste pour le titulaire de son jeton (table propre au poste, lecture seule par construction).
    // 49 (MC118b, REP-20261009-2230 §2 et §3, « catalogue always ») : `sync.remoteHistory`, `sync.fetchContent`
    // et `sync.fetchCopyAttachment` — lectures à la demande auprès du point sous l'identité du titulaire du
    // jeton seulement (`FORBIDDEN` pour un autre compte choisi, M109-1b) ; le point filtre et décide, rien
    // n'est accordé ici que le jeton ne permette déjà.
    // 57 (CH-87, SEC-01) : les huit méthodes `vault.*` du coffre des secrets du poste — état, création,
    // déclaration, (dé)verrouillage, oubli et acceptation/retrait du risque « sans coffre chiffré » ;
    // réglage du poste lui-même, jamais les données de l'espace (même motif que `profile.*` et `shell.*`).
    // 58 (CH-101) : `vault.migrateSecrets` — bascule consentie des secrets de `secrets.json` vers le
    // coffre applicatif déverrouillé, même réglage du poste (motif identique aux huit précédentes).
    // 61 (CH-96, SEC-B-15) : `access.setAccountCode`, `access.clearAccountCode` et `access.setStationPolicy` —
    // le code local d'un compte vit dans le coffre du poste et le réglage « code exigé » dans
    // `access_station_settings`, jamais dans les données de l'espace ; l'épreuve elle-même applique les
    // preuves (code actuel ou capacité de gérer les comptes), aucune permission d'espace n'est accordée.
    // 65 (tranche T1c de `sync-documents`, D-SD-9 A) : `sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport`
    // (lecture) et `sync.recoveryErase` (écriture) — dossier de récupération propre au poste, entrées du compte choisi
    // seulement, présentées même après un retrait de droits (comme `sync.journal` et `sync.conflicts`) ; motif vérifié
    // ci-dessous.
    // 66 (P3a) : `shell.notifyDesktop` — rappel de bureau au lancement ; deux nombres bornés reçus, texte composé par le
    // processus principal, aucune donnée de l'espace. Le partage de projet (P1a) n'ajoute aucune méthode « toujours
    // permise » : ses trois méthodes sont d'administration et `anyAccount` n'est pas `always` (`tests/unit/partage-projet.test.ts`).
    // 68 (ap-T6, UC-41) : `providers.answers` et `providers.deleteAnswer` — réponses de l'assistant gardées sur ce poste,
    // réservées au compte choisi (jamais celle d'un autre compte) ; droits de lecture du projet relus à chaque appel.
    // 69 (UC-36 C5, D-52 O2) : `access.claimAccount` — prendre un compte sans code avec une invitation ; l'appelant n'a, par
    // définition, aucun compte utilisable ; l'épreuve (valeur d'invitation, compteur persistant) est dans le service.
    // 71 (UC-36 C5b, D-53) : `access.issueInvitation` et `access.revokeInvitation` — « Modifier ou désactiver un compte » suffit à
    // inviter ; le service contrôle cette capacité (et la preuve du code de l'émetteur), comme pour `access.setStationPolicy`.
    // 72 (UC-36 C6, D-52 O5) : `access.recoverAdministrator` — reprendre un compte administrateur avec la clé de récupération ;
    // l'appelant n'a, par définition, aucun compte utilisable ; la clé (somme de contrôle, temporisation persistante, usage
    // unique) et le compte visé (administrateur complet, actif) sont contrôlés par le service.
    // A4 (rappels) : `shell.getReminderSettings` et `shell.setReminderSettings` — interrupteur et fréquence des rappels de
    // ce poste (settings.json), jamais les données de l'espace ni celles d'un autre compte ; aucun droit de l'espace n'est lu.
    // 76 (C2, UC-31 ; A4 ajoute deux autres méthodes : 72 + 2 + 2) : `recordings.transcriptionProgress` et `recordings.cancelTranscription` — suivent (ou arrêtent) une
    // transcription déjà autorisée, lancée par ce compte sur ce poste ; le service refuse celle d'un autre compte
    // (`FORBIDDEN`).
    // F2 (UC-37, nom de session du poste) : `profile.nameStatus` et `profile.confirmName` — lecture et confirmation du nom du profil
    // de ce poste (settings.json), comme `profile.get` et `profile.update` ; jamais les données de l'espace (76 + 2).
    // P0 + 3 = 81 (TL1B, rappels des cartes du tableau ; P0 = 78 lu à l'étape 0) : `shell.getBoardReminderSettings` et
    // `shell.setBoardReminderSettings` — lecture et écriture de la notification et de « Me prévenir » de ce poste (settings.json),
    // comme `shell.getReminderSettings` et `shell.setReminderSettings` ; et `shell.notifyBoardCards` (étape 3), comme
    // `shell.notifyDesktop` : deux nombres bornés, jamais les données de l'espace.
    // 81 + 2 = 83 (TL3, touches f et x du filtre) : `shell.getShortcutSettings` et `shell.setShortcutSettings` — lecture et écriture de
    // l'interrupteur des touches de ce poste (settings.json), comme `shell.getBoardReminderSettings` : jamais les données de l'espace.
    // 83 + 1 = 84 (CAL-b, D-136 Q8) : `workcal.get` — jours de l'équipe (rythme, fermetures, fériés), lisibles par tout compte actif, même limité à un
    // projet : aucun contenu de projet, aucune donnée personnelle ; ils servent au calcul des alertes de tout poste.
    // 84 + 1 = 85 (CAL-c, D-136 Q2, D-150) : `workcal.setPerson` — « chacun écrit les siens » : permise à tout compte au catalogue, le **service** refuse tout
    // autre compte que la personne elle-même et l'Administrateur (personne sans compte : l'Administrateur seul) ; jamais un contenu de projet.
    // 85 + 1 = 86 (EDITEUR : `shell.openExternal`, EDITEUR-D1, CH-129) — ouvrir le lien d'une description après une confirmation posée par le
    // processus principal, qui rejuge l'adresse ; méthode du poste, aucune donnée de l'espace (EDITEUR-D7).
    // 86 + 2 = 88 (BAO-4, D3, relance 2) : `timesheets.week` et `timesheets.summary` — lectures de « ses propres temps » : le service
    // décide pour le compte de l'appel (éléments que ce compte lit). La saisie (`timesheets.set`, `timesheets.setRemaining`) est une
    // écriture du groupe `items` depuis la réponse du propriétaire « un Observateur ne saisit pas de temps » (D-260).
    // 88 + 2 = 90 (BAO-21, D3) : `activity.seen` et `activity.markSeen` — marque « vu » de « Pour vous », propre au poste et au compte
    // (comme `profile.get`).
    // 90 + 4 = 94 (BAO-27, D5) : `workcal.leaves`, `workcal.leaveRequest`, `workcal.leaveWithdraw` et `workcal.leaveDecide` — demandes
    // d'absence propres au poste ; permises à tout compte au catalogue, le **service** ne rend que les demandes de l'appelant et celles
    // qu'il peut valider à cet instant, et refuse toute décision d'un compte qui n'est ni Administrateur ni responsable (N+1) direct ;
    // jamais un contenu de projet.
    // 94 + 1 = 95 (BAO-4, relance D-264 R-c2, accordé par la coordination, D-266) : `timesheets.reviewSettings` — lecture du réglage de la
    // validation des temps d'un projet ; le **service** ne rend le réglage qu'à un compte qui lit le projet, sinon le même « introuvable »
    // qu'un projet inconnu ; aucun état, motif ni temps d'une personne.
    expect(always.length).toBeLessThanOrEqual(95);
    expect(always.map((r) => r.method).filter((m) => m.startsWith('access.') && /Share|Owner/.test(m))).toEqual([]);
    expect(always.map((r) => r.method)).toContain('shell.notifyDesktop');
    const recovery = always.filter((r) => r.method.startsWith('sync.recovery'));
    expect(recovery.map((r) => [r.method, r.nature]).sort()).toEqual([
      ['sync.recoveryErase', 'write'],
      ['sync.recoveryExport', 'read'],
      ['sync.recoveryList', 'read'],
      ['sync.recoveryOpen', 'read'],
    ]);
    for (const r of recovery) expect(r.always, r.method).toMatch(/même après un retrait de droits.*seules les entrées du compte choisi/);
    const layout = always.filter((r) => r.method.startsWith('ui.'));
    expect(layout.map((r) => r.method).sort()).toEqual(['ui.adoptTemplate', 'ui.getPreferences', 'ui.listTemplates', 'ui.resetPreferences', 'ui.setPreferences', 'ui.setStationPreferences']);
    for (const r of layout) expect(r.always, r.method).toMatch(/jamais celle d’un autre compte/);
    for (const m of ['shell.copySecret', 'shell.clearCopiedSecret']) {
      const r = RULES.get(m)!;
      expect(r, m).toBeDefined();
      expect([r.status, r.nature, r.target.kind], m).toEqual(['always', 'write', 'workspace']);
      expect(r.always, m).toMatch(/presse-papiers du poste/);
    }
    for (const r of always) expect(r.always!.length).toBeGreaterThan(10);
    expect(always.map((r) => r.method)).toEqual(expect.arrayContaining(['app.info', 'workspace.open', 'access.status', 'access.selectAccount']));
    // UC-36 (C1, D-50) : le sens « retrait » de `access.setStationPolicy` n'est pas libre — le motif écrit le dit, et le
    // service le contrôle (capacité « Modifier ou désactiver un compte » + preuve du code propre) ; seul le sens « activer » l'est.
    const policy = RULES.get('access.setStationPolicy')!;
    expect(policy.always).toMatch(/Renforcer l’exigence est libre/);
    expect(policy.always).toMatch(/retrait de l’exigence.*demande « Modifier ou désactiver un compte » et la preuve de son propre code/);
    // UC-36 (C5b, D-53) : « Modifier ou désactiver un compte » suffit à inviter. Émettre et révoquer sont donc « toujours
    // permises » côté catalogue, mais le motif écrit le dit et le service exige la capacité de gérer les comptes (même schéma
    // que `access.setStationPolicy`) ; la prise du compte reste « toujours permise » (appelant sans compte). Tout paramètre
    // secret finit par `Secret` ou s'appelle `secret`.
    for (const m of ['access.issueInvitation', 'access.revokeInvitation']) {
      const r = RULES.get(m)!;
      expect([r.status, r.nature, r.group, r.target.kind], m).toEqual(['always', 'write', 'access', 'workspace']);
      expect(r.always, m).toMatch(/« Modifier ou désactiver un compte »/);
    }
    const claim = RULES.get('access.claimAccount')!;
    expect(claim.status).toBe('always');
    expect(claim.always).toMatch(/invitation/);
    expect(claim.nature).toBe('write');
    for (const m of ['access.issueInvitation', 'access.revokeInvitation', 'access.claimAccount']) {
      const keys = Object.keys((API_PARAM_SCHEMAS[m as keyof typeof API_PARAM_SCHEMAS] as unknown as { shape: Record<string, unknown> }).shape);
      for (const k of keys.filter((x) => x !== 'accountId' && x !== 'validityHours')) expect(SECRET_PARAM.test(k), `${m}.${k}`).toBe(true);
    }
    // UC-36 (C6, D-52 O5) : la clé de récupération. Seule la reprise est « toujours permise » (appelant sans compte
    // utilisable) ; générer, confirmer et révoquer sont des capacités d'administration (le service exige en plus « toutes les
    // capacités » et la preuve du code de l'appelant). Tout paramètre secret finit par `Secret` ou s'appelle `secret`.
    const recover = RULES.get('access.recoverAdministrator')!;
    expect([recover.status, recover.nature, recover.group, recover.target.kind]).toEqual(['always', 'write', 'access', 'workspace']);
    expect(recover.always).toMatch(/clé de récupération/);
    for (const m of ['access.generateRecoveryKey', 'access.confirmRecoveryKey', 'access.revokeRecoveryKey']) {
      const r = RULES.get(m)!;
      expect(r, m).toBeDefined();
      expect(r.status, m).not.toBe('always');
      expect(r.group, m).toBe('access');
    }
    for (const m of ['access.generateRecoveryKey', 'access.confirmRecoveryKey', 'access.recoverAdministrator', 'access.revokeRecoveryKey']) {
      const keys = Object.keys((API_PARAM_SCHEMAS[m as keyof typeof API_PARAM_SCHEMAS] as unknown as { shape: Record<string, unknown> }).shape);
      for (const k of keys.filter((x) => x !== 'accountId')) expect(SECRET_PARAM.test(k), `${m}.${k}`).toBe(true);
    }
    expect(RULES.get('access.updateAccount')!.label).toBe('Modifier ou désactiver un compte');
    expect(RULES.get('access.updateAccount')!.status).not.toBe('always');
    expect(always.map((r) => r.method)).not.toContain('items.create');
  });
});

describe('décision (refus par défaut, union, portées, règle)', () => {
  const inP1: CallTarget = { projectId: P1 };
  const inP2: CallTarget = { projectId: P2 };

  it('refus par défaut : sans attribution, sans compte, compte désactivé', () => {
    expect(check('items.create', inP1, state([], [])).allowed).toBe(false);
    expect(check('items.create', inP1, state([], [])).message).toMatch(/aucun rôle attribué/);
    expect(check('items.create', inP1, state([[cap('items.create')]], [WS]), null).message).toMatch(/aucun compte n’est choisi/);
    expect(check('items.create', inP1, state([[cap('items.create')]], [WS]), { ...account, active: false }).allowed).toBe(false);
    // Toujours permise : même sans compte.
    expect(check('app.info', WORKSPACE_TARGET, state([], []), null).outcome).toBe('always');
  });

  it('union des attributions : chaque attribution ajoute ses permissions, avec le pourquoi', () => {
    const s = state([[cap('items.create')], [cap('items.update')]], [{ kind: 'project', projectId: P1 }, WS]);
    const create = check('items.create', inP1, s);
    expect(create.allowed).toBe(true);
    expect(create.reasons).toEqual([expect.objectContaining({ roleName: 'Rôle 0', scopeText: 'le projet « Alpha »' })]);
    expect(check('items.update', inP2, s).allowed).toBe(true);
    const refused = check('items.create', inP2, s);
    expect(refused.allowed).toBe(false);
    expect(refused.message).toContain('accordée seulement sur le projet « Alpha »');
    expect(refused.message).toContain('« Créer un objet »');
  });

  it('portées : espace, projet, type d’objet, objet ; intersection avec la portée de l’attribution', () => {
    expect(intersectScope({ kind: 'project', projectId: P1 }, WS)).toEqual({ kind: 'project', projectId: P1 });
    expect(intersectScope({ kind: 'project', projectId: P1 }, { kind: 'project', projectId: P2 })).toBeNull();
    expect(intersectScope({ kind: 'project', projectId: P1 }, { kind: 'type', typeKey: 'action' })).toEqual({ kind: 'type', typeKey: 'action', projectId: P1 });
    const typed = state([[cap('items.create', { kind: 'type', typeKey: 'action' })]], [WS]);
    expect(check('items.create', { projectId: P1, typeKey: 'action' }, typed).allowed).toBe(true);
    expect(check('items.create', { projectId: P2, typeKey: 'action' }, typed).allowed).toBe(true);
    expect(check('items.create', { projectId: P1, typeKey: 'decision' }, typed).allowed).toBe(false);
    const typedInP1 = state([[cap('items.create', { kind: 'type', typeKey: 'action', projectId: P1 })]], [WS]);
    expect(check('items.create', { projectId: P2, typeKey: 'action' }, typedInP1).allowed).toBe(false);
    const obj = state([[cap('items.update', { kind: 'object', objectId: 'o1' })]], [WS]);
    expect(check('items.update', { projectId: P1, objectId: 'o1' }, obj).allowed).toBe(true);
    expect(check('items.update', { projectId: P1, objectId: 'o2' }, obj).allowed).toBe(false);
    // Une permission d'objet dans une attribution de projet ne sort pas de ce projet.
    const objInP2 = state([[cap('items.update', { kind: 'object', objectId: 'o1' })]], [{ kind: 'project', projectId: P2 }]);
    expect(check('items.update', { projectId: P1, objectId: 'o1' }, objInP2).allowed).toBe(false);
    // Une permission de projet ne couvre pas une méthode de l'espace.
    expect(check('access.createRole', WORKSPACE_TARGET, state([[cap('access.createRole')]], [{ kind: 'project', projectId: P1 }])).allowed).toBe(false);
  });

  it('règle explicite : condition sur l’objet visé, @moi désigne le compte ; sans objet, la règle ne s’applique pas', () => {
    const mine = state([[cap('items.update', WS, { op: 'eq', field: 'responsable', value: '@moi' })]], [WS]);
    const subject = (responsable: string) => ({ title: 'T', state: 'a_faire', fields: { responsable } });
    expect(check('items.update', { projectId: P1, objectId: 'o', subject: subject('Alice') }, mine).allowed).toBe(true);
    const refused = check('items.update', { projectId: P1, objectId: 'o', subject: subject('Bob') }, mine);
    expect(refused.allowed).toBe(false);
    expect(refused.message).toMatch(/règle du rôle « Rôle 0 » non remplie/);
    expect(check('items.update', { projectId: P1 }, mine).message).toMatch(/n’en vise aucun/);
  });

  it('listes de l’espace (anyScope) : accordées par une permission sur n’importe quelle portée', () => {
    const reads = state([[{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]], [{ kind: 'project', projectId: P1 }]);
    expect(check('projects.list', WORKSPACE_TARGET, reads).allowed).toBe(true);
    expect(check('portfolio.overview', WORKSPACE_TARGET, reads).allowed).toBe(false);
    expect(check('items.list', inP1, reads).allowed).toBe(true);
    expect(check('items.list', inP2, reads).allowed).toBe(false);
  });

  it('aperçu : accordée, partielle (ailleurs ou sous condition), refusée, toujours permise', () => {
    const s = state([[cap('items.create')], [cap('items.update', WS, { op: 'filled', field: 'title' })]], [{ kind: 'project', projectId: P1 }, WS]);
    const eff = (method: string, projectId: string | null) => effectiveCapability({ rule: RULES.get(method)!, account, state: s, projectName: names, projectId });
    expect(eff('items.create', P1).decision).toBe('granted');
    expect(eff('items.create', null).decision).toBe('partial');
    expect(eff('items.create', null).explanation).toContain('le projet « Alpha »');
    expect(eff('items.update', P1).decision).toBe('partial');
    expect(eff('items.delete', P1).decision).toBe('denied');
    expect(eff('app.info', null).decision).toBe('always');
  });
});

describe('résolution de la cible à partir des paramètres', () => {
  const lookup: TargetLookup = {
    item: (id) => (id === 'i1' ? { projectId: P1, typeKey: 'action', subject: { title: 'T', state: 'a_faire', fields: {} } } : null),
    isProject: (id) => id === P1 || id === P2,
    projectOfEntity: (id) => (id === 'm1' ? P2 : null),
  };
  it('projet, objet, création, entité, projet facultatif, première règle applicable', () => {
    expect(resolveTarget(RULES.get('items.update')!.target, { id: 'i1' }, lookup)).toMatchObject({ projectId: P1, typeKey: 'action', objectId: 'i1' });
    expect(resolveTarget(RULES.get('items.create')!.target, { projectId: P2, typeKey: 'decision', title: 'X', fields: { a: 1 } }, lookup)).toMatchObject({
      projectId: P2,
      typeKey: 'decision',
      subject: { title: 'X', fields: { a: 1 } },
    });
    expect(resolveTarget(RULES.get('items.list')!.target, { projectId: P1, typeKeys: ['action'] }, lookup)).toEqual({ projectId: P1, typeKey: 'action' });
    expect(resolveTarget(RULES.get('meetings.removeAgendaPoint')!.target, { id: 'm1' }, lookup)).toEqual({ projectId: P2, objectId: 'm1' });
    expect(resolveTarget(RULES.get('meetings.removeAgendaPoint')!.target, { id: 'zz' }, lookup)).toMatchObject({ projectId: null, unresolved: 'zz' });
    expect(resolveTarget(RULES.get('backup.auditQuery')!.target, {}, lookup)).toEqual(WORKSPACE_TARGET);
    expect(resolveTarget(RULES.get('imports.execute')!.target, { target: { projectId: P1 } }, lookup)).toEqual({ projectId: P1 });
    expect(resolveTarget(RULES.get('documents.syncExternal')!.target, { documentId: 'i1' }, lookup)).toMatchObject({ projectId: P1, objectId: 'i1' });
    // Identifiant de projet inconnu : cible de l'espace, marquée ; seule une permission sur tout l'espace s'applique.
    const unknown = resolveTarget(RULES.get('items.create')!.target, { projectId: 'nope', typeKey: 'action' }, lookup);
    expect(unknown).toMatchObject({ projectId: null, unresolved: 'nope' });
    expect(check('items.create', unknown, state([[cap('items.create')]], [{ kind: 'project', projectId: P1 }])).allowed).toBe(false);
  });
});

describe('préréglages : aide seulement', () => {
  it('cinq préréglages modifiables, permissions valides, aucun n’accorde l’administration sauf « Administrateur »', () => {
    expect(ACCESS_PRESETS.map((p) => p.key)).toEqual(['administrateur', 'responsable-projet', 'contributeur', 'valideur', 'observateur']);
    for (const p of ACCESS_PRESETS) {
      const s = state([p.permissions], [WS]);
      const admin = check('access.assign', WORKSPACE_TARGET, s).allowed;
      expect(admin, p.key).toBe(p.key === 'administrateur');
      for (const perm of p.permissions) if (perm.grant.kind === 'capability') expect(RULES.has(perm.grant.method), perm.grant.method).toBe(true);
    }
    const obs = state([ACCESS_PRESETS.find((p) => p.key === 'observateur')!.permissions], [WS]);
    expect(check('items.list', { projectId: P1 }, obs).allowed).toBe(true);
    expect(check('items.update', { projectId: P1, objectId: 'x' }, obs).allowed).toBe(false);
  });
});

describe('pas d’élévation de privilèges (relance 1)', () => {
  const lookup = { item: (id: string) => (id === 'o1' ? { projectId: P1, typeKey: 'action', subject: { title: '', state: null, fields: {} } } : null) };
  const del = (s: AccessState, grant: AccessPermission['grant'], scope: AccessPermission['scope'], rule: AccessPermission['rule'] = null) =>
    canDelegate(heldPermissions(s, 'a'), { grant, scope, rule: rule ?? null }, RULES, lookup, names);

  it('inclusion des portées : espace ⊇ projet ⊇ type du projet ⊇ objet du projet', () => {
    expect(scopeContains(WS, { kind: 'object', objectId: 'o1' }, lookup)).toBe(true);
    expect(scopeContains({ kind: 'project', projectId: P1 }, { kind: 'type', typeKey: 'action', projectId: P1 }, lookup)).toBe(true);
    expect(scopeContains({ kind: 'project', projectId: P1 }, { kind: 'type', typeKey: 'action' }, lookup)).toBe(false);
    expect(scopeContains({ kind: 'project', projectId: P1 }, { kind: 'object', objectId: 'o1' }, lookup)).toBe(true);
    expect(scopeContains({ kind: 'project', projectId: P2 }, { kind: 'object', objectId: 'o1' }, lookup)).toBe(false);
    expect(scopeContains({ kind: 'type', typeKey: 'action' }, { kind: 'object', objectId: 'o1' }, lookup)).toBe(true);
    expect(scopeContains({ kind: 'project', projectId: P1 }, WS, lookup)).toBe(false);
  });

  it('on n’accorde que ce qu’on détient, sur la même portée ou plus étroite ; « toutes » seulement depuis tout l’espace', () => {
    const s = state([[cap('items.create'), cap('access.assign')]], [{ kind: 'project', projectId: P1 }]);
    expect(del(s, { kind: 'capability', method: 'items.create' }, { kind: 'project', projectId: P1 }).ok).toBe(true);
    expect(del(s, { kind: 'capability', method: 'items.create' }, { kind: 'type', typeKey: 'action', projectId: P1 }).ok).toBe(true);
    expect(del(s, { kind: 'capability', method: 'items.create' }, { kind: 'project', projectId: P2 }).ok).toBe(false);
    expect(del(s, { kind: 'capability', method: 'items.create' }, WS).ok).toBe(false);
    expect(del(s, { kind: 'capability', method: 'items.delete' }, { kind: 'project', projectId: P1 }).ok).toBe(false);
    const all = state([[{ grant: { kind: 'all' }, scope: WS }]], [{ kind: 'project', projectId: P1 }]);
    expect(del(all, { kind: 'all' }, { kind: 'project', projectId: P1 }).ok).toBe(false);
    expect(del(all, { kind: 'capability', method: 'items.delete' }, { kind: 'project', projectId: P1 }).ok).toBe(true);
    const admin = state([[{ grant: { kind: 'all' }, scope: WS }]], [WS]);
    expect(del(admin, { kind: 'all' }, WS).ok).toBe(true);
    expect(del(admin, { kind: 'group', group: 'default' }, WS).ok).toBe(true);
    expect(del(s, { kind: 'group', group: 'default' }, { kind: 'project', projectId: P1 }).ok).toBe(false);
  });

  it('groupes et natures : chaque capacité couverte doit être détenue ; règle : détenue sans règle ou avec la même', () => {
    const reads = state([[{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]], [WS]);
    expect(del(reads, { kind: 'group', group: 'items', nature: 'read' }, WS).ok).toBe(true);
    const r = del(reads, { kind: 'group', group: 'items' }, WS);
    expect(r.ok).toBe(false);
    // L'échantillon de trois capacités citées suit l'ordre alphabétique des méthodes : il ne dépend d'aucun nom (D2B).
    expect(r.message).toMatch(/manque notamment : /);
    const one = del(reads, { kind: 'capability', method: 'items.create' }, WS);
    expect(one.ok).toBe(false);
    expect(one.message).toMatch(/« Créer un objet »/);
    const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;
    const conditional = state([[cap('items.update', WS, mine)]], [WS]);
    expect(del(conditional, { kind: 'capability', method: 'items.update' }, WS, mine).ok).toBe(true);
    expect(del(conditional, { kind: 'capability', method: 'items.update' }, WS).ok).toBe(false);
    expect(del(state([[cap('items.update')]], [WS]), { kind: 'capability', method: 'items.update' }, WS, mine).ok).toBe(true);
  });
});

describe('cible : crochet de module (K-3) et chemins de fichiers', () => {
  const ID = '01990000-0000-7000-8000-000000000001';
  const lookup: TargetLookup = {
    item: (id) => (id === ID ? { projectId: P1, typeKey: 'action', subject: { title: '', state: null, fields: {} } } : null),
    isProject: (id) => id === P1 || id === P2,
    projectOfEntity: () => null,
    relativeFile: (path) => (path.startsWith('/ws/') ? path.slice(4) : path.startsWith('C:\\ws\\') ? path.slice(6).split('\\').join('/') : null),
    knownEntity: (id) => id === '01990000-0000-7000-8000-0000000000aa',
    moduleTarget: (method, params) => ((params as { id: string }).id === 'sub' ? { projectId: P2 } : (params as { id: string }).id === 'tpl' ? { projectId: null } : undefined),
  };
  it('le module est consulté seulement si la résolution ordinaire n’aboutit pas', () => {
    const rule = RULES.get('meetings.removeAgendaPoint')!.target;
    expect(resolveCallTarget(rule, 'meetings.removeAgendaPoint', { id: 'sub' }, lookup)).toEqual({ projectId: P2 });
    expect(resolveCallTarget(rule, 'meetings.removeAgendaPoint', { id: 'tpl' }, lookup)).toEqual(WORKSPACE_TARGET);
    expect(resolveCallTarget(rule, 'meetings.removeAgendaPoint', { id: 'zz' }, lookup)).toMatchObject({ projectId: null, unresolved: 'zz' });
    expect(resolveCallTarget(rule, 'meetings.removeAgendaPoint', { id: ID }, lookup)).toMatchObject({ projectId: P1, objectId: ID });
  });
  it('entité d’un module (M2R2-K-3) : le module d’abord, avec le seul paramètre de la règle ; l’historique ensuite', () => {
    const seen: unknown[] = [];
    const withHistory: TargetLookup = {
      ...lookup,
      projectOfEntity: (id) => (id === 'rec' || id === 'orphan' ? P2 : null),
      moduleTarget: (_method, params) => {
        seen.push(params);
        return (params as { recordingId?: string }).recordingId === 'rec' ? { projectId: P1, objectId: ID } : undefined;
      },
    };
    const rule = RULES.get('recordings.transcribe')!.target;
    expect(rule).toEqual({ kind: 'moduleEntity', param: 'recordingId' });
    // Réunion rendue par le module : objet, type et valeurs de la réunion (et non le projet trouvé dans l'historique).
    expect(resolveCallTarget(rule, 'recordings.transcribe', { recordingId: 'rec', configId: 'c', transcriptId: 'x' }, withHistory)).toMatchObject({ projectId: P1, objectId: ID, typeKey: 'action' });
    expect(seen[0]).toEqual({ recordingId: 'rec' });
    // Module muet : historique, comme une entité ordinaire.
    expect(resolveCallTarget(rule, 'recordings.transcribe', { recordingId: 'orphan' }, withHistory)).toEqual({ projectId: P2, objectId: 'orphan' });
  });
  it('réponse du module qui contredit le projet de l’objet (M2R3-K-2, X6) : cible prudente ; projet inconnu : ignorée (M2R3-K-4)', () => {
    const rule = RULES.get('recordings.previewSend')!.target;
    const answer = (found: { projectId: string | null; objectId?: string }): TargetLookup => ({ ...lookup, projectOfEntity: (id) => (id === 'rec' ? P1 : null), moduleTarget: () => found });
    // Objet de P1 annoncé sous P2 : tout l'espace (seule une permission sur tout l'espace s'applique).
    const contradiction = resolveCallTarget(rule, 'recordings.previewSend', { recordingId: 'rec' }, answer({ projectId: P2, objectId: ID }));
    expect(contradiction).toEqual({ projectId: null, unresolved: ID, incoherent: true });
    expect(scopeCovers({ kind: 'object', objectId: ID }, contradiction)).toBe(false);
    expect(scopeCovers({ kind: 'project', projectId: P2 }, contradiction)).toBe(false);
    expect(scopeCovers({ kind: 'workspace' }, contradiction)).toBe(true);
    // Projet inconnu : la réponse du module est ignorée, l'historique décide.
    expect(resolveCallTarget(rule, 'recordings.previewSend', { recordingId: 'rec' }, answer({ projectId: 'inconnu', objectId: ID }))).toEqual({ projectId: P1, objectId: 'rec' });
    expect(resolveCallTarget(rule, 'recordings.previewSend', { recordingId: 'zz' }, answer({ projectId: 'inconnu' }))).toMatchObject({ projectId: null, unresolved: 'zz' });
  });
  it('fichier : projet de l’élément du chemin, sinon espace', () => {
    const rule = RULES.get('shell.openPath')!.target;
    expect(resolveTarget(rule, { path: `/ws/files/documents/${ID}/a.docx` }, lookup)).toMatchObject({ projectId: P1, objectId: ID });
    expect(resolveTarget(rule, { path: `/ws/files/documents/${ID.toUpperCase()}/a.docx` }, lookup)).toMatchObject({ projectId: P1 });
    expect(resolveTarget(rule, { path: 'C:\\ws\\files\\documents\\modeles\\01990000-0000-7000-8000-0000000000aa\\m.docx' }, lookup)).toEqual(WORKSPACE_TARGET);
    // Prudents : sans identifiant, identifiant inconnu, hors de files/, hors de l'espace.
    for (const path of ['/ws/files/documents/modeles/m.docx', '/ws/files/x/01990000-0000-7000-8000-0000000000bb/y', '/ws/workspace.sqlite', '/ailleurs/a.docx']) {
      expect(resolveTarget(rule, { path }, lookup), path).toMatchObject({ projectId: null, unresolved: path });
    }
    // Examen d'un fichier hors de l'espace (import de modèle) : cible de l'espace.
    expect(resolveTarget(RULES.get('documents.inspectFile')!.target, { sourcePath: '/ailleurs/a.docx' }, lookup)).toEqual(WORKSPACE_TARGET);
  });
});

describe('MC36-P-6 : libellé d’une nature, élision', () => {
  it('« de lecture », « d’écriture », « d’administration »', async () => {
    const { selectorText } = await import('../../src/core/access/decision');
    const t = (nature: 'read' | 'write' | 'admin') => selectorText({ kind: 'nature', nature }, (m) => m);
    expect([t('read'), t('write'), t('admin')]).toEqual(['toutes les capacités de lecture', 'toutes les capacités d’écriture', 'toutes les capacités d’administration']);
  });
});


/*
 * T17 — rendu de l'éditeur de rôles. Sans DOM (environnement `node`), `renderToStaticMarkup` ne rend que l'état initial
 * du formulaire « Ajouter une permission » (« Une capacité »). Pour rendre le sélecteur « Groupe », l'essai fixe l'état
 * initial « Ce qui est accordé » à « Un groupe de capacités », comme un clic de la personne : seul l'appel
 * `useState('capability')` est remplacé, et seulement pendant ce rendu. Les autres essais de ce fichier n'utilisent pas
 * React (même procédé que `tests/unit-web/studio-garde-sortie.test.ts`).
 */
const t17Render = vi.hoisted(() => ({ grantKind: null as string | null }));
vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<Record<string, unknown> & { useState: (init: unknown) => unknown }>();
  return { ...react, useState: (init: unknown) => react.useState(t17Render.grantKind !== null && init === 'capability' ? t17Render.grantKind : init) };
});

describe('T17 (UC-41, D7) : groupe « providers » affiché « Utilisation de l’IA »', () => {
  const OLD = 'Fournisseurs et assistants';
  const NEW = 'Utilisation de l’IA';

  it('libellé du groupe : « Utilisation de l’IA », l’ancien libellé n’apparaît plus ; clé `providers` et clés des groupes inchangées', async () => {
    const { selectorText } = await import('../../src/core/access/decision');
    const { groupLabel } = await import('../../src/core/access/catalog');
    expect(ACCESS_GROUPS.find((g) => g.key === 'providers')?.label).toBe(NEW);
    expect(groupLabel('providers')).toBe(NEW);
    expect(selectorText({ kind: 'group', group: 'providers', nature: 'write' }, (m) => m)).toBe(`groupe « ${groupLabel('providers')} » (écriture)`);
    // Plus nulle part au catalogue affiché : groupes, entrées (libellé de groupe), libellés et notes des capacités.
    expect(ACCESS_GROUPS.map((g) => g.label)).not.toContain(OLD);
    const entries = catalogEntries(RULES);
    expect(JSON.stringify({ groups: ACCESS_GROUPS, entries })).not.toContain(OLD);
    for (const e of entries.filter((x) => x.group === 'providers')) expect(e.groupLabel, e.method).toBe(groupLabel('providers'));
    // L'ensemble des clés de groupe ne change pas (ordre compris : l'éditeur de rôles et l'aperçu trient sur cet ordre).
    expect(ACCESS_GROUPS.map((g) => g.key)).toEqual([
      'workspace', 'methods', 'projects', 'items', 'links', 'proposals', 'milestones', 'history', 'backup', 'studio', 'packs', 'meetings', 'documents',
      'templates', 'risks', 'finance', 'portfolio', 'workcal', 'imports', 'extensions', 'connectors', 'providers', 'recordings', 'files', 'access', 'sync', 'interface',
      'communications', 'checklist', 'default',
    ]);
  });

  it('règles du groupe : chaque méthode `providers.*` précisée reste dans le groupe `providers`, avec sa nature', () => {
    // Relevé à la tête 25da0a15 (après `ap-T0`) : les tranches suivantes ajoutent des méthodes, aucune ne sort du groupe.
    const before: Record<string, string> = {
      'providers.archive': 'admin', 'providers.ask': 'write', 'providers.askPreview': 'read', 'providers.askRuns': 'read', 'providers.catalog': 'read',
      'providers.clearKey': 'admin', 'providers.create': 'admin', 'providers.disable': 'admin', 'providers.enable': 'admin', 'providers.get': 'read',
      'providers.list': 'read', 'providers.preview': 'read', 'providers.run': 'write', 'providers.runs': 'read', 'providers.setKey': 'admin',
      'providers.test': 'write', 'providers.transcribe': 'write', 'providers.update': 'admin',
    };
    for (const [method, nature] of Object.entries(before)) {
      const rule = RULES.get(method);
      expect(rule, method).toBeDefined();
      expect([rule!.group, rule!.nature, rule!.status === 'default'], method).toEqual(['providers', nature, false]);
    }
    for (const rule of RULES.values()) if (rule.method.startsWith('providers.') && rule.status !== 'default') expect(rule.group, rule.method).toBe('providers');
  });

  it('un rôle enregistré avant le renommage garde ses droits, ni plus ni moins : permissions stockées par clé de groupe', () => {
    // Colonne `access_roles.permissions` : JSON des permissions (service.ts, `JSON.stringify` à l'écriture, `JSON.parse` à la lecture).
    const stored = '[{"grant":{"kind":"group","group":"providers","nature":"write"},"scope":{"kind":"project","projectId":"p1"}},{"grant":{"kind":"group","group":"providers","nature":"read"},"scope":{"kind":"workspace"}}]';
    const permissions = JSON.parse(stored) as AccessPermission[];
    const s = withGrants({
      accounts: [account],
      roles: [{ id: 'r-ia', name: 'Assistants (avant T17)', description: '', permissions, fromPreset: null, createdAt: '2026-10-01T00:00:00Z', rev: 3 }],
      assignments: [{ id: 'as-ia', accountId: 'a', roleId: 'r-ia', scope: WS, createdAt: '2026-10-01T00:00:00Z', createdBy: 'a' }],
    });
    const ask = check('providers.ask', { projectId: P1 }, s);
    expect(ask.allowed).toBe(true);
    expect(ask.reasons).toEqual([expect.objectContaining({ roleName: 'Assistants (avant T17)', permissionIndex: 0, scopeText: 'le projet « Alpha »' })]);
    expect(check('providers.askPreview', { projectId: P2 }, s).allowed).toBe(true);
    expect(check('providers.list', WORKSPACE_TARGET, s).allowed).toBe(true);
    // Pas plus de droits qu'avant : écriture limitée au projet, aucune administration du groupe, rien hors du groupe.
    expect(check('providers.ask', { projectId: P2 }, s).allowed).toBe(false);
    expect(check('providers.setKey', WORKSPACE_TARGET, s).allowed).toBe(false);
    expect(check('items.create', { projectId: P1 }, s).allowed).toBe(false);
    expect(check('connectors.create', { projectId: P1 }, s).allowed).toBe(false);
    expect(check('access.createRole', WORKSPACE_TARGET, s).allowed).toBe(false);
  });

  it('le Journal garde « Fournisseurs » (O-7 : D7 ne vise que le groupe de droits)', async () => {
    const { MODULE_ACTION_LABELS, journalActionText } = await import('../../src/core/journal/action-labels');
    expect(MODULE_ACTION_LABELS.providers).toBe('Fournisseurs');
    expect(journalActionText('providers.t17_unknown_action')).toBe('Fournisseurs');
  });

  it('écran : `access.catalog` (gestionnaire réel), éditeur de rôles et aperçu des permissions affichent « Utilisation de l’IA »', async () => {
    const { join } = await import('node:path');
    const { groupLabel } = await import('../../src/core/access/catalog');
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const { testEnv } = await import('../helpers/backend');
    // Chemins non littéraux : les types DOM (renderer, react-dom) restent hors de la configuration Node des tests.
    const modules = ['react', 'react-dom/server', '../../src/renderer/features/access/PermissionsTable', '../../src/renderer/features/access/RoleEditor'];
    const { createElement } = (await import(/* @vite-ignore */ modules[0]!)) as { createElement: (type: unknown, props: unknown) => unknown };
    const { renderToStaticMarkup } = (await import(/* @vite-ignore */ modules[1]!)) as { renderToStaticMarkup: (element: unknown) => string };
    const { PermissionsTable } = (await import(/* @vite-ignore */ modules[2]!)) as { PermissionsTable: unknown };
    const { RoleEditor } = (await import(/* @vite-ignore */ modules[3]!)) as { RoleEditor: unknown };
    const label = groupLabel('providers');
    expect(label).toBe(NEW);

    const env = testEnv();
    try {
      const app = env.makeApp({ modules: [...BACKEND_MODULES] });
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
      await app.call('access.enableTeam', { confirm: true });

      // Réponse de la méthode `access.catalog` : source du sélecteur « Groupe » de l'éditeur de rôles.
      const catalog = await app.call('access.catalog');
      expect(catalog.groups.find((g) => g.key === 'providers')?.label).toBe(label);
      expect(catalog.groups.map((g) => g.key)).toEqual(ACCESS_GROUPS.map((g) => g.key));
      expect(JSON.stringify(catalog)).not.toContain(OLD);
      for (const c of catalog.capabilities.filter((x) => x.group === 'providers')) expect(c.groupLabel, c.method).toBe(label);

      // Rôle enregistré par l'API puis relu de la base : permission du groupe par sa clé.
      const created = await app.call('access.createRole', { name: 'Assistants', permissions: [{ grant: { kind: 'group', group: 'providers', nature: 'write' }, scope: { kind: 'workspace' } }] });
      const role = (await app.call('access.roles')).find((r) => r.id === created.id)!;
      expect(role.permissions).toEqual([{ grant: { kind: 'group', group: 'providers', nature: 'write' }, scope: { kind: 'workspace' } }]);

      // Éditeur de rôles : permission listée, groupe de la liste « Capacité », puis sélecteur « Groupe ».
      const editor = (grantKind: string | null) => {
        t17Render.grantKind = grantKind;
        try {
          return renderToStaticMarkup(createElement(RoleEditor, { role, catalog, projects: [], onClose: () => undefined, onSaved: () => undefined }));
        } finally {
          t17Render.grantKind = null;
        }
      };
      const byCapability = editor(null);
      expect(byCapability).toContain(`groupe « ${label} » (écriture)`);
      expect(byCapability).toContain(`<optgroup label="${label}">`);
      expect(byCapability).not.toContain(OLD);
      expect(byCapability).toContain('<option value="group">Un groupe de capacités</option>');
      const byGroup = editor('group');
      expect(byGroup).toMatch(new RegExp(`<option value="providers"[^>]*>${label}</option>`));
      expect(byGroup).not.toContain(OLD);

      // Aperçu des permissions effectives du compte courant : en-tête du groupe.
      const mine = await app.call('access.myPermissions');
      expect(mine.capabilities.some((c) => c.group === 'providers')).toBe(true);
      const table = renderToStaticMarkup(createElement(PermissionsTable, { data: mine, idPrefix: 't17' }));
      expect(table).toContain(`<tr class="access-group-row"><th colSpan="4">${label}</th></tr>`);
      expect(table).not.toContain(OLD);
    } finally {
      env.cleanup();
    }
  });
});

describe('responsable (N+1) : catalogue (P1b)', () => {
  it('la liste des projets sans propriétaire actif est une méthode d’administration de l’espace, jamais « toujours permise » ; le N+1 n’ajoute aucune méthode « always »', () => {
    expect(RULES.get('access.ownerlessProjects')).toMatchObject({ nature: 'admin', status: 'precise', target: { kind: 'workspace' } });
    expect(RULES.get('access.ownerlessProjects')?.anyAccount).toBeFalsy();
    expect([...RULES.values()].filter((r) => r.status === 'always').map((r) => r.method).filter((m) => /ownerless|manager|updateAccount/.test(m))).toEqual([]);
  });
});
