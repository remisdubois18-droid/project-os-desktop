/**
 * Les champs du document et leur contrôle, vus depuis l'espace des modèles (UC-24, B2). **Affichage seulement** : le réglage
 * (type, caractère obligatoire, valeurs permises) reste dans la méthode, que « Régler ces champs dans Méthodes » ouvre ;
 * aucune écriture ici. Le panneau lit la méthode de la version qu'il nomme : version validée pour un modèle publié, dernière
 * version publiée pour un brouillon (ce contre quoi sa publication validera les liens).
 */
import { useContext } from 'react';
import type { TemplateDetail, TemplateVersion } from '../../../core/contracts/api/documents';
import type { FieldDef } from '../../../core/contracts/method';
import { autoBindSummary, type AutoBindResult } from '../../../core/documents/auto-bindings';
import { describeField, needsCopyToChange } from '../../../core/documents/field-controls';
import { usedDocFieldKeys } from '../../../core/documents/generation-fields';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import { MOTS } from './mots-modeles';

/** Marche à suivre en mots simples ; elle diffère selon l'origine de la méthode (voir `methods.createDraft`). */
function Steps({ methodKey, typeLabel }: { methodKey: string; typeLabel: string }) {
  if (needsCopyToChange(methodKey)) {
    return (
      <p className="small" data-steps="copy">
        Cette méthode est fournie avec l’application : copiez la méthode dans Méthodes (la copie reçoit un autre nom), modifiez le type « {typeLabel} » de la copie, publiez-la, passez vos projets à la copie, puis copiez les modèles
        vers la copie (« Copier… » vers une autre méthode : un modèle reste lié à la méthode d’origine et ses liens ne sont pas repris ; « Relier automatiquement » aide).
      </p>
    );
  }
  return (
    <p className="small" data-steps="version">
      Pour les changer : créez une nouvelle version de la méthode dans Méthodes, modifiez le type « {typeLabel} », publiez-la, puis passez vos projets à cette version — sans la copier.
    </p>
  );
}

export function FieldControlsView({
  methodKey,
  methodName,
  methodVersion,
  typeLabel,
  fields,
  usedKeys,
  onOpenMethods,
}: {
  methodKey: string | null;
  methodName: string | null;
  methodVersion: string | null;
  typeLabel: string | null;
  fields: readonly FieldDef[];
  usedKeys: readonly string[];
  onOpenMethods: () => void;
}) {
  if (!methodKey) {
    return (
      <section className="documents-block" aria-labelledby="documents-fields-title" data-field-controls="none">
        <h3 id="documents-fields-title">{MOTS.champsDuDocument}</h3>
        <p className="muted small">{MOTS.choisirPourVoir}</p>
      </section>
    );
  }
  const rows = fields.map(describeField);
  return (
    <section className="documents-block" aria-labelledby="documents-fields-title" data-field-controls="shown">
      <h3 id="documents-fields-title">Champs du document</h3>
      <p className="small">
        Ces réglages viennent de la méthode « {methodName ?? methodKey} » (version {methodVersion}). Un projet resté sur une version plus ancienne de la méthode suit les réglages de sa propre version.
      </p>
      {rows.length === 0 ? (
        <p className="muted small">Le type « {typeLabel} » n’a aucun champ propre : seuls le titre, la référence et le statut sont demandés.</p>
      ) : (
        <table className="table documents-fields">
          <caption className="sr-only">Champs du type « {typeLabel} » et leur contrôle</caption>
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">Type</th>
              <th scope="col">Obligatoire</th>
              <th scope="col">Valeurs permises</th>
              <th scope="col">Utilisé par le modèle</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-field={r.key}>
                <th scope="row">{r.label}</th>
                <td>
                  {r.typeLabel} {r.computed && <Badge tone="neutral">calculé</Badge>}
                </td>
                <td>{r.computed ? 'Non saisissable' : r.required ? 'Oui' : 'Non'}</td>
                <td>{r.allowed.length ? r.allowed.join(', ') : r.bounds ?? '—'}</td>
                <td>{usedKeys.includes(r.key) ? 'Oui' : 'Non'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Steps methodKey={methodKey} typeLabel={typeLabel ?? ''} />
      <Button onClick={onOpenMethods} data-open-methods="true">
        {MOTS.reglerDansMethodes}
      </Button>
    </section>
  );
}

/** Champs du type « document » d'une version de méthode, lus de la version que le panneau nomme. */
export function useDocFields(t: TemplateDetail, version: TemplateVersion, draftMethodVersion: string | undefined) {
  const methodVersion = version.status === 'published' ? version.validatedMethodVersion ?? undefined : draftMethodVersion;
  const record = useQuery(
    () => (t.methodKey && t.typeKey && methodVersion ? call('methods.get', { key: t.methodKey, version: methodVersion }) : Promise.resolve(null)),
    [t.methodKey, t.typeKey, methodVersion],
    exceptProjectContent,
  );
  const type = record.data?.definition.objectTypes.find((o) => o.key === t.typeKey);
  return { record, methodVersion, fields: type?.fields ?? [], type };
}

export function FieldControlsPanel({ t, version, draftMethodVersion }: { t: TemplateDetail; version: TemplateVersion; draftMethodVersion: string | undefined }) {
  // Sans contexte de navigation (essai, rendu isolé), le bouton ne fait rien : aucune erreur.
  const nav = useContext(NavigationContext);
  const { record, methodVersion, fields, type } = useDocFields(t, version, draftMethodVersion);
  if (!t.methodKey) return <FieldControlsView methodKey={null} methodName={null} methodVersion={null} typeLabel={null} fields={[]} usedKeys={[]} onOpenMethods={() => undefined} />;
  if (record.error) return <ErrorBanner error={record.error} />;
  if (!record.data || !type) return <Spinner />;
  return (
    <FieldControlsView
      methodKey={t.methodKey}
      methodName={record.data.name}
      methodVersion={methodVersion ?? record.data.version}
      typeLabel={type.label}
      fields={fields}
      usedKeys={usedDocFieldKeys(version.bindings)}
      onOpenMethods={() => nav?.navigate({ kind: 'section', key: 'studio' })}
    />
  );
}

/** Résumé de « Relier automatiquement » : une proposition lue avant d'enregistrer, jamais une écriture silencieuse. */
export function AutoBindSummary({ result }: { result: AutoBindResult }) {
  return (
    <div className="banner banner-info documents-note" role="status" data-auto-bind="true">
      {autoBindSummary(result)} {MOTS.rienEnregistre}
    </div>
  );
}
