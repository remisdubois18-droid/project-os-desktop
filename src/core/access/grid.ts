/**
 * Grille fine des droits, tranche G1a : compilation d'une grille en permissions d'aujourd'hui (conception
 * `docs/conception/grille-droits-2026-11-27.md` § 3.2 ; D-274 (1)). Fonction pure, **jamais enregistrée** : la décision la
 * rappelle à chaque lecture de l’état (`compileGridGrants`, tranche G1b-1), comme les lectures dérivées du N+1.
 *
 * Ce que produit `compileGrid` : des permissions qu'un administrateur pourrait déjà écrire à la main aujourd'hui, donc
 * aucune sorte de compte nouvelle :
 * - seulement des sélecteurs `{ kind: 'capability', method }`, jamais `group`, `nature` ni `all` : une méthode non classée
 *   n'est accordée par aucune case (règle 1) ;
 * - aucune `rule` ;
 * - portée `{ kind: 'project', projectId }` ou `{ kind: 'type', typeKey, projectId }` : jamais l'espace, jamais un type sans
 *   projet (les lectures du socle à `anyScope` valent pour l'espace par la décision existante ; les deux écritures du socle,
 *   ses propres heures, ne valent que pour le projet).
 *
 * Ce qui n'est pas compris n'accorde rien : grille `null`, ou refusée par `accessGridSchema` (contrat), ou sans projet →
 * liste vide.
 *
 * Choix prudents (fiche, corrections 3 du moment A, et journal de G1a) :
 * - « toutes les lignes d'éléments » (liens et resserrement) : les dix lignes de `GRID_ELEMENT_LINES`, que la méthode leur
 *   donne un type ou non ;
 * - resserrement **niveau par niveau** : la famille E d'un niveau est compilée une fois sur le projet si les dix lignes
 *   d'éléments sont au moins à ce niveau (toutes au même niveau : la règle 6 de la conception) ; sinon type par type. Une
 *   capacité E dont la cible ne porte pas de type (`board.get`, `board.moveCards`, `label.get`, `checklist.counts`…) n'est
 *   compilée que par ce resserrement ; ainsi chaque niveau compile le précédent ;
 * - liste (L) seulement si un type de la méthode est sur une ligne au moins sur Voir ;
 * - ligne d'éléments sans type dans la méthode : sa case ne compile rien (ni famille E, ni vue de module) ;
 * - capacité nommée d'une ligne d'éléments (réunions, documents…) à cible d'élément : seulement sur les types de cette ligne ;
 * - capacité nommée d'une ligne de module (temps, enregistrements…) à cible d'élément seulement : seulement sur les types
 *   que la grille ouvre (lecture : au moins Voir ; écriture : au moins Modifier).
 *
 * Relance 1 (D-274, réponses 15 et 16 ; relecture du moment C, R2) :
 * - socle : les lectures, et les deux écritures de ses propres heures (`GRID_OWN_TIME_WRITES`), accordées à toute grille
 *   comprise, quel que soit le niveau de « Temps » ; aucune autre écriture ne passe par le socle ;
 * - ligne `ia` : rien n'est compilé tant que les dix lignes d'éléments ne sont pas au moins sur Voir (lectures de la ligne)
 *   ou au moins sur Modifier (écritures : aucune proposition créée sur un type que le compte ne modifie pas) ; les
 *   capacités qui partent d'une transcription (`GRID_AI_RECORDING_CAPABILITIES`) demandent en plus `enregistrements` au
 *   moins sur Voir. Monter une case ne retire jamais rien.
 *
 * G1b-1 (D-274, réponses 17 et 28) :
 * - ligne `import` : les écritures (« Importer : Modifier ») ne sont compilées que si les dix lignes d'éléments sont au
 *   moins sur Modifier (réponse 17 : « seulement s'il modifie tout ») ; « Importer : Voir » ne change pas ;
 * - liste des personnes (`personnes`, soit `people.list`, lecture seule) : compilée sur le projet dès qu'une des dix
 *   lignes d'éléments est au moins sur Modifier (réponse 28), pour choisir une personne ; `anyScope` la rend valable sans
 *   projet. La réponse est réduite aux noms par le service (`access/service.ts`, `filterResult`) ;
 * - `compileGridGrants` : les entrées `gridGrants` de l'état de décision, une par attribution à grille comprise. La
 *   grille n'est lue que sur le rôle « Partage : Personnalisé », de portée projet ; rien n'est jamais rangé dans un rôle.
 */
