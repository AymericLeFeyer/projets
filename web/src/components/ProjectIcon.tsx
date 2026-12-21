// L'icône d'un projet : l'image glissée dessus, sinon celle de son appli (son /icon.svg), sinon une icône neutre à sa couleur.
// On y glisse une image (PNG, JPG ou SVG, 1 Mo au plus, recadrée en carré) pour remplacer l'icône.
import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { FolderKanban } from 'lucide-react';
import { toast } from 'sonner';
import { cx } from 'vibe-design';
import { ICON_MAX_BYTES, ICON_TYPES, type Project } from '@shared/types';
import { useProjectActions } from '@/lib/queries';

type IconProject = Pick<Project, 'id' | 'name' | 'color' | 'url' | 'iconAt'>;

/** L'adresse de l'icône, qui change quand l'image ou le site change (le navigateur ne garde pas l'ancienne). */
const iconSrc = (p: IconProject) => (p.iconAt || p.url) ? `/api/projects/${encodeURIComponent(p.id)}/icon?v=${encodeURIComponent(p.iconAt ?? `svg:${p.url}`)}` : null;

export function ProjectIcon({ project, size = 28, className }: { project: IconProject; size?: number; className?: string }) {
  const src = iconSrc(project);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => setFailed(null), [src]);
  const showImage = src && failed !== src;
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-panel-2', className)}
      style={{ width: size, height: size }} aria-hidden="true">
      {showImage
        ? <img src={src} alt="" width={size} height={size} className="size-full object-cover" onError={() => setFailed(src)} draggable={false} />
        : <FolderKanban size={Math.round(size * 0.55)} style={{ color: project.color }} />}
    </span>
  );
}

/** Lit l'image choisie, la vérifie et la recadre en carré (PNG 256 px) ; un SVG reste tel quel. */
export async function prepareIcon(file: File): Promise<string> {
  if (!(ICON_TYPES as readonly string[]).includes(file.type)) throw new Error('Image attendue en PNG, JPG ou SVG');
  if (file.size > ICON_MAX_BYTES) throw new Error('Image trop lourde : 1 Mo au plus');
  if (file.type === 'image/svg+xml') return readAsDataUrl(file);
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height), out = Math.min(side, 256);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  return canvas.toDataURL('image/png');
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Image illisible'));
    r.readAsDataURL(file);
  });
}

const hasFile = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

/** Rend une zone sensible au glisser-déposer d'une image : elle devient l'icône du projet. */
export function useIconDrop(projectId: string) {
  const { setIcon } = useProjectActions();
  const [over, setOver] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    try { setIcon.mutate({ id: projectId, image: await prepareIcon(file) }, { onSuccess: () => toast.success('Nouvelle icône pour le projet') }); }
    catch (e) { toast.error((e as Error).message); }
  };
  const handlers = {
    onDragOver: (e: DragEvent) => { if (!hasFile(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent) => { if (!hasFile(e)) return; e.preventDefault(); e.stopPropagation(); setOver(false); void upload(e.dataTransfer.files[0]); },
  };
  return { over, handlers, upload, pending: setIcon.isPending };
}

/** Le liseré qui montre qu'on peut lâcher l'image ici. */
export function DropHint({ over, children }: { over: boolean; children?: ReactNode }) {
  if (!over) return null;
  return (
    <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-hud bg-hud/10 text-xs font-medium text-hud">
      {children ?? 'Lâche l’image : elle devient l’icône'}
    </span>
  );
}
