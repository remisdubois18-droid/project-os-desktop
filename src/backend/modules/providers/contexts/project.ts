/**
 * Contexte de l'assistant « Projet — questions et point » (fiche `assistants-projet-admin` v14.2, §2.2 et §2.2.1 ;
 * tranche T1b). Règle des lectures (D9 = A) : le projet entier doit être lisible (`projects.get`, jamais une copie
 * partielle), un appel `items.list` par type choisi, sans `filterResult` : un type n'est envoyé que si le compte en lit
 * **chaque** élément vivant. Aucune lecture publique « le compte lit chaque élément d'un type » n'existe entre modules
 * (`readsAllLiveItems` est privée, le module `access` ne s'importe pas) : la lecture entière d'un type se déduit des
 * permissions effectives du compte (`access.myPermissions`, capacité `items.get`) — une permission **sans règle** dont
 * la portée couvre le projet ou ce type. Un type lu seulement par règle (« @moi ») ou par objet, ou dont le droit ne
 * se lit pas avec certitude, est nommé « non lisible en entier » et rien n'en part (par défaut : non). Chaque lecture
 * réussie est notée sans contenu (`{ method, params }`) pour être rejouée après la réponse.
 *
 * Tranche T15 : les textes longs, les personnes et les montants des éléments ne partent que pour les classes cochées par
 * l'administrateur (`options.classes`) ; sinon ils sont comptés et dits « retirés » à l'aperçu (`contexts/classes.ts`).
 */
import { PosError } from '../../../../core/contracts/errors';
import type { Item, ProjectDetail } from '../../../../core/contracts/entities';
import type { AskInput } from '../../../../core/contracts/api/providers';
import { isIsoDate } from '../../../../core/domain/dates';
import { findState, findType, findWorkflow, roleValue } from '../../../../core/domain/method-model';
import type { RoleKey } from '../../../../core/contracts/method';
import type { DataClassKey } from '../../../../core/providers/data-classes';
import { proposalInstructions, type AskPersonChoice } from '../../../../core/providers/ask-proposals';
import type { PeopleState } from '../../../../core/contracts/api/people';
import { projectWritable } from '../../../../core/domain/project-writable';
import { buildContextPack, type PackItem, type PackType } from '../context-pack';
import { applyDataClasses, classValuesOf, type ClassValue } from './classes';
import type { AskContext, ContextBuilder, ContextCall, ContextRead } from './types';

/** Refus du Projet quand le compte ne lit pas le projet entier (aucune requête n'est faite). */
export const PROJECT_WHOLE_MESSAGE = 'L’assistant Projet demande la lecture du projet entier.';

/** Consigne système fixe, montrée à l'aperçu avec le reste de la requête. */
export const PROJECT_SYSTEM =
  'Tu es l’assistant « Projet » de Project OS. Tu réponds en français, de façon brève, uniquement à partir des données fournies par l’utilisateur. Tu ne modifies rien : tu proposes au plus des changements, seulement si les consignes le permettent, et la personne décide de chacun.';

/** Libellés des rôles de date envoyés (la valeur est lue dans le champ que le type désigne). */
const DATE_ROLES: readonly (readonly [RoleKey, string])[] = [
  ['start', 'début'],
  ['due', 'échéance'],
  ['date', 'date'],
];

const isForbidden = (e: unknown) => PosError.is(e) && e.code === 'FORBIDDEN';

/** Types lus en entier : tous en V1 individuelle (D-313). */
async function entireReader(_call: ContextCall, _projectId: string): Promise<(typeKey: string) => boolean> {
  await Promise.resolve();
  return () => true;
}

