/**
 * Descripteur **GLPI** (US-042, D-347 ; CF-FINALISATION E7-1, voie « clé d'accès » de la note de conception de T7) :
 * tickets **d'un projet GLPI**, en lecture seule, par l'API historique de GLPI (`apirest.php`), servie de GLPI 10 à 12.
 * Établi d'après le code de GLPI (GPL ; lu pour connaître l'échange, aucune ligne copiée) sur `raw.githubusercontent.com`
 * le 2026-12-15, branches `10.0/bugfixes`, `11.0/bugfixes` et `12.0/bugfixes` : `src/Api/API.php` et
 * `src/Glpi/Api/API.php` (`initSession`, `searchItems`, `returnError`), `APIRest.php` (en-têtes `Content-Range`, 206),
 * `src/Project.php` (`rawSearchOptionsToAdd` : option de recherche 450 « Projet » des tickets), `src/CommonITILObject.php`
 * et `src/Ticket.php` (options 1, 2, 3, 7, 10, 12, 14 à 19, 80 ; statuts, priorités, types). Essayé sur de vrais GLPI 10.0.28 et 11.0.14 le 2026-12-30.
 *
 * - Session : `GET apirest.php/initSession/` avec `Authorization: user_token <clé>` (« Jeton d'API » des préférences de la
 *   personne, onglet « Clés d'accès distant ») ; jeton d'application `App-Token` envoyé seulement si l'installation en
 *   exige un ; jeton rendu dans `session_token`, renvoyé dans `Session-Token` ; `killSession` à la fin, toujours.
 * - Tickets d'un projet : `GET apirest.php/search/Ticket/`, critère 450 (« Projet ») égal au numéro du projet GLPI ;
 *   colonnes demandées par `forcedisplay` ; tri par numéro de ticket (pages stables). GLPI 9.5 n'a pas ce critère (il
 *   répond 400) : il n'est plus soutenu par son éditeur.
 * - Pagination `range=<début>-<fin>` posée par le moteur, total lu dans `Content-Range`, 206 pour une page partielle ;
 *   50 par page (plafond `list_limit_max` par défaut de GLPI) ; une page plus courte est un refus, jamais un saut.
 * - Titre, catégorie et entité : GLPI 10 rend « & », « < » et « > » codés (« &#38; »), GLPI 11 tels quels (vérifié sur GLPI 10.0.28 et 11.0.14).
 * - Aucun résultat : GLPI omet la liste `data` et dit `totalcount: 0` (`absentIfZero`).
 * - Statut, priorité, urgence et type sont rendus en nombre : leurs libellés sont **fixés par le code de GLPI** (mêmes
 *   mots que le profil d'import CSV, `profiles.ts`), donc écrits ici ; la catégorie et l'entité sont lues telles quelles.
 * - Données personnelles (même règle que le profil CSV, D-284) : aucune colonne de personne ni de groupe (demandeur,
 *   technicien, observateur), aucun texte libre (description, suivis, solution).
 * - Refus lus par le **code** d'erreur de GLPI (`["ERROR_…", "texte"]`, pointeur `/0`), liste fermée ; le texte de GLPI
 *   n'est jamais repris.
 */
import type { RestSourceDescriptor } from '../descriptor';

/** Options de recherche des tickets demandées à GLPI, dans l'ordre des colonnes (2 = numéro du ticket, la clé). */
const DISPLAYED = ['2', '1', '12', '3', '10', '14', '7', '15', '18', '17', '16', '19', '80'];

const STATUS = { '1': 'Nouveau', '2': 'En cours (Attribué)', '3': 'En cours (Planifié)', '4': 'En attente', '5': 'Résolu', '6': 'Clos', '10': 'Validation' };
const LEVELS = { '1': 'Très basse', '2': 'Basse', '3': 'Moyenne', '4': 'Haute', '5': 'Très haute' };
/** Pages de GLPI que l'on copie avec son adresse. */
const GLPI_PAGES = ['apirest.php', 'api.php', 'index.php', 'front', 'plugins', 'marketplace'];
const TYPES = { '1': 'Incident', '2': 'Demande' };

