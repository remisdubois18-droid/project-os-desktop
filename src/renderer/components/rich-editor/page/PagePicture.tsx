/** Images d'une page, en écriture comme en lecture (D-608) : leurs octets viennent du plus proche `PagePictures`. */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { NativeBlock, NativePictures } from '../../../../core/contracts/api/documents-native';
import { imageText } from '../../../../core/documents/native-spans';

const Pictures = createContext<NativePictures>({});

/** Ajoute des images à celles que l'écran connaît déjà (deux versions comparées ont chacune les leurs). */
export function PagePictures({ pictures, children }: { pictures: NativePictures | undefined; children: ReactNode }) {
  const known = useContext(Pictures);
  const all = useMemo(() => ({ ...known, ...pictures }), [known, pictures]);
  return <Pictures.Provider value={all}>{children}</Pictures.Provider>;
}

type ImageBlock = Extract<NativeBlock, { kind: 'image' }>;

export function PagePicture({ block: b }: { block: ImageBlock }) {
  const picture = useContext(Pictures)[b.picture];
  if (!picture) return <span className="muted">{imageText(b.alt)}</span>;
  return <img className="page-picture" src={`data:${picture.mime};base64,${picture.data}`} alt={b.alt} style={{ width: `${b.width}mm`, aspectRatio: `${b.width} / ${b.height}` }} />;
}
