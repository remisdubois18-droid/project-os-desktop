/**
 * « Comprendre les champs » (CH-73, ticket UI-05 du lot UI) : aide hors ligne pendant la saisie d'un risque ou
 * d'une ligne budgétaire, depuis la fiche (lien contextuel) ou la rubrique Aide.
 *
 * Deux niveaux distincts, jamais confondus :
 * - « Votre méthode » : labels, options, champs calculés et rôles configurés lus dans la définition de la méthode
 *   du projet (`form`, `description`, `options`, blocs `modules.risks` / `modules.finance`) ; les explications de
 *   criticité et de niveaux sont celles du noyau (`computeRiskRegister`), aucune formule n'est inventée ;
 * - « Exemple générique » : texte repris de `docs/ergonomie/ECHELLES.md` (document en lecture seule pour U) —
 *   toujours marqué « Exemple », jamais présenté comme les seuils de la méthode ; quatre niveaux et 90 % ne sont
 *   pas universels.
 *
 * Aucun appel réseau, aucune écriture : le contenu est calculé localement ; l'aide n'installe pas l'exemple et ne
 * modifie jamais la méthode. Le fichier vit dans `features/projects/` : les autres modules d'interface ne peuvent
 * pas importer `features/help/` (frontière), l'inverse est permis — l'Aide réutilise ce composant.
 */
import { useId } from 'react';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { formSections } from '../../../core/domain/method-model';
import { resolveRisksConfig } from '../../../core/risks/config';
import { computeRiskRegister } from '../../../core/risks/register';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { Badge, Modal } from '../../components/ui';

export const FIELDS_HELP_TITLE = 'Comprendre les champs';

/* ------------------------------------------------------------- Exemple générique
 * Texte repris de `docs/ergonomie/ECHELLES.md` (CH-66), lecture seule : les tableaux et exemples y sont copiés
 * tels quels. Toujours affichés sous le marquage « Exemple » du composant. */

const ECHELLES_PROBABILITE: [string, string][] = [
  ['Rare', 'Peu probable, mais pas impossible.'],
  ['Possible', 'Peut arriver ; déjà vu ailleurs.'],
  ['Probable', 'Arrivera sans doute si rien ne change.'],
  ['Quasi certain', 'Arrivera presque sûrement.'],
];

const ECHELLES_IMPACT: [string, string][] = [
  ['Faible', 'Gênant, sans conséquence durable.'],
  ['Modéré', 'Retard ou surcoût absorbable.'],
  ['Fort', 'Retard ou surcoût sensible.'],
  ['Critique', 'Remet en cause le projet ou sa date de fin.'],
];

const ECHELLES_CRITICITE: [string, string, string][] = [
  ['Rare × Faible', '1 × 1', '1'],
  ['Possible × Fort', '2 × 3', '6'],
  ['Probable × Modéré', '3 × 2', '6'],
  ['Quasi certain × Critique', '4 × 4', '16'],
];

const ECHELLES_NIVEAUX: [string, string][] = [
  ['Faible', '1'],
  ['Moyen', '4'],
  ['Élevé', '8'],
  ['Critique', '12'],
];