export const GLPI_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'glpi-tickets',
  version: 1,
  label: 'GLPI : tickets d’un projet',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre GLPI telle qu’elle s’ouvre dans le navigateur (par exemple https://glpi.mon-organisation.fr), sans « /apirest.php ».', cutAt: GLPI_PAGES },
  auth: ['session-key'],
  tokenHint:
    'Clé d’accès : votre « Jeton d’API » GLPI (Mes préférences, onglet « Clés d’accès distant », Régénérer puis copier). Elle donne les droits de votre compte GLPI ; rien n’est renvoyé à GLPI. L’administrateur de GLPI doit avoir activé l’API et la « connexion avec un jeton externe » (Configuration, Générale, API) ; s’il a fixé un jeton d’application, saisissez-le aussi.',
  resource: {
    path: 'apirest.php/search/Ticket/',
    params: [{ key: 'projet', label: 'Numéro du projet GLPI (ID affiché sur la fiche du projet)', pattern: '[1-9][0-9]{0,9}' }],
    query: {
      'criteria[0][field]': '450',
      'criteria[0][searchtype]': 'equals',
      'criteria[0][value]': '{projet}',
      ...Object.fromEntries(DISPLAYED.map((id, i) => [`forcedisplay[${i}]`, id])),
      sort: '2',
      order: 'ASC',
    },
  },
  pagination: { kind: 'range-param', pageSize: 50 },
  records: {
    at: '/data',
    id: '/2',
    absentIfZero: '/totalcount',
    columns: [
      { label: 'Titre', pointer: '/1', as: 'text', coded: 'text' },
      {
        label: 'Statut',
        pointer: '/12',
        as: 'text',
        labels: STATUS,
      },
      { label: 'Priorité', pointer: '/3', as: 'text', labels: { ...LEVELS, '6': 'Majeure' } },
      { label: 'Urgence', pointer: '/10', as: 'text', labels: LEVELS },
      { label: 'Type', pointer: '/14', as: 'text', labels: TYPES },
      { label: 'Catégorie', pointer: '/7', as: 'text', coded: 'path' },
      { label: 'Ouverture', pointer: '/15', as: 'datetime' },
      { label: 'Échéance', pointer: '/18', as: 'date' },
      { label: 'Résolution', pointer: '/17', as: 'datetime' },
      { label: 'Clôture', pointer: '/16', as: 'datetime' },
      { label: 'Mis à jour', pointer: '/19', as: 'datetime' },
      { label: 'Entité', pointer: '/80', as: 'text', coded: 'path' },
    ],
  },
  errorCodes: {
    pointer: '/0',
    messages: {
      ERROR_LOGIN_WITH_TOKEN_DISABLED: 'GLPI n’accepte pas la connexion par jeton : l’administrateur de GLPI doit activer « Activer la connexion avec un jeton externe » (Configuration, Générale, API).',
      ERROR_GLPI_LOGIN_USER_TOKEN: 'GLPI ne reconnaît pas la clé d’accès : copiez de nouveau votre « Jeton d’API » (Mes préférences, Clés d’accès distant) et enregistrez-le dans le coffre.',
      ERROR_LOGIN_PARAMETERS_MISSING: 'GLPI n’a pas reçu la clé d’accès attendue : ressaisissez votre « Jeton d’API ».',
      ERROR_APP_TOKEN_PARAMETERS_MISSING: 'GLPI exige un jeton d’application : demandez-le à l’administrateur de GLPI et saisissez-le avec votre clé.',
      ERROR_WRONG_APP_TOKEN_PARAMETER: 'GLPI ne reconnaît pas le jeton d’application : vérifiez-le auprès de l’administrateur de GLPI.',
      ERROR_NOT_ALLOWED_IP: 'GLPI refuse les appels venant de ce poste : l’administrateur de GLPI doit autoriser son adresse dans le client d’API.',
      ERROR_SESSION_TOKEN_INVALID: 'la session GLPI a expiré pendant la lecture : relancez l’analyse.',
      ERROR_SESSION_TOKEN_MISSING: 'GLPI n’a pas reçu le jeton de session : relancez l’analyse.',
      ERROR_RIGHT_MISSING: 'votre compte GLPI n’a pas le droit de voir les tickets : demandez ce droit à l’administrateur de GLPI.',
      ERROR_RANGE_EXCEED_TOTAL: 'la liste des tickets a changé pendant la lecture : relancez l’analyse.',
      ERROR: 'GLPI refuse la demande : l’API est peut-être désactivée (Configuration, Générale, API) ; sur un GLPI 9.5, la recherche des tickets par projet n’existe pas.',
    },
  },
  session: {
    open: { path: 'apirest.php/initSession/', scheme: 'user_token' },
    token: { pointer: '/session_token', header: 'Session-Token' },
    appTokenHeader: 'App-Token',
    close: { path: 'apirest.php/killSession/' },
  },
  docsUrl: 'https://github.com/glpi-project/glpi/blob/11.0/bugfixes/apirest.md',
  checkedAgainst: 'code de GLPI 10.0, 11.0 et 12.0 (branches bugfixes), lu le 2026-12-15 ; vrais GLPI 10.0.28 et 11.0.14 essayés le 2026-12-30',
};

