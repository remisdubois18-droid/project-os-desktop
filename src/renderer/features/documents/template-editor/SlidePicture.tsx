/** Image d'une présentation composée (D-676) : choisie ou déposée, préparée comme celle d'une page Word, puis citée par son empreinte. */
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { NativePicture, NativePictures } from '../../../../core/contracts/api/documents';
import { TEMPLATE_DESIGN_LIMITS as LIMITS, type PictureDesign } from '../../../../core/contracts/api/documents-template-editor';
import { whiteboardImageBytes } from '../../../../core/diagrams/whiteboard-image';
import { preparePicture } from '../../../components/rich-editor/page/picture';
import { Button, FormField } from '../../../components/ui';

/** Images connues du modèle, l'ajout d'une autre, et le suivi d'une préparation : l'enregistrement l'attend. */
export const KnownPictures = createContext<{ known: NativePictures; add: (id: string, picture: NativePicture) => void; /** Une image se prépare. */ busy: boolean; track: (work: Promise<void>) => void }>({ known: {}, add: () => undefined, busy: false, track: () => undefined });

async function fingerprint(bytes: Uint8Array): Promise<string> {
  const read = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer));
  return [...read].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Choix d'un fichier d'image. `pick` ouvre la boîte de l'ordinateur, `take` prend un fichier déposé ; `field` se pose dans l'écran. */
export function usePictureChoice(label: string, onPicked: (id: string) => void): { pick: () => void; take: (file: File) => void; busy: boolean; problem: string | null; field: ReactNode } {
  const { add, track } = useContext(KnownPictures);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef(onPicked);
  live.current = onPicked;
  const read = async (file: File) => {
    setBusy(true);
    setProblem(null);
    try {
      const made = await preparePicture(file);
      const bytes = made.ok ? whiteboardImageBytes(made.picture.data) : made;
      if (!made.ok || !bytes.ok) return setProblem(`L’image n’a pas été ajoutée : ${bytes.ok ? '' : bytes.problem}`);
      const id = await fingerprint(bytes.bytes);
      // Posée avant la fin de la préparation : l'enregistrement qui l'attend la trouve.
      flushSync(() => {
        add(id, made.picture);
        live.current(id);
      });
    } finally {
      setBusy(false);
    }
  };
  const take = (file: File) => track(read(file));
  return {
    pick: () => input.current?.click(),
    take,
    busy,
    problem,
    field: (
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden aria-label={label} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) take(file);
      }} />
    ),
  };
}

export function PictureShown({ picture, className }: { picture: PictureDesign; className?: string }) {
  const known = useContext(KnownPictures).known[picture.id];
  return known ? <img className={className} src={`data:${known.mime};base64,${known.data}`} alt={picture.alt} /> : null;
}

/** Place d'une image sur la diapositive : vide, elle se remplit d'un clic ou d'un dépôt. */
export function SlidePicture({ picture, onChange }: { picture: PictureDesign | undefined; onChange: (next: PictureDesign | undefined, field?: string) => void }) {
  const choice = usePictureChoice('Image de la diapositive', (id) => onChange({ id, alt: picture?.alt ?? '' }));
  return (
    <div className="template-slide-picture" inert={choice.busy} onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()} onDrop={(e) => {
      const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
      e.preventDefault();
      if (file) choice.take(file);
    }}>
      {choice.field}
      {picture ? <PictureShown picture={picture} /> : (
        <button type="button" className="template-slide-picture-empty" onClick={choice.pick} data-testid="slide-picture-choose">
          Choisir une image
          <span className="small">ou déposez-la ici (PNG ou JPEG)</span>
        </button>
      )}
      {choice.busy && <p className="small" role="status">Préparation de l’image…</p>}
      {choice.problem && <p className="banner banner-warning small" role="alert">{choice.problem}</p>}
      {picture && (
        <div className="template-slide-picture-tools">
          <FormField label="Description de l’image" htmlFor="slide-picture-alt">
            <input id="slide-picture-alt" data-no-insert value={picture.alt} maxLength={LIMITS.text} placeholder="Ce qu’elle montre, pour qui ne la voit pas" onChange={(e) => onChange({ ...picture, alt: e.target.value }, 'alt')} />
          </FormField>
          <Button size="sm" variant="ghost" onClick={choice.pick}>Changer l’image</Button>
          <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Retirer l’image</Button>
        </div>
      )}
    </div>
  );
}