function ScaleTable({ rows }: { rows: [string, string][] }) {
  return (
    <div className="table-wrap">
      <table aria-label="Niveaux et lecture simple" className="table">
        <thead>
          <tr>
            <th scope="col">Niveau</th>
            <th scope="col">Lecture simple</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([n, t]) => (
            <tr key={n}>
              <td>{n}</td>
              <td>{t}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bloc « Exemple générique » : ECHELLES.md tel quel, marqué explicitement comme exemple. */
function EchellesExemple() {
  const t = useId();
  return (
    <section data-testid="fields-help-exemple" aria-labelledby={t}>
      <h3 id={t}>Exemple générique</h3>
      <div className="banner banner-info" role="note">
        Exemple — les niveaux et seuils ci-dessous sont génériques, pas les vôtres : quatre niveaux et 90 % ne sont
        pas universels. Votre méthode peut en choisir d’autres ; tout se règle dans Méthodes.
      </div>
      <h4>Probabilité d’un risque — quatre niveaux dans l’exemple</h4>
      <p className="small">La probabilité dit la chance que le risque arrive. L’exemple propose quatre niveaux, du plus faible au plus fort.</p>
      <ScaleTable rows={ECHELLES_PROBABILITE} />
      <p className="small muted">
        Exemple : pour un risque « retard de livraison d’un matériau », choisissez « Possible » si un retard est déjà arrivé sur un autre chantier,
        « Rare » si le fournisseur n’a jamais eu de retard.
      </p>
      <h4>Impact d’un risque — quatre niveaux dans l’exemple</h4>
      <p className="small">L’impact dit l’effet sur le projet si le risque arrive. L’exemple propose quatre niveaux, du plus faible au plus fort.</p>
      <ScaleTable rows={ECHELLES_IMPACT} />
      <p className="small muted">Exemple : le même retard de livraison est « Fort » s’il bloque d’autres travaux, « Faible » si le matériau n’est pas urgent.</p>
      <h4>Criticité = probabilité × impact (exemple, de 1 à 16)</h4>
      <p className="small">
        Chaque niveau a un rang de 1 à 4 : sa place dans la liste (Rare = 1 … Quasi certain = 4 ; Faible = 1 … Critique = 4). La criticité est le
        produit des deux rangs. Elle est calculée par l’application ; vous ne la saisissez pas.
      </p>
      <div className="table-wrap">
        <table aria-label="Exemples de criticité" className="table">
          <thead>
            <tr>
              <th scope="col">Lecture</th>
              <th scope="col">Calcul</th>
              <th scope="col">Criticité</th>
            </tr>
          </thead>
          <tbody>
            {ECHELLES_CRITICITE.map(([l, c, v]) => (
              <tr key={l}>
                <td>{l}</td>
                <td>{c}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small">
        L’exemple répartit ensuite la criticité en quatre niveaux de couleur. Le niveau retenu est le plus élevé dont le seuil est atteint.
      </p>
      <div className="table-wrap">
        <table aria-label="Niveaux de criticité" className="table">
          <thead>
            <tr>
              <th scope="col">Niveau</th>
              <th scope="col">À partir de</th>
            </tr>
          </thead>
          <tbody>
            {ECHELLES_NIVEAUX.map(([n, s]) => (
              <tr key={n}>
                <td>{n}</td>
                <td>{s}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Exemples : une criticité de 6 est « Moyen » ; une criticité de 9 est « Élevé » ; une criticité de 16 est « Critique ».</p>
      <h4>Budget : prévu, commandé, payé (exemple)</h4>
      <p className="small">Chaque ligne budgétaire suit trois montants, dans l’ordre du cycle d’achat.</p>
      <ul className="small">
        <li>
          <strong>Montant prévu</strong> : la somme prévue avant toute commande. Exemple : « 1 500 » pour l’achat de licences prévu.
        </li>
        <li>
          <strong>Montant commandé</strong> : la somme commandée, déjà payée comprise. Exemple : bon de commande de 1 200 € signé, dont 400 € déjà payés :
          1 200 €.
        </li>
        <li>
          <strong>Montant payé</strong> : la somme réellement payée. Exemple : une facture de 1 200 € réglée.
        </li>
        <li>
          <strong>Reste à commander</strong> : calculé par l’application (prévu − commandé). Exemple : 1 500 € prévus, 1 200 € commandés → 300 € restent
          à commander.
        </li>
      </ul>
      <p className="small">
        Quand le montant payé dépasse le montant commandé, l’onglet Budget le signale ; la cause du dépassement s’écrit dans l’onglet Budget
        (« Écrire la cause… »), pas dans un champ de la méthode.
      </p>
      <p className="small">
        L’exemple affiche un avertissement quand le total commandé (ou payé) atteint 90 % du total prévu. Exemple : 10 000 € prévus → avertissement
        dès 9 000 € commandés. Au-delà du prévu, l’écart est signalé comme un dépassement.
      </p>
      <p className="small">
        Le cycle d’achat d’exemple suit quatre états : <strong>Demandée → Commandée → Réceptionnée → Payée</strong>, avec « Annulée » possible tant
        que la ligne n’est pas payée. « Commander » exige le montant commandé ; « Payer » exige le montant payé.
      </p>
    </section>
  );
}

/**
 * Aide « Comprendre les champs ». `type` et `method` sont fournis depuis la fiche d'un élément ; absents (rubrique
 * Aide), seuls les repères communs et l'exemple sont montrés.
 */
export function FieldsHelp({ type, method }: { type?: ObjectTypeDef | undefined; method?: MethodDefinition | undefined }) {
  const tMethode = useId();
  const tRegles = useId();
  const fieldOf = (key: string | undefined) => (key ? type?.fields.find((f) => f.key === key) : undefined);

  // Configuration de la méthode, si elle en a une : rôles des champs pour ce type (aucun rôle inventé).
  const riskState = method && type ? resolveRisksConfig(method) : null;
  const riskCfg = type ? riskState?.config?.types.find((t) => t.typeKey === type.key) : undefined;
  const financeState = method && type ? resolveFinanceConfig(method) : null;
  const budget = financeState?.config?.budget;
  const budgetCfg = type ? budget?.types.find((t) => t.typeKey === type.key) : undefined;
  const envelope = budget?.envelopeField ? method?.projectFields.find((f) => f.key === budget.envelopeField) : undefined;

  // Explications de la cotation : celles du noyau, calculées pour ce type (registre à vide — même règle qu'à
  // l'écran, aucune formule réécrite). Seules les phrases « Criticité » et « Niveau » servent la fiche.
  const riskExplain =
    method && type && riskState?.config && riskCfg
      ? computeRiskRegister(method, riskState, [], { typeKey: type.key }).explanations.filter((e) => e.startsWith('Criticité') || e.startsWith('Niveau'))
      : [];

  // Rôle joué par chaque champ du type, quand la méthode le déclare (affiché en badge à côté du libellé).
  const roleOf = new Map<string, string>();
  if (riskCfg) {
    roleOf.set(riskCfg.probabilityField, 'probabilité');
    roleOf.set(riskCfg.impactField, 'impact');
    if (riskCfg.scoreField) roleOf.set(riskCfg.scoreField, 'criticité');
  }
  if (budgetCfg) {
    if (budgetCfg.plannedField) roleOf.set(budgetCfg.plannedField, 'prévu');
    if (budgetCfg.committedField) roleOf.set(budgetCfg.committedField, 'commandé');
    if (budgetCfg.actualField) roleOf.set(budgetCfg.actualField, 'payé');
    if (budgetCfg.categoryField) roleOf.set(budgetCfg.categoryField, 'catégorie budgétaire');
  }

  const fieldLabel = (key: string | undefined) => fieldOf(key)?.label ?? key;

  return (
    <div className="fields-help">
      {type ? (
        <section data-testid="fields-help-methode" aria-labelledby={tMethode}>
          <h3 id={tMethode}>Votre méthode — « {type.label} »</h3>
          {type.description && <p>{type.description}</p>}
          {riskCfg && (
            <>
              <h4>Cotation du risque</h4>
              <ul className="plain-list small">
                <li>Probabilité : champ « {fieldLabel(riskCfg.probabilityField)} ».</li>
                <li>Impact : champ « {fieldLabel(riskCfg.impactField)} ».</li>
                {riskCfg.scoreField && <li>Criticité : champ « {fieldLabel(riskCfg.scoreField)} ».</li>}
              </ul>
              <p className="small muted">Les options de probabilité et d’impact vont de la plus faible à la plus forte, dans l’ordre de votre méthode.</p>
              <ul className="plain-list small">
                {riskExplain.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </>
          )}
          {budgetCfg && (
            <>
              <h4>Montants budgétaires</h4>
              <ul className="plain-list small">
                {budgetCfg.plannedField && <li>Prévu : champ « {fieldLabel(budgetCfg.plannedField)} ».</li>}
                {budgetCfg.committedField && <li>Commandé : champ « {fieldLabel(budgetCfg.committedField)} ».</li>}
                {budgetCfg.actualField && <li>Payé : champ « {fieldLabel(budgetCfg.actualField)} ».</li>}
              </ul>
              {budget?.warningRatio !== undefined && (
                <p className="small">Seuil d’alerte de votre méthode : {Math.round(budget.warningRatio * 100)} % du prévu.</p>
              )}
              {envelope && <p className="small">Enveloppe du projet : champ « {envelope.label} » de la fiche projet.</p>}
              <p className="small muted">Totaux, écarts et alertes : calculés et expliqués dans la rubrique « Budget ».</p>
            </>
          )}
          <h4>Champs de la fiche</h4>
          {formSections(type).map((section) => (
            <section key={section.key}>
              {section.label && <h5>{section.label}</h5>}
              {section.description && <p className="small muted">{section.description}</p>}
              <ul className="plain-list">
                {section.fields.map((f) => {
                  const refType = f.refType ? method?.objectTypes.find((t) => t.key === f.refType)?.label : undefined;
                  return (
                    <li key={f.key}>
                      <strong>{f.label}</strong>
                      {f.required && (
                        <>
                          {' '}
                          <Badge tone="warning">obligatoire</Badge>
                        </>
                      )}
                      {f.formula && (
                        <>
                          {' '}
                          <span className="computed-tag">calculé</span>
                        </>
                      )}
                      {roleOf.get(f.key) && (
                        <>
                          {' '}
                          <Badge tone="info">{roleOf.get(f.key)}</Badge>
                        </>
                      )}
                      {f.description && <p className="small muted">{f.description}</p>}
                      {(f.options?.length ?? 0) > 0 && <p className="small muted">Options : {f.options!.map((o) => o.label).join(', ')}.</p>}
                      {refType && <p className="small muted">Référence vers « {refType} ».</p>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </section>
      ) : (
        <p>
          Chaque projet suit sa méthode : les noms, options et seuils de vos fiches viennent d’elle. Dans la fiche d’un risque ou d’une ligne
          budgétaire, le lien « {FIELDS_HELP_TITLE} » décrit les champs de cette méthode.
        </p>
      )}
      <section aria-labelledby={tRegles}>
        <h3 id={tRegles}>Dans tous les formulaires</h3>
        <ul className="plain-list">
          <li>Un champ suivi d’une astérisque (*) est obligatoire : la fiche ne s’enregistre pas tant qu’il est vide.</li>
          <li>Un champ marqué « calculé » est rempli par l’application ; vous ne le saisissez pas.</li>
          <li>La phrase sous le nom d’un champ explique quoi saisir ; elle vient de votre méthode.</li>
          <li>Une section repliée s’ouvre d’un clic ; une erreur la déplie d’elle-même.</li>
        </ul>
      </section>
      <EchellesExemple />
    </div>
  );
}

/**
 * Dialogue « Comprendre les champs » ouvert par-dessus la fiche (pile de dialogues, UI-03) : la fiche reste montée,
 * la saisie et le focus sont conservés ; Échap et le fond ne ferment que ce dialogue.
 */
export function FieldsHelpModal({ type, method, onClose }: { type: ObjectTypeDef; method: MethodDefinition; onClose: () => void }) {
  return (
    <Modal title={FIELDS_HELP_TITLE} onClose={onClose} wide>
      <FieldsHelp type={type} method={method} />
    </Modal>
  );
}

/** Vrai si le lien « Comprendre les champs » s'affiche sur la fiche de ce type (risque ou ligne budgétaire). */
export function fieldsHelpApplies(type: ObjectTypeDef): boolean {
  return type.traits.includes('risk') || type.traits.includes('cost');
}
