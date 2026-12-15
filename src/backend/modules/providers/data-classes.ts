/**
 * Réglage des données envoyées à l'IA et accords par classe (UC-41, tranche T15 ; contrat
 * `src/core/contracts/api/assistantSettings.ts`, règles pures `src/core/providers/data-classes.ts`).
 *
 * - `provider_data_settings` : une seule ligne (`id = 'space'`), les classes cochées par l'administrateur. Absente,
 *   illisible, ou liste qui contient une clé inconnue : aucune classe (le plus strict), pas même les clés connues.
 * - `provider_data_consents` : accord par classe d'une connexion, lié à sa destination et à la date de son accord général.
 *   Décocher une classe la retire de tous les accords, dans la même transaction.
 * - Les deux tables sont **propres au poste** tant que le réglage n'est pas répliqué (zone « équipe complète » en
 *   pause) : en équipe, un poste qui rejoint n'a aucune ligne, donc aucune classe. Chaque changement est écrit au journal,
 *   sans aucune donnée de projet.
 */
import type { DataClassAccordState, DataClassesState } from '../../../core/contracts/api/assistantSettings';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { PosError } from '../../../core/contracts/errors';
import { consentAssistants } from '../../../core/providers/consent';
import {
  checkClassAccord,
  classAccordMissing,
  classNouns,
  DATA_CLASSES,
  normalizeClasses,
  readClasses,
  sameClasses,
  type ClassAccord,
  type ClassAccordConnection,
  type DataClassKey,
} from '../../../core/providers/data-classes';
import type { WorkspaceSession } from '../../workspace/session';

/** Assistant dont le contexte lit des champs d'éléments : concerné par toutes les classes. */
export const DATA_CLASS_ASSISTANT = 'project';
/**
 * Assistants dont l'accord de connexion permet un accord par classe : le Projet, et « Tous les projets » (D-354 : extraits
 * de textes longs et montants).
 */
export const CLASS_ACCORD_ASSISTANTS: readonly string[] = [DATA_CLASS_ASSISTANT, 'portfolio'];
const namesClassAssistant = (consent: Parameters<typeof consentAssistants>[0]) => consentAssistants(consent).some((a) => CLASS_ACCORD_ASSISTANTS.includes(a));
/** Identifiant fixe des événements du réglage dans le journal. */
export const DATA_CLASSES_EVENT_ID = 'data-classes';
const SETTING_ID = 'space';
const EVENT_KIND = 'provider';

export const SETTING_CHANGED_DURING_SEND =
  'Le réglage des données envoyées à l’IA, ou l’accord de la connexion pour ces données, a changé pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';

interface SettingRow {
  classes: string;
  set_at: string;
  set_by: string;
}

interface AccordRow {
  config_id: string;
  classes: string;
  destination: string;
  config_consent_at: string;
  by_name: string;
  at: string;
}

export interface StoredSetting {
  classes: DataClassKey[];
  setAt: string | null;
  setBy: string | null;
}

/** Connexion vue par l'accord par classe (registre des envois ou liste des connexions). */
export interface AccordTarget extends ClassAccordConnection {
  configId: string;
}

export class DataClassStore {
  constructor(private readonly s: WorkspaceSession) {}

  /** Réglage en vigueur sur ce poste ; aucune classe sans ligne ou si la valeur est douteuse. */
  setting(): StoredSetting {
    const row = this.s.db.get<SettingRow>('SELECT classes, set_at, set_by FROM provider_data_settings WHERE id = ?', SETTING_ID);
    if (!row) return { classes: [], setAt: null, setBy: null };
    return { classes: readClasses(row.classes), setAt: row.set_at, setBy: row.set_by };
  }

