/** « Créer un modèle » (D-622, D-623) : un nom, un point de départ, une méthode facultative ; l'écriture s'ouvre ensuite. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TemplateDetail } from '../../../../core/contracts/api/documents';
import type { CreatedFormat } from '../../../../core/contracts/api/documents-template-editor';
import { starterContent, TEMPLATE_STARTERS } from '../../../../core/documents/template-starters';
import { call } from '../../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useCharter } from '../../../components/charter';
import { useRunner } from '../../../components/use-runner';
import { AssociationFields, mostUsed, useReferenceMethods, type Association } from '../AssociationFields';

export const KIND_NAMES: Record<CreatedFormat, { title: string; file: string }> = {
  docx: { title: 'Créer un modèle Word', file: 'un vrai fichier Word' },
  xlsx: { title: 'Créer un modèle Excel', file: 'un vrai classeur Excel' },
  pptx: { title: 'Créer un modèle PowerPoint', file: 'une vraie présentation PowerPoint' },
};

export function CreateTemplateDialog({ format, onClose, onCreated }: { format: CreatedFormat; onClose: () => void; onCreated: (t: TemplateDetail) => void }) {
  const starters = TEMPLATE_STARTERS[format];
  const [name, setName] = useState('');
  const [starter, setStarter] = useState(starters[0]!.key);
  const [association, setAssociation] = useState<Association | null>(null);
  const charter = useCharter();
  const hasCharter = !!charter.data?.charter;
  const [dressed, setDressed] = useState(true);
  const { run, error, busy } = useRunner();
  // Méthode déjà choisie : celle du plus grand nombre de projets. Sans elle, le modèle ne peut ni recevoir de données ni être publié.
  const methods = useReferenceMethods();
  const chosen = useRef(false);
  useEffect(() => {
    if (chosen.current || !methods.data) return;
    chosen.current = true;
    const most = mostUsed(methods.data);
    if (most) setAssociation({ methodKey: most.key, typeKey: '' });
  }, [methods.data]);
  const submitting = useRef(false);
  const id = `template-new-${format}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const title = name.trim();
    if (!title || submitting.current) return;
    submitting.current = true;
    try {
      const chosen = association?.typeKey ? { methodKey: association.methodKey, typeKey: association.typeKey } : null;
      const made = await run(async () => {
        const catalog = chosen ? await call('documents.sources', chosen) : null;
        return call('documents.createTemplate', { format, name: title, ...chosen, ...starterContent(format, starter, title, catalog), ...(dressed ? {} : { charter: false }) });
      }, 'Modèle créé');
      if (made) onCreated(made);
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      title={KIND_NAMES[format].title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={id} disabled={busy || !name.trim() || (!!association && !association.typeKey)}>
            Créer et écrire
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id={id} onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor={`${id}-name`} required>
          <input id={`${id}-name`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <fieldset className="page-starters">
          <legend>Point de départ</legend>
          {starters.map((s) => (
            <label key={s.key} className="page-starter">
              <input type="radio" name={`${id}-starter`} value={s.key} checked={starter === s.key} onChange={() => setStarter(s.key)} />
              <span>
                <strong>{s.label}</strong>
                <span className="small muted">{s.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <AssociationFields
          idPrefix={id}
          value={association}
          onChange={(next) => {
            chosen.current = true;
            setAssociation(next);
          }}
          allowNone
        />
        {hasCharter && (
          <label className="checkbox">
            <input type="checkbox" checked={dressed} onChange={(e) => setDressed(e.target.checked)} data-testid="template-with-charter" /> Avec la charte de vos documents
          </label>
        )}
        <p className="muted small">Le modèle est {KIND_NAMES[format].file} : il s’ouvre aussi sans Project OS.</p>
      </form>
    </Modal>
  );
}
