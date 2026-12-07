'use client';

import * as React from 'react';
import { Loader2, Trash2, Upload } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { notify } from '@/lib/notify';
import {
  computeTargetDimensions,
  extractStoragePath,
  translateUploadError,
  validateCompressedSize,
  validateImageFile,
} from '@/lib/utils/image-upload';
import { Button } from './button';

export interface ImageUploadProps {
  value: string | null;
  onChange: (url: string | null) => void;
  bucket: string;
  pathPrefix: string;
  maxSidePx: number;
  quality?: number;
  shape?: 'square' | 'wide';
  label?: string;
  disabled?: boolean;
}

/** Safely removes a previously uploaded Supabase storage object AFTER the parent form saves. */
export async function deleteStorageObjectByUrl(
  publicUrl: string | null | undefined,
  bucket: string
): Promise<void> {
  const path = extractStoragePath(publicUrl, bucket);
  if (!path) return;
  try {
    const supabase = createClient();
    await supabase.storage.from(bucket).remove([path]);
  } catch {
    // Best-effort cleanup; never block the saved form flow.
  }
}

async function compressImageInBrowser(
  file: File,
  maxSidePx: number,
  quality: number
): Promise<{ blob: Blob; ext: 'webp' | 'jpg'; mime: string }> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = computeTargetDimensions(bitmap.width, bitmap.height, maxSidePx);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string, q: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, q));

  const webp = await toBlob('image/webp', quality);
  if (webp && webp.type === 'image/webp') {
    return { blob: webp, ext: 'webp', mime: 'image/webp' };
  }
  const jpeg = await toBlob('image/jpeg', quality);
  if (!jpeg) throw new Error('Gagal mengompres gambar');
  return { blob: jpeg, ext: 'jpg', mime: 'image/jpeg' };
}

export function ImageUpload({
  value,
  onChange,
  bucket,
  pathPrefix,
  maxSidePx,
  quality = 0.85,
  shape = 'square',
  label,
  disabled = false,
}: ImageUploadProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [status, setStatus] = React.useState<'idle' | 'compressing' | 'uploading'>('idle');
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);

  const busy = status !== 'idle';
  const aspectClass = shape === 'wide' ? 'aspect-video max-w-xs' : 'size-28';

  const processFile = async (file: File) => {
    if (disabled || busy) return;
    setError(null);

    const typeCheck = validateImageFile(file);
    if (!typeCheck.valid) {
      setError(typeCheck.error ?? 'Format file salah.');
      return;
    }

    try {
      setStatus('compressing');
      const { blob, ext, mime } = await compressImageInBrowser(file, maxSidePx, quality);

      const sizeCheck = validateCompressedSize(blob.size);
      if (!sizeCheck.valid) {
        setError(sizeCheck.error ?? 'File terlalu besar.');
        return;
      }

      setStatus('uploading');
      const supabase = createClient();
      const objectPath = `${pathPrefix}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(objectPath, blob, { contentType: mime, upsert: false });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
      onChange(data.publicUrl);
      notify.success('Gambar berhasil diunggah.');
    } catch (err) {
      const msg = translateUploadError(err);
      setError(msg);
      notify.error(msg);
    } finally {
      setStatus('idle');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled || busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  return (
    <div className="space-y-1.5">
      {label && <p className="text-xs font-medium text-ink">{label}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled || busy}
        className="hidden"
      />

      {value ? (
        <div className="flex items-center gap-3">
          <div className={`overflow-hidden rounded-lg border border-line bg-subtle shrink-0 ${aspectClass}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label || 'Preview gambar'}
              width={shape === 'wide' ? 320 : 112}
              height={shape === 'wide' ? 180 : 112}
              loading="lazy"
              className="size-full object-cover"
            />
          </div>
          {!disabled && (
            <div className="flex flex-col gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
              >
                Ganti
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                icon={<Trash2 className="size-3.5" />}
                onClick={() => onChange(null)}
              >
                Hapus
              </Button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 text-center text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
            dragging ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-subtle text-ink-muted hover:text-ink'
          }`}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>{status === 'compressing' ? 'Mengompres...' : 'Mengunggah...'}</span>
            </>
          ) : (
            <>
              <Upload className="size-4" />
              <span>Pilih atau seret gambar (JPG, PNG, WebP)</span>
            </>
          )}
        </button>
      )}

      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
