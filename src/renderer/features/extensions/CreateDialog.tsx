/**
 * Création d'une extension depuis l'espace (partage, UC-38) : méthodes publiées et modèles choisis, retrait des métadonnées
 * identifiantes des modèles proposé par défaut (R-16, EC-33 : ce retrait ne rend pas un modèle anonyme), fichier de destination choisi par l'utilisateur.
 */
import { useState, type FormEvent } from 'react';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { FileChoice } from '../../components/file-choice';
import { FILE_FILTERS } from './labels';
import { ContentReviewDetails } from '../projects/content-review';

export function CreateDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const methods = useQuery(() => call('methods.list'), [], exceptProjectContent);
  const templates = useQuery(() => call('documents.listTemplates', {}), [], exceptProjectContent);
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [description, setDescription] = useState('');
  const [publisher, setPublisher] = useState('');
  const [license, setLicense] = useState('');
  const [chosenMethods, setChosenMethods] = useState<string[]>([]);
  const [chosenTemplates, setChosenTemplates] = useState<Record<string, boolean>>({});
  const [target, setTarget] = useState('');
  // Remplacement d'un fichier existant confirmé par la fenêtre du système (R-41) : il porte sur le nom choisi — un
  // chemin retapé à la main n'est jamais confirmé ; le service refuse alors (`CONFLICT`, message affiché).
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  // Les méthodes fournies avec le logiciel sont déjà présentes partout : elles ne se partagent pas.
  const shareable = (methods.data ?? []).filter((m) => !m.key.startsWith('builtin.') && m.status !== 'draft');
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const nothing = chosenMethods.length === 0 && Object.keys(chosenTemplates).length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await call('extensions.create', {
        targetPath: target.trim(),
        overwrite: replaceConfirmed,
        id: id.trim(),
        name,
        version: version.trim(),
        ...(description.trim() ? { description } : {}),
        ...(publisher.trim() ? { publisher } : {}),
        ...(license.trim() ? { license: license.trim() } : {}),
        methods: chosenMethods.map((ref) => {
          const [key, v] = ref.split('@') as [string, string];
          return { key, version: v };
        }),
        templates: Object.entries(chosenTemplates).map(([templateId, anonymize]) => ({ templateId, anonymize })),
      });
      toast.success(`Extension créée${r.replaced ? ' (fichier existant remplacé)' : ''} : ${r.path}`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Créer une extension à partager"
      onClose={onClose}
      wide
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="extension-create-form" disabled={busy || nothing || !id.trim() || !name.trim() || !target.trim()}>
            Créer le fichier
          </Button>
        </>
      }
    >
      <form id="extension-create-form" onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={error} />
        <p className="muted">
          Le fichier créé contient les versions publiées et les modèles choisis, avec leurs empreintes, et la date de création. Il ne contient aucune
          donnée de projet ni votre nom de profil : seul l’éditeur, si vous l’indiquez, y est inscrit ; un modèle dont les métadonnées identifiantes ne
          sont pas retirées les garde (auteur, société…). Rien n’est modifié dans cet Espace de travail.
        </p>
        <p className="banner banner-info small" data-info="non-signee">
          Une extension créée ici n’est pas signée. Au réglage de départ, elle est donc refusée là où elle est reçue. Pour l’installer, la personne doit
          d’abord décocher « Exiger une signature valide » dans la « Politique de signature de l’Espace de travail », page « Extensions ».
        </p>
        <div className="form-grid">
          <FormField label="Nom de l’extension" htmlFor="ext-name" required>
            <input id="ext-name" value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="Identifiant" htmlFor="ext-id" required hint="Minuscules, chiffres, « _ » et « . » (ex. partage.suivi_simple).">
            <input id="ext-id" value={id} onChange={(e) => setId(e.target.value)} />
          </FormField>
          <FormField label="Version" htmlFor="ext-version" required hint="Format 1.0.0">
            <input id="ext-version" value={version} onChange={(e) => setVersion(e.target.value)} />
          </FormField>
          <FormField label="Licence (facultatif)" htmlFor="ext-license" hint="Identifiant SPDX, par exemple CC-BY-4.0.">
            <input id="ext-license" value={license} onChange={(e) => setLicense(e.target.value)} />
          </FormField>
          <FormField label="Éditeur (facultatif)" htmlFor="ext-publisher" hint="Texte libre, inscrit tel quel dans le fichier ; laissez vide pour ne pas vous identifier.">
            <input id="ext-publisher" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </FormField>
          <FormField label="Description (facultatif)" htmlFor="ext-description">
            <input id="ext-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
        </div>
        <fieldset className="checkbox-group">
          <legend>Méthodes publiées</legend>
          {methods.data && shareable.length === 0 && <p className="muted small">Aucune méthode publiée de l’Espace de travail à partager (les méthodes fournies ne se partagent pas).</p>}
          {shareable.map((m) => {
            const ref = `${m.key}@${m.version}`;
            return (
              <label key={ref} className="checkbox">
                <input type="checkbox" checked={chosenMethods.includes(ref)} onChange={() => setChosenMethods((l) => toggle(l, ref))} />
                {m.name} {m.version} <span className="muted small">({m.key})</span>
              </label>
            );
          })}
        </fieldset>
        <fieldset className="checkbox-group">
          <legend>Modèles de documents</legend>
          <p className="banner banner-warning small" data-warning="contenu-visible">
            Retirer les métadonnées ne rend pas un modèle anonyme : son contenu visible (texte, noms, logos, images) est copié tel quel. Relisez-le
            avant de partager l’extension.
          </p>
          {templates.data?.length === 0 && <p className="muted small">Aucun modèle dans cet Espace de travail.</p>}
          {(templates.data ?? []).map((t) => {
            const chosen = t.id in chosenTemplates;
            return (
              <div key={t.id}>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={chosen}
                    onChange={() =>
                      setChosenTemplates((all) => {
                        const next = { ...all };
                        if (chosen) delete next[t.id];
                        else next[t.id] = true;
                        return next;
                      })
                    }
                  />
                  {t.name}
                </label>
                {chosen && (
                  <label className="checkbox extension-sub">
                    <input type="checkbox" checked={chosenTemplates[t.id]} onChange={(e) => setChosenTemplates((all) => ({ ...all, [t.id]: e.target.checked }))} />
                    Retirer les métadonnées identifiantes de « {t.name} » (auteur, société…)
                  </label>
                )}
                {chosen && (
                  <div className="extension-sub">
                    <ContentReviewDetails label={`Relire le contenu visible de « ${t.name} »`} load={() => call('documents.reviewTemplate', { templateId: t.id })} />
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
        <FormField label="Fichier de destination" htmlFor="ext-target" required>
          <FileChoice
            id="ext-target"
            value={target}
            choose={async () => {
              const chosen = await call('shell.chooseSaveTarget', { title: 'Enregistrer l’extension', filters: FILE_FILTERS, defaultPath: `${id || 'extension'}-${version}.posext` });
              if (!chosen) return null;
              setReplaceConfirmed(chosen.replaceConfirmed);
              return chosen.path;
            }}
            onChosen={setTarget}
            onError={setError}
          />
        </FormField>
        {replaceConfirmed && <p className="banner banner-info">Le fichier choisi existe déjà : vous avez confirmé son remplacement.</p>}
      </form>
    </Modal>
  );
}