/**
 * **GLPI 11 et suivants, par sa page de connexion** (D-585, E7-2) : la personne se connecte sur la page de GLPI, sans clé à
 * recopier. Même liste de tickets, mêmes colonnes que `GLPI_DESCRIPTOR`, par l'API récente de GLPI (`api.php/v2.3`).
 * Établi d'après le code de GLPI `11.0/bugfixes` lu le 2026-12-24 (`src/Glpi/Api/HL` : `Router.php`, `ProjectController.php`,
 * `ITILController.php`, `ResourceAccessor.php`, `RSQL/Parser.php` ; `src/Glpi/OAuth` ; league/oauth2-server 9). Aucun GLPI
 * réel essayé.
 *
 * - Connexion : `api.php/authorize` puis `api.php/token` ; client confidentiel créé par l'administrateur, secret dans le corps.
 *   En boucle locale, le port de l'adresse de retour n'est pas comparé (RFC 8252, § 7.3).
 * - `Project/{id}/Ticket` existe depuis la version 2.3 de l'API et ne rend que les numéros des tickets liés : d'où la lecture
 *   en deux temps. Une version plus ancienne répond 404.
 * - `Assistance/Ticket` : filtre RSQL `id=in=(…)` ; `Content-Range`, 206 si d'autres pages suivent.
 * - Un jeton que GLPI ne reconnaît plus reçoit 400 « Invalid OAuth token », pas 401 (vérifié sur GLPI 11.0.14).
 * - Mêmes règles de données que ci-dessus : aucune personne, aucun texte libre n'est gardé.
 */
export const GLPI_LOGIN_DESCRIPTOR: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'glpi-tickets-connexion',
  version: 1,
  label: 'GLPI 11 : tickets d’un projet, par sa page de connexion',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de votre GLPI telle qu’elle s’ouvre dans le navigateur, en https (par exemple https://glpi.mon-organisation.fr), sans « /api.php ».', cutAt: GLPI_PAGES },
  auth: ['oauth2'],
  tokenHint:
    'L’administrateur de GLPI crée un client OAuth (Configuration, Clients OAuth) avec le droit « api » et l’adresse de retour http://127.0.0.1/project-os. Il vous donne l’identifiant et le secret du client. Vous vous connectez ensuite sur la page de GLPI, avec votre compte habituel.',
  resource: {
    path: 'api.php/v2.3/Assistance/Ticket',
    params: [{ key: 'projet', label: 'Numéro du projet GLPI (ID affiché sur la fiche du projet)', pattern: '[1-9][0-9]{0,9}' }],
    query: {},
    linkedIds: { path: 'api.php/v2.3/Project/{projet}/Ticket', at: '', id: '/items_id', param: 'filter', template: 'id=in=({ids})' },
  },
  pagination: { kind: 'start-limit', pageSize: 50 },
  records: {
    at: '',
    id: '/id',
    skipIf: ['/is_deleted'],
    columns: [
      { label: 'Titre', pointer: '/name', as: 'text' },
      { label: 'Statut', pointer: '/status/id', as: 'text', labels: STATUS },
      { label: 'Priorité', pointer: '/priority', as: 'text', labels: { ...LEVELS, '6': 'Majeure' } },
      { label: 'Urgence', pointer: '/urgency', as: 'text', labels: LEVELS },
      { label: 'Type', pointer: '/type', as: 'text', labels: TYPES },
      { label: 'Catégorie', pointer: '/category/name', as: 'text' },
      { label: 'Ouverture', pointer: '/date', as: 'datetime' },
      { label: 'Échéance', pointer: '/resolution_date', as: 'date' },
      { label: 'Résolution', pointer: '/date_solve', as: 'datetime' },
      { label: 'Clôture', pointer: '/date_close', as: 'datetime' },
      { label: 'Mis à jour', pointer: '/date_mod', as: 'datetime' },
      { label: 'Entité', pointer: '/entity/completename', as: 'text' },
    ],
  },
  oauth: { grant: 'authorization-code', authorizePath: 'api.php/authorize', tokenPath: 'api.php/token', scopes: ['api'], redirectPath: '/project-os', clientAuth: 'secret-in-body', tokenRefused: { status: 400, pointer: '/title', value: 'Invalid OAuth token' } },
  docsUrl: 'https://help.glpi-project.org/documentation/modules/configuration/oauth-clients',
  checkedAgainst: 'code de GLPI 11.0 (branche bugfixes, API 2.3), lu le 2026-12-24 ; vrai GLPI 11.0.14 essayé le 2026-12-30',
};