import { ACCESS_GRID_LINES, accessGridLevel, accessGridSchema, accessLevelAtLeast, type AccessAssignment, type AccessGrid, type AccessGridLineKey, type AccessLevel, type AccessPermission, type AccessScope } from '../contracts/api/access';
import type { ObjectTypeDef } from '../contracts/method';
import { CAPABILITY_PRECISIONS } from './catalog';
import { GRID_AI_RECORDING_CAPABILITIES, GRID_CAPABILITY_PLACES, GRID_ELEMENT_LINES, GRID_OWN_TIME_WRITES, gridLineOfTraits, outsideGridByRule, parseGridPlace, type GridPlaceKey, type GridPlaceLevel } from './domains';
import type { GridGrant } from './decision';
import { CUSTOM_SHARING_ROLE_ID } from './sharing';
import type { TargetRule } from './targets';

/** Type d'élément de la méthode du projet, tel que la compilation le lit. */
export type GridTypeDef = Pick<ObjectTypeDef, 'key' | 'traits'>;

/**
 * Ce que la cible d'une capacité peut porter : `typed` (un élément, toujours avec son type : `item`, `newItem`) ; `mixed`
 * (un élément typé, ou une entité, un chemin, une proposition qui peuvent se résoudre au projet seul) ; `untyped` (le projet
 * ou l'espace, jamais un type).
 */
export type GridTargetTyping = 'typed' | 'mixed' | 'untyped';

export function gridTargetTyping(rule: TargetRule): GridTargetTyping {
  switch (rule.kind) {
    case 'item':
    case 'newItem':
      return 'typed';
    case 'entity':
    case 'moduleEntity':
    case 'proposal':
    case 'path':
      return 'mixed';
    case 'project':
      return rule.typeParam ? 'mixed' : 'untyped';
    case 'optionalProject':
    case 'workspace':
      return 'untyped';
    case 'firstOf': {
      const kinds = new Set(rule.rules.map(gridTargetTyping));
      return kinds.size === 1 ? [...kinds][0]! : 'mixed';
    }
  }
}

const ELEMENT_LINE_SET: ReadonlySet<AccessGridLineKey> = new Set(GRID_ELEMENT_LINES);
const OWN_TIME_WRITES: ReadonlySet<string> = new Set(GRID_OWN_TIME_WRITES);
const AI_RECORDING_CAPABILITIES: ReadonlySet<string> = new Set(GRID_AI_RECORDING_CAPABILITIES);

/** Niveau d'élément qu'exige une capacité nommée d'une ligne de module sur l'élément visé : lire → Voir, écrire → Modifier. */
const itemNeed = (level: GridPlaceLevel): AccessLevel => (level === 'view' ? 'view' : 'edit');

