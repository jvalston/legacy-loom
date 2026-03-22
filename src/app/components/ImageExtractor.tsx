import React, { useState, useCallback } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { Badge } from './ui/badge';
import { toast } from 'sonner';
import {
  ImageIcon,
  Download,
  ExternalLink,
  Search,
  Package,
  CheckCircle2,
  XCircle,
  Loader2,
  FolderOpen,
} from 'lucide-react';

// ── URL extraction ────────────────────────────────────────────────────────────

function extractImageUrls(text: string): string[] {
  const found = new Set<string>();

  // 1. Base64 data URLs (always extractable)
  const base64Re = /data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]{100,}/g;
  (text.match(base64Re) ?? []).forEach(u => found.add(u));

  // 2. OpenAI CDN image URLs
  const oaiRe = /https:\/\/(?:files\.oaiusercontent\.com|oaiusercontent\.com|cdn\.oaistatics\.com|oaistatics\.com)\/[^\s"'<>)\\]+/g;
  (text.match(oaiRe) ?? []).forEach(u => found.add(u.replace(/[,)>"'\\]+$/, '')));

  // 3. Any URL ending in a known image extension
  const extRe = /https?:\/\/[^\s"'<>)\\]+\.(?:png|jpg|jpeg|webp|gif)(?:[?#][^\s"'<>)\\]*)?/gi;
  (text.match(extRe) ?? []).forEach(u => found.add(u.replace(/[,)>"'\\]+$/, '')));

  return [...found];
}

function guessExtension(url: string, contentType?: string): string {
  if (contentType) {
    if (contentType.includes('png')) return 'png';
    if (contentType.includes('jpeg') || contentType.includes('jpg')) return 'jpg';
    if (contentType.includes('webp')) return 'webp';
    if (contentType.includes('gif')) return 'gif';
  }
  const m = url.match(/\.(png|jpg|jpeg|webp|gif)/i);
  if (m) return m[1].toLowerCase();
  if (url.startsWith('data:image/png')) return 'png';
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) return 'jpg';
  if (url.startsWith('data:image/webp')) return 'webp';
  return 'png';
}

// ── Types ─────────────────────────────────────────────────────────────────────

type ImgStatus = 'idle' | 'checking' | 'valid' | 'expired' | 'cors';

interface FoundImage {
  id: string;
  url: string;
  isBase64: boolean;
  status: ImgStatus;
  blob?: Blob;
  ext: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  inputText: string;
}

export function ImageExtractor({ inputText }: Props) {
  const [images, setImages] = useState<FoundImage[]>([]);
  const [scanning, setScanning] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [hasScanned, setHasScanned] = useState(false);

  const updateImg = (id: string, patch: Partial<FoundImage>) =>
    setImages(prev => prev.map(img => (img.id === id ? { ...img, ...patch } : img)));

  const scan = useCallback(async () => {
    if (!inputText.trim()) {
      toast.error('Paste your ChatGPT JSON export into the Input Text tab first, then come back here.');
      return;
    }
    setScanning(true);
    setHasScanned(false);

    const urls = extractImageUrls(inputText);
    if (urls.length === 0) {
      toast.info('No image URLs found in the current input.');
      setImages([]);
      setScanning(false);
      setHasScanned(true);
      return;
    }

    const initial: FoundImage[] = urls.map((url, i) => ({
      id: `img-${i}`,
      url,
      isBase64: url.startsWith('data:'),
      status: 'checking',
      ext: guessExtension(url),
    }));
    setImages(initial);
    setScanning(false);
    setHasScanned(true);

    // Check each URL
    for (const img of initial) {
      if (img.isBase64) {
        // Base64 is always valid — convert immediately
        try {
          const [header, data] = img.url.split(',');
          const mime = header.split(':')[1].split(';')[0];
          const bytes = atob(data);
          const arr = new Uint8Array(bytes.length);
          for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
          const blob = new Blob([arr], { type: mime });
          updateImg(img.id, { status: 'valid', blob, ext: guessExtension('', mime) });
        } catch {
          updateImg(img.id, { status: 'expired' });
        }
        continue;
      }

      try {
        const res = await fetch(img.url, { method: 'GET', mode: 'cors' });
        if (res.ok) {
          const contentType = res.headers.get('content-type') ?? undefined;
          const blob = await res.blob();
          updateImg(img.id, {
            status: 'valid',
            blob,
            ext: guessExtension(img.url, contentType),
          });
        } else {
          updateImg(img.id, { status: 'expired' });
        }
      } catch {
        // CORS block or network error — image may still be viewable as <img>
        updateImg(img.id, { status: 'cors' });
      }
    }
  }, [inputText]);

  const downloadOne = (img: FoundImage, index: number) => {
    if (img.blob) {
      saveAs(img.blob, `legacy-loom-image-${index + 1}.${img.ext}`);
    } else {
      // Fallback: open in system browser
      window.open(img.url, '_blank');
    }
  };

  const downloadAll = async () => {
    const downloadable = images.filter(img => img.blob);
    if (downloadable.length === 0) {
      toast.error('No downloadable images found. Try opening them in browser individually.');
      return;
    }

    setZipping(true);
    setZipProgress(0);

    const zip = new JSZip();
    const folder = zip.folder('legacy-loom-images')!;

    for (let i = 0; i < downloadable.length; i++) {
      const img = downloadable[i];
      folder.file(`image-${i + 1}.${img.ext}`, img.blob!);
      setZipProgress(Math.round(((i + 1) / downloadable.length) * 80));
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' }, meta => {
      setZipProgress(80 + Math.round(meta.percent * 0.2));
    });

    saveAs(zipBlob, 'legacy-loom-images.zip');
    setZipping(false);
    toast.success(`Downloaded ${downloadable.length} image${downloadable.length !== 1 ? 's' : ''} as ZIP`);
  };

  const validCount = images.filter(i => i.status === 'valid').length;
  const expiredCount = images.filter(i => i.status === 'expired').length;
  const corsCount = images.filter(i => i.status === 'cors').length;
  const checkingCount = images.filter(i => i.status === 'checking').length;

  return (
    <div className="space-y-5">
      {/* Explainer */}
      <div className="bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg p-4 text-sm text-blue-800 dark:text-blue-200 space-y-1">
        <p className="font-semibold">How this works</p>
        <p>
          Paste your ChatGPT <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">conversations.json</code> export
          into the <strong>Input Text</strong> tab, then click <strong>Scan for Images</strong> below.
          Legacy Loom will find all image URLs, test whether they're still live, and let you download
          them individually or as a single ZIP.
        </p>
        <p className="text-xs text-blue-600 dark:text-blue-400">
          ⚠️ ChatGPT image URLs expire within hours to days of export. Run this immediately after exporting for best results.
        </p>
      </div>

      {/* Scan button */}
      <div className="flex items-center gap-3">
        <Button
          onClick={scan}
          disabled={scanning || zipping}
          className="bg-blue-500 hover:bg-blue-600 text-white"
        >
          {scanning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Search className="w-4 h-4 mr-2" />}
          {scanning ? 'Scanning…' : 'Scan for Images'}
        </Button>

        {validCount > 0 && (
          <Button
            onClick={downloadAll}
            disabled={zipping}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {zipping ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Package className="w-4 h-4 mr-2" />}
            {zipping ? `Zipping… ${zipProgress}%` : `Download All as ZIP (${validCount})`}
          </Button>
        )}
      </div>

      {zipping && <Progress value={zipProgress} />}

      {/* Summary badges */}
      {hasScanned && images.length > 0 && (
        <div className="flex gap-2 flex-wrap text-xs">
          <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
            <CheckCircle2 className="w-3 h-3 mr-1" /> {validCount} ready to download
          </Badge>
          {corsCount > 0 && (
            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
              <ExternalLink className="w-3 h-3 mr-1" /> {corsCount} open in browser only
            </Badge>
          )}
          {expiredCount > 0 && (
            <Badge className="bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
              <XCircle className="w-3 h-3 mr-1" /> {expiredCount} expired
            </Badge>
          )}
          {checkingCount > 0 && (
            <Badge variant="outline">
              <Loader2 className="w-3 h-3 mr-1 animate-spin" /> {checkingCount} checking…
            </Badge>
          )}
        </div>
      )}

      {hasScanned && images.length === 0 && (
        <div className="text-center py-12 text-slate-400 space-y-2">
          <ImageIcon className="w-10 h-10 mx-auto" />
          <p className="font-medium">No images found</p>
          <p className="text-xs max-w-sm mx-auto">
            Make sure you've pasted a ChatGPT <code>conversations.json</code> export in the Input Text tab.
            Plain text conversations won't contain image data.
          </p>
        </div>
      )}

      {/* Image grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {images.map((img, i) => (
            <div
              key={img.id}
              className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800"
            >
              {/* Preview */}
              <div className="aspect-square bg-slate-100 dark:bg-slate-900 flex items-center justify-center relative">
                {img.status === 'checking' ? (
                  <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
                ) : img.status === 'expired' ? (
                  <div className="text-center space-y-1 p-4">
                    <XCircle className="w-8 h-8 text-red-400 mx-auto" />
                    <p className="text-xs text-red-400">Expired</p>
                  </div>
                ) : (
                  <img
                    src={img.url}
                    alt={`Image ${i + 1}`}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                )}
              </div>

              {/* Footer */}
              <div className="p-2 space-y-1">
                <p className="text-xs text-slate-500 truncate">
                  Image {i + 1} — {img.ext.toUpperCase()}
                </p>
                <div className="flex gap-1">
                  {img.status === 'valid' && (
                    <Button
                      size="sm"
                      className="h-6 text-xs px-2 flex-1 bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => downloadOne(img, i)}
                    >
                      <Download className="w-3 h-3 mr-1" /> Save
                    </Button>
                  )}
                  {(img.status === 'cors' || img.status === 'valid') && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-xs px-2 flex-1"
                      onClick={() => window.open(img.url, '_blank')}
                    >
                      <ExternalLink className="w-3 h-3 mr-1" /> Open
                    </Button>
                  )}
                  {img.status === 'expired' && (
                    <p className="text-xs text-red-400 text-center w-full py-0.5">Link expired</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