  /** Remplace le réglage ; identique : rien n'est écrit. Une classe retirée quitte tous les accords par connexion. */
  set(input: readonly string[], accountId: string | null): void {
    const classes = normalizeClasses(input);
    this.s.tx(() => {
      const current = this.setting();
      // Une ligne douteuse (illisible, clé inconnue, doublon : `readClasses` ne la rend pas telle quelle) est toujours
      // réécrite, même pour « aucune classe » : elle redevient lisible. Elle valait déjà « aucune classe ».
      // Même règle pour un accord : une liste d'accord douteuse ne couvre rien (`readClasses` rend une liste vide), et
      // la boucle ci-dessous la supprime au premier réglage enregistré.
      const row = this.s.db.get<SettingRow>('SELECT classes, set_at, set_by FROM provider_data_settings WHERE id = ?', SETTING_ID);
      const readable = !row || JSON.stringify(readClasses(row.classes)) === row.classes;
      if (readable && sameClasses(current.classes, classes) && (row || classes.length === 0)) return;
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO provider_data_settings (id, classes, set_at, set_by, set_by_account_id) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET classes = excluded.classes, set_at = excluded.set_at, set_by = excluded.set_by, set_by_account_id = excluded.set_by_account_id`,
        SETTING_ID,
        JSON.stringify(classes),
        now,
        this.s.actor.name,
        accountId,
      );
      for (const a of this.s.db.all<AccordRow>('SELECT config_id, classes, destination, config_consent_at, by_name, at FROM provider_data_consents')) {
        const kept = readClasses(a.classes).filter((k) => classes.includes(k));
        if (kept.length === 0) this.s.db.run('DELETE FROM provider_data_consents WHERE config_id = ?', a.config_id);
        else if (JSON.stringify(kept) !== a.classes) this.s.db.run('UPDATE provider_data_consents SET classes = ? WHERE config_id = ?', JSON.stringify(kept), a.config_id);
      }
      this.s.record({
        projectId: null,
        entityKind: EVENT_KIND,
        entityId: DATA_CLASSES_EVENT_ID,
        action: 'updated',
        data: {
          ref: 'Données envoyées à l’IA',
          summary: classes.length ? `Données envoyées à l’IA : ${classNouns(classes)} autorisés par l’administrateur (en plus du minimum)` : 'Données envoyées à l’IA : le minimum seul (textes longs, personnes et montants retirés)',
          classes,
        },
      });
    });
  }

  #accord(configId: string): (ClassAccord & { by: string; at: string }) | null {
    const row = this.s.db.get<AccordRow>('SELECT config_id, classes, destination, config_consent_at, by_name, at FROM provider_data_consents WHERE config_id = ?', configId);
    if (!row) return null;
    return { classes: readClasses(row.classes), destination: row.destination, configConsentAt: row.config_consent_at, by: row.by_name, at: row.at };
  }

  /** Classes voulues que l'accord de la connexion ne couvre pas. */
  missing(conn: AccordTarget, wanted: readonly DataClassKey[]): DataClassKey[] {
    return classAccordMissing(this.#accord(conn.configId), conn, wanted);
  }

  /** Refus (`VALIDATION`) si une classe voulue n'a pas l'accord de la connexion ; ne lit aucune donnée de projet. */
  check(conn: AccordTarget, wanted: readonly DataClassKey[]): void {
    if (!wanted.length) return;
    checkClassAccord(this.#accord(conn.configId), conn, wanted);
  }

  /**
   * Accord de la connexion pour exactement ces classes (liste vide : retiré). Refusé hors d'une connexion activée, sous
   * accord général en vigueur, qui nomme l'assistant Projet ; refusé pour une classe que le réglage ne coche pas.
   */
  accept(config: ProviderConfig, input: readonly string[], accountId: string | null): void {
    const classes = normalizeClasses(input);
    this.s.tx(() => {
      if (classes.length === 0) {
        const removed = this.s.db.run('DELETE FROM provider_data_consents WHERE config_id = ?', config.id).changes;
        if (removed) this.#record(config, 'Accord retiré pour les textes longs, les personnes et les montants', []);
        return;
      }
      if (!config.enabled || config.archivedAt || !config.consent) throw new PosError('VALIDATION', 'Cette connexion n’est pas activée : donnez d’abord son accord général dans « Services d’IA ».');
      if (!namesClassAssistant(config.consent)) throw new PosError('VALIDATION', 'L’accord de cette connexion ne nomme ni l’assistant « Projet » ni « Tous les projets » : ces données ne le concernent pas.');
      const allowed = this.setting().classes;
      const outside = classes.filter((k) => !allowed.includes(k));
      if (outside.length) throw new PosError('VALIDATION', `L’accord ne peut porter que sur des données cochées dans le réglage : ${classNouns(outside)} ne le sont pas.`);
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO provider_data_consents (config_id, classes, destination, config_consent_at, by_name, account_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(config_id) DO UPDATE SET classes = excluded.classes, destination = excluded.destination, config_consent_at = excluded.config_consent_at,
           by_name = excluded.by_name, account_id = excluded.account_id, at = excluded.at`,
        config.id,
        JSON.stringify(classes),
        config.destination,
        config.consent.at,
        this.s.actor.name,
        accountId,
        now,
      );
      this.#record(config, `Accord donné pour envoyer ${classNouns(classes)} à ${config.destination}`, classes);
    });
  }

  #record(config: ProviderConfig, what: string, classes: DataClassKey[]): void {
    this.s.record({
      projectId: null,
      entityKind: EVENT_KIND,
      entityId: DATA_CLASSES_EVENT_ID,
      action: 'updated',
      data: { ref: 'Données envoyées à l’IA', summary: `Connexion « ${config.label} » : ${what}`, configId: config.id, classes },
    });
  }

  /** État montré à l'écran : classes, dernier réglage, accords des connexions activées qui nomment l'assistant Projet. */
  state(configs: readonly ProviderConfig[], team: boolean): DataClassesState {
    const setting = this.setting();
    const accords: DataClassAccordState[] = configs
      .filter((c) => c.enabled && !c.archivedAt && c.consent && namesClassAssistant(c.consent))
      .map((c) => {
        const conn = { configId: c.id, destination: c.destination, consentAt: c.consent!.at };
        const missing = this.missing(conn, setting.classes);
        const accord = this.#accord(c.id);
        const valid = accord !== null && accord.destination === c.destination && accord.configConsentAt === c.consent!.at;
        return {
          configId: c.id,
          label: c.label,
          destination: c.destination,
          sendsOutside: c.sendsOutside,
          covered: setting.classes.filter((k) => !missing.includes(k)),
          missing,
          by: valid ? accord.by : null,
          at: valid ? accord.at : null,
        };
      });
    return {
      classes: DATA_CLASSES.map((c) => ({ key: c.key, label: c.label, description: c.description, allowed: setting.classes.includes(c.key) })),
      setAt: setting.setAt,
      setBy: setting.setBy,
      stationOnly: team,
      accords,
    };
  }
}
