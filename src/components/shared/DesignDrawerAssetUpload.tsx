import { useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import {
  measureImageDimensions,
  readFileAsDataUrl,
  UploadedImageAsset,
  UploadedImageCategory,
} from '../../data/sharedAssets';

interface DesignDrawerAssetUploadProps {
  title?: string;
  uploadedImages: UploadedImageAsset[];
  activeImageId?: string | null;
  defaultCategory?: UploadedImageCategory;
  uploadedFrom: UploadedImageAsset['uploadedFrom'];
  onUploadImage: (asset: UploadedImageAsset) => void;
  onSelectImage?: (id: string | null) => void;
  onRemoveImage?: (id: string) => void;
  compact?: boolean;
}

const CATEGORY_LABELS: Record<UploadedImageCategory, string> = {
  reference: 'Reference Photo',
  'part-photo': 'Part Photo',
  texture: '3D Texture Map',
  backdrop: 'Render Backdrop',
};

export function DesignDrawerAssetUpload({
  title = 'DESIGN DRAWER — IMAGE & TEXTURE UPLOADS',
  uploadedImages,
  activeImageId,
  defaultCategory = 'reference',
  uploadedFrom,
  onUploadImage,
  onSelectImage,
  onRemoveImage,
  compact = false,
}: DesignDrawerAssetUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<UploadedImageCategory>(defaultCategory);
  const [statusMsg, setStatusMsg] = useState('');

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let added = 0;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const dims = await measureImageDimensions(dataUrl);
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const asset: UploadedImageAsset = {
          id,
          name: file.name,
          category,
          mimeType: file.type || 'image/png',
          sizeBytes: file.size,
          dataUrl,
          width: dims?.width,
          height: dims?.height,
          uploadedFrom,
          uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        onUploadImage(asset);
        onSelectImage?.(id);
        added += 1;
      } catch {
        setStatusMsg(`Failed to load ${file.name}`);
      }
    }
    if (added > 0) {
      setStatusMsg(`Added ${added} image${added > 1 ? 's' : ''} (${CATEGORY_LABELS[category]}) — available across app.`);
    }
  };

  return (
    <div
      data-testid={`design-drawer-upload-${uploadedFrom}`}
      className="border border-[#243244] bg-[#0b1017] rounded-sm p-2.5 space-y-2 font-mono text-[10px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
          <ImageIcon className="w-3.5 h-3.5" />
          <span>{title}</span>
          <span className="text-slate-400 font-normal">({uploadedImages.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Upload image category"
            value={category}
            onChange={(e) => setCategory(e.target.value as UploadedImageCategory)}
            className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-200 rounded-sm text-[10px]"
          >
            {(['reference', 'part-photo', 'texture', 'backdrop'] as UploadedImageCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            data-testid={`design-drawer-file-input-${uploadedFrom}`}
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            data-testid={`design-drawer-upload-btn-${uploadedFrom}`}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-sm cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            Upload Image
          </button>
        </div>
      </div>

      {statusMsg && <div className="text-emerald-300 text-[10px]">{statusMsg}</div>}

      {uploadedImages.length === 0 ? (
        <div className="text-slate-400 text-[10px] py-1">
          Upload reference photos, part photos, or 3D surface textures here — synced automatically to Bench Photo Ref, Calibrate, Sketch, Drawing Room, and 3D Render Portal.
        </div>
      ) : (
        <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {uploadedImages.map((img) => {
            const isSelected = activeImageId === img.id;
            return (
              <div
                key={img.id}
                className={`border rounded-sm p-1 bg-[#080c12] flex flex-col gap-1 ${
                  isSelected ? 'border-sky-400' : 'border-[#1d2a3b]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectImage?.(isSelected ? null : img.id)}
                  className="text-left cursor-pointer space-y-1"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-full h-14 object-cover rounded-xs border border-[#1d2a3b]"
                  />
                  <div className="truncate text-slate-200 font-semibold">{img.name}</div>
                </button>
                <div className="flex items-center justify-between text-[9px] text-slate-400">
                  <span className="truncate text-amber-300">{CATEGORY_LABELS[img.category]}</span>
                  {onRemoveImage && (
                    <button
                      type="button"
                      aria-label={`Remove ${img.name}`}
                      onClick={() => onRemoveImage(img.id)}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