/** Compile la grille d'un accès personnalisé à `projectId`, pour les types de la méthode de ce projet. */
export function compileGrid(grid: AccessGrid | null, projectId: string, types: readonly GridTypeDef[]): AccessPermission[] {
  if (grid === null || typeof projectId !== 'string' || projectId === '') return [];
  const parsed = accessGridSchema.safeParse(grid);
  if (!parsed.success) return [];
  const g = parsed.data;
  const level = (line: AccessGridLineKey): AccessLevel => accessGridLevel(g, line);
  const reaches = (line: AccessGridLineKey, wanted: AccessLevel) => accessLevelAtLeast(level(line), wanted);
  /** Les dix lignes d'éléments sont au moins à ce niveau (resserrement niveau par niveau, liens). */
  const everyElementLine = (wanted: AccessLevel) => GRID_ELEMENT_LINES.every((line) => reaches(line, wanted));
  const typed = types.map((t) => ({ key: t.key, line: gridLineOfTraits(t.traits) }));
  const typesOf = (line: AccessGridLineKey) => typed.filter((t) => t.line === line);
  const typesReaching = (wanted: AccessLevel) => typed.filter((t) => reaches(t.line, wanted));

  const out = new Map<string, AccessPermission>();
  const onProject: AccessScope = { kind: 'project', projectId };
  const add = (method: string, scope: AccessScope) => {
    const permission: AccessPermission = { grant: { kind: 'capability', method }, scope };
    out.set(JSON.stringify(permission), permission);
  };
  const addTypes = (method: string, keys: readonly { key: string }[]) => {
    for (const t of keys) add(method, { kind: 'type', typeKey: t.key, projectId });
  };

  for (const [key, methods] of Object.entries(GRID_CAPABILITY_PLACES) as [GridPlaceKey, readonly string[]][]) {
    const place = parseGridPlace(key);
    if (place.kind === 'outside') continue;
    for (const method of methods) {
      const precision = Object.prototype.hasOwnProperty.call(CAPABILITY_PRECISIONS, method) ? CAPABILITY_PRECISIONS[method]! : undefined;
      // Méthode inconnue du catalogue, ou hors grille par règle : rien (défense en profondeur ; l'instantané le signale).
      if (!precision || outsideGridByRule(precision)) continue;
      const typing = gridTargetTyping(precision.target);
      switch (place.kind) {
        case 'socle':
          // Seules écritures du socle : ses propres heures (réponse 15). Toute autre écriture qui y serait rangée n'accorde rien.
          if (precision.nature !== 'read' && !OWN_TIME_WRITES.has(method)) break;
          // Accordé dès qu'une case est au moins sur Voir : toujours, la fiche du projet ne descend pas sous Voir.
          if (ACCESS_GRID_LINES.some((l) => reaches(l.key, 'view'))) add(method, onProject);
          break;
        case 'list':
          if (typesReaching('view').length > 0) add(method, onProject);
          break;
        case 'links':
          if (everyElementLine('edit')) add(method, onProject);
          break;
        case 'people':
          // Réponse 28 : la liste des personnes, en lecture seule, dès qu'une ligne d'éléments est au moins sur Modifier.
          if (precision.nature === 'read' && GRID_ELEMENT_LINES.some((line) => reaches(line, 'edit'))) add(method, onProject);
          break;
        case 'element':
          if (everyElementLine(place.level)) add(method, onProject);
          else if (typing !== 'untyped') addTypes(method, typesReaching(place.level));
          break;
        case 'line': {
          if (!reaches(place.line, place.level)) break;
          // Réponse 17 (D-274) : « Importer : Modifier » seulement s'il modifie tout — un import crée ou change des éléments de tout type.
          if (place.line === 'import' && place.level === 'edit' && !everyElementLine('edit')) break;
          if (place.line === 'ia') {
            // R2 : l'assistant ne lit ni n'écrit au-delà de ce que le compte lit ou modifie dans tout le projet.
            if (!everyElementLine(itemNeed(place.level))) break;
            // Depuis une transcription : seulement si les enregistrements sont au moins lus.
            if (AI_RECORDING_CAPABILITIES.has(method) && !reaches('enregistrements', 'view')) break;
          }
          if (ELEMENT_LINE_SET.has(place.line)) {
            const own = typesOf(place.line);
            if (own.length === 0) break;
            if (typing === 'untyped') add(method, onProject);
            else addTypes(method, own);
          } else if (typing === 'typed') {
            const need = itemNeed(place.level);
            if (everyElementLine(need)) add(method, onProject);
            else addTypes(method, typesReaching(need));
          } else {
            add(method, onProject);
          }
          break;
        }
      }
    }
  }
  const scopeKey = (s: AccessScope) => (s.kind === 'type' ? `1:${s.typeKey}` : '0');
  return [...out.values()].sort((a, b) => {
    const ma = (a.grant as { method: string }).method;
    const mb = (b.grant as { method: string }).method;
    return ma < mb ? -1 : ma > mb ? 1 : scopeKey(a.scope) < scopeKey(b.scope) ? -1 : scopeKey(a.scope) > scopeKey(b.scope) ? 1 : 0;
  });
}

/**
 * Attribution à grille (G1b-1) : la grille n'est lue que sur le rôle « Partage : Personnalisé », de portée projet, et
 * seulement si le contrat la comprend (`accessGridSchema`). Partout ailleurs : `null` — rien n'est accordé, rien n'est reçu.
 * Seule définition, lue par `compileGridGrants` et par la réception (`reach.ts`).
 */
export function gridOfAssignment(assignment: AccessAssignment): { projectId: string; grid: AccessGrid } | null {
  if (assignment.roleId !== CUSTOM_SHARING_ROLE_ID || assignment.scope.kind !== 'project' || assignment.grid == null) return null;
  const parsed = accessGridSchema.safeParse(assignment.grid);
  return parsed.success ? { projectId: assignment.scope.projectId, grid: parsed.data } : null;
}

/**
 * Entrées `gridGrants` de l'état de décision (G1b-1) : une par attribution à grille comprise, compilée pour les types de la
 * méthode de son projet. `typesOf` rend `null` si le projet est introuvable ou sa méthode illisible : aucune entrée. Une
 * compilation vide ne laisse aucune entrée non plus. Fonction pure ; rien n'est enregistré.
 */
export function compileGridGrants(assignments: readonly AccessAssignment[], typesOf: (projectId: string) => readonly GridTypeDef[] | null): GridGrant[] {
  const out: GridGrant[] = [];
  for (const assignment of assignments) {
    const held = gridOfAssignment(assignment);
    if (!held) continue;
    const types = typesOf(held.projectId);
    if (!types) continue;
    const permissions = compileGrid(held.grid, held.projectId, types);
    if (permissions.length > 0) out.push({ assignmentId: assignment.id, accountId: assignment.accountId, projectId: held.projectId, permissions });
  }
  return out;
}