export const projectContext: ContextBuilder = {
  assistant: 'project',
  async build(input: AskInput, call: ContextCall, options?: { token?: string; classes?: readonly DataClassKey[] }): Promise<AskContext> {
    if (input.assistant !== 'project') throw new PosError('VALIDATION', 'Ce constructeur de contexte est celui de l’assistant Projet.');
    const reads: ContextRead[] = [];
    const read = async <T>(method: string, params: unknown): Promise<T> => {
      const result = (await call(method, params)) as T;
      reads.push({ method, params });
      return result;
    };

    let detail: ProjectDetail;
    try {
      detail = await read<ProjectDetail>('projects.get', { id: input.projectId });
    } catch (e) {
      if (isForbidden(e)) throw new PosError('FORBIDDEN', PROJECT_WHOLE_MESSAGE);
      throw e;
    }
    // Copie partielle reçue du point : exclue (D5 b, REV-DR-9).
    if (detail.project.copy) throw new PosError('FORBIDDEN', PROJECT_WHOLE_MESSAGE);
    const method = detail.method.definition;
    const entire = await entireReader(call, input.projectId);

    const types: PackType[] = [];
    // Valeurs de classe (textes longs, personnes, montants) des éléments lus en entier, par liste blanche (T15) : elles ne
    // partent que pour les classes cochées par l'administrateur ; sinon elles sont seulement comptées (« retirées »).
    const classValues = new Map<string, ClassValue[]>();
    for (const key of input.perimeter.typeKeys) {
      const def = findType(method, key);
      if (!def) throw new PosError('VALIDATION', `Le type « ${key} » n’existe pas dans la méthode du projet.`);
      let listed: Item[] | null = null;
      try {
        listed = await read<Item[]>('items.list', { projectId: input.projectId, typeKeys: [key] });
      } catch (e) {
        if (!isForbidden(e)) throw e;
      }
      const whole = listed !== null && entire(key);
      if (whole) for (const it of listed!) classValues.set(it.id, classValuesOf(method, key, it.fields));
      const items: PackItem[] = whole
        ? listed!.map((it) => ({
            id: it.id,
            ref: it.ref,
            title: it.title,
            state: findState(findWorkflow(method, key), it.state)?.label ?? it.state,
            phase: method.phases.find((p) => p.key === it.phase)?.label ?? it.phase,
            dates: DATE_ROLES.flatMap(([role, label]) => {
              const value = roleValue(def, role, it.fields);
              return isIsoDate(value) ? [{ role: label, value }] : [];
            }),
          }))
        : [];
      types.push({ key, label: def.label, readEntire: whole, items });
    }

    const phase = method.phases.find((p) => p.key === detail.project.currentPhase)?.label ?? detail.project.currentPhase;
    const classes = [...(options?.classes ?? [])];
    // Changements proposables (D-324) : seulement pour un projet que la personne peut modifier, et sur les types envoyés.
    const writable = projectWritable(detail.project);
    // Responsable proposé (D-332) : seulement si la classe « Personnes » est cochée (et couverte par l'accord de la
    // connexion), et parmi les seules fiches de personnes déjà nommées dans un champ « personne » des éléments envoyés —
    // ce que l'accord décrit ; jamais toute la liste de l'espace. Masquées comme le reste à l'envoi. Refus de lecture : aucune.
    let people: AskPersonChoice[] = [];
    if (writable && classes.includes('project.people')) {
      const named = new Set([...classValues.values()].flat().filter((v) => v.key === 'project.people').map((v) => v.value.trim()));
      try {
        const listed = named.size ? await read<PeopleState>('people.list', undefined) : { people: [] };
        people = listed.people
          .filter((p) => named.has(p.name.trim()) || p.aliases.some((a) => named.has(a.name.trim())))
          .map((p) => ({ name: p.name, aliases: p.aliases.map((a) => a.name) }));
      } catch (e) {
        if (!isForbidden(e)) throw e;
      }
    }
    const assemble = (choices: AskPersonChoice[]) => {
      const proposals = writable ? proposalInstructions(method, types.filter((t) => t.readEntire).map((t) => t.key), choices) : [];
      const applied = applyDataClasses(
        buildContextPack({
          project: { name: detail.project.name, phase },
          types,
          question: input.question,
          ...(input.history?.length ? { history: input.history } : {}),
          ...(options?.token ? { token: options.token } : {}),
          ...(proposals.length ? { proposals } : {}),
        }),
        classValues,
        classes,
      );
      return { proposals, pack: applied.pack, cut: applied.outcome.cut };
    };
    let assembled = assemble(people);
    // Classe « Personnes » retirée par la borne d'une demande : ses noms ne partent pas non plus dans les consignes.
    if (people.length && assembled.cut.includes('project.people')) {
      people = [];
      assembled = assemble(people);
    }
    const { proposals, pack } = assembled;
    return {
      assistant: 'project',
      projectId: input.projectId,
      kinds: ['instructions.fixed', ...pack.kinds],
      entries: pack.entries,
      text: pack.text,
      notices: pack.notices,
      partialNotice: pack.partialNotice,
      sent: pack.sent,
      notSent: pack.notSent,
      reads,
      classes,
      ...(proposals.length ? { proposable: { method, ...(people.length ? { people } : {}) } } : {}),
    };
  },
};
