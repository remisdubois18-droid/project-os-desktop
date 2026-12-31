/**
 * Fiche du registre des traitements (D-1433) : relève ce que cet Espace de travail garde et les réglages de cet ordinateur, puis l'écrit en Word.
 * Les réglages des autres modules sont lus par leurs méthodes, avec leurs droits. Une lecture refusée arrête tout : une fiche qui tairait un
 * service en service serait fausse. Aucun nom de personne ni de connexion n'y entre.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { resolveGuestsConfig } from '../../../core/guests/config';
import { resolveProcurementConfig } from '../../../core/procurement/config';
import { hostOfDestination, processingPlaceOf } from '../../../core/providers/catalog';
import { countBlanks, registerBlocks, type RegisterData, type RegisterFacts } from '../../../core/retention/register';
import { registerDocxParts } from '../../../core/retention/register-docx';
import { resolveSitelogConfig } from '../../../core/sitelog';
import { resolveStakeholdersConfig } from '../../../core/stakeholders/config';
import { resolveTrainingConfig } from '../../../core/training/config';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { parseJson } from '../../util/json';
import { ZipWriter } from '../../util/zip';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { hasAbsence } from '../workcal/read';

/** Présence d'une donnée, projets clos et corbeille compris (D-1521) : la fiche dit ce qui est gardé. */
const PRESENT: Partial<Record<RegisterData, string>> = {
  times: 'SELECT 1 FROM timesheets_entries',
  skills: 'SELECT 1 FROM people_skills',
  rates: 'SELECT 1 FROM resources_rates UNION ALL SELECT 1 FROM resources_project_rates UNION ALL SELECT 1 FROM sealed_rates',
  participants: 'SELECT 1 FROM meeting_participants',
  recordings: 'SELECT 1 FROM recordings',
  suppliers: 'SELECT 1 FROM suppliers_cards',
  requesters: "SELECT 1 FROM portfolio_requests WHERE requester <> '' OR sponsor <> ''",
  answers: 'SELECT 1 FROM form_receipts UNION ALL SELECT 1 FROM survey_responses',
  sends: 'SELECT 1 FROM connector_mail_sends UNION ALL SELECT 1 FROM connector_m365_sends',
  assistant: 'SELECT 1 FROM provider_answers WHERE deleted_at IS NULL',
};

function dataOf(s: WorkspaceSession): Record<RegisterData, boolean> {
  const has = (sql: string) => s.db.get(`SELECT 1 AS x FROM (${sql}) LIMIT 1`) !== undefined;
  const found = new Set<RegisterData>();
  for (const r of s.db.all<{ key: string; version: string; types: string }>(
    `SELECT p.method_key AS key, p.method_version AS version, json_group_array(DISTINCT i.type_key) AS types FROM projects p JOIN items i ON i.project_id = p.id GROUP BY 1, 2`,
  )) {
    let def;
    try {
      def = s.methods.definition(r.key, r.version);
    } catch {
      continue; // projet reçu sans sa méthode : ses types ne se lisent pas
    }
    const used = new Set(parseJson<string[]>(r.types, []));
    const add = (typeKey: string | undefined, data: RegisterData) => typeKey !== undefined && used.has(typeKey) && found.add(data);
    add(resolveGuestsConfig(def).config?.guests?.typeKey, 'guests');
    add(resolveTrainingConfig(def).config?.registrations.typeKey, 'trainees');
    for (const t of resolveStakeholdersConfig(def).config?.types ?? []) add(t.typeKey, 'stakeholders');
    for (const t of resolveProcurementConfig(def).config?.suppliers ?? []) add(t.typeKey, 'suppliers');
    const siteLog = resolveSitelogConfig(def).config;
    if (siteLog?.incidentsField) add(siteLog.typeKey, 'siteLog');
  }
  const present = (k: RegisterData) => found.has(k) || (PRESENT[k] !== undefined && has(PRESENT[k]));
  return {
    times: present('times'), skills: present('skills'), rates: present('rates'), absences: hasAbsence(s.db), participants: present('participants'), recordings: present('recordings'),
    stakeholders: present('stakeholders'), suppliers: present('suppliers'), guests: present('guests'), trainees: present('trainees'), siteLog: present('siteLog'), requesters: present('requesters'), answers: present('answers'), sends: present('sends'), assistant: present('assistant'),
  };
}

async function factsOf(ctx: ModuleContext): Promise<RegisterFacts> {
  const s = ctx.requireSession();
  const call = ctx.app.call.bind(ctx.app);
  const [recordings, providers, reading, connections, folders, team, exchange, schedule, key] = [
    await call('recordings.settings'),
    await call('providers.list'),
    await call('assistantReading.state'),
    await call('connectors.health'),
    await call('projectfolder.list'),
    await call('team.overview'),
    await call('team.exchange'),
    await call('backup.scheduleGet'),
    await call('workspace.keyStatus'),
  ];
  const kinds = new Map<string, number>();
  for (const c of connections) kinds.set(c.what, (kinds.get(c.what) ?? 0) + 1);
  return {
    workspaceName: s.info.name,
    on: s.today(),
    controller: recordings.notice?.controller.trim() || null,
    data: dataOf(s),
    password: !key.passwordSet ? 'none' : key.remembered ? 'remembered' : 'asked',
    lockAfterMinutes: (await call('workspace.lockSettings')).afterMinutes,
    recoverySheet: (await call('workspace.recoveryStatus')).sheet !== null,
    team: team.kind === 'active' ? { members: team.members.length, projects: team.projects.length, place: exchange.place?.kind ?? null } : null,
    projectFolders: folders.filter((f) => f.folder !== null).length,
    services: providers
      .filter((p) => p.enabled && p.archivedAt === null)
      .map((p) => ({ label: p.providerLabel, transcription: p.capability !== 'assistant', place: processingPlaceOf({ provider: p.providerId, sendsOutside: p.sendsOutside, host: hostOfDestination(p.destination) }) })),
    readers: reading.access.filter((a) => a.on).map((a) => ({ app: a.app, projects: a.projectIds.length })),
    connections: [...kinds].map(([what, count]) => ({ what, count })),
    recordings: recordings.retention,
    closed: (await call('retention.state')).rule,
    old: (await call('retention.oldData')).kinds,
    backups: schedule.settings && { rhythm: schedule.settings.rhythm, keep: schedule.settings.keep, synced: schedule.synced?.service ?? null, network: /^[\\/]{2}/.test(schedule.settings.destination) },
    keepPhotoPlace: (await call('cardfile.photoPlace')).keep,
  };
}

export async function exportRegister(ctx: ModuleContext, p: ApiParams<'retention.exportRegister'>): Promise<ApiResult<'retention.exportRegister'>> {
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: ctx.requireSession().info.directory,
    overwrite: p.overwrite,
    what: 'La fiche du registre',
    example: 'C:\\Users\\vous\\Documents\\fiche-du-registre.docx',
    extension: '.docx',
  });
  const blocks = registerBlocks(await factsOf(ctx));
  const zip = ZipWriter.inMemory();
  for (const part of registerDocxParts(blocks)) zip.add(part.name, Buffer.from(part.text, 'utf8'));
  zip.finish();
  const { path, replaced } = writeExportFile(target, zip.bytes(), 'Impossible d’écrire la fiche à l’emplacement choisi.');
  return { path, replaced, blanks: countBlanks(blocks) };
}
