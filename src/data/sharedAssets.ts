export type UploadedImageCategory = 'reference' | 'part-photo' | 'texture' | 'backdrop';

export interface UploadedImageAsset {
  id: string;
  name: string;
  category: UploadedImageCategory;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  width?: number;
  height?: number;
  uploadedFrom: 'design-drawer' | 'render-portal' | 'bench';
  uploadedAt: string;
}

export type Uploaded3dFormat = 'stl' | 'obj' | 'gltf' | 'glb' | 'json' | 'sc';

export interface Uploaded3dFileAsset {
  id: string;
  name: string;
  format: Uploaded3dFormat;
  sizeBytes: number;
  dataUrlOrText: string; // text content for ascii formats/json/obj/gltf, object/data URL for binary stl/glb
  isBinary: boolean;
  uploadedFrom: 'render-portal' | 'modeler' | 'engine-loader';
  uploadedAt: string;
}

export function detect3dFileFormat(fileName: string): Uploaded3dFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.sc')) return 'sc';
  if (lower.endsWith('.json')) return 'json';
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

export function measureImageDimensions(dataUrl: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
