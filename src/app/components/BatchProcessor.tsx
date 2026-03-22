import React, { useState, useRef } from 'react';
import { TextProcessor, ProcessingOptions } from './TextProcessor';
import { LibraryStore } from './LibraryStore';
import { ExportUtils } from './ExportUtils';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { Badge } from './ui/badge';
import { FolderOpen, CheckCircle2, XCircle, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';

interface BatchFile {
  name: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  wordCount?: number;
  error?: string;
}

interface Props {
  options: ProcessingOptions;
  defaultProject: string;
  onComplete: () => void;
}

export function BatchProcessor({ options, defaultProject, onComplete }: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const readFileAsText = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });

  const loadFiles = (fileList: FileList | File[]) => {
    const accepted = Array.from(fileList).filter(f =>
      /\.(txt|md|json)$/i.test(f.name)
    );
    if (accepted.length === 0) {
      toast.error('Only .txt, .md, and .json files are supported');
      return;
    }
    setFiles(accepted.map(f => ({ name: f.name, status: 'pending' })));
    setProgress(0);
    // Store raw File objects for processing
    (loadFiles as any)._raw = accepted;
  };
  (loadFiles as any)._raw = [] as File[];

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    loadFiles(e.dataTransfer.files);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) loadFiles(e.target.files);
  };

  const runBatch = async () => {
    const rawFiles: File[] = (loadFiles as any)._raw;
    if (!rawFiles.length) return;
    setRunning(true);

    const updated = [...files];
    for (let i = 0; i < rawFiles.length; i++) {
      const file = rawFiles[i];
      updated[i] = { ...updated[i], status: 'processing' };
      setFiles([...updated]);

      try {
        let text = await readFileAsText(file);
        if (file.name.endsWith('.md')) text = ExportUtils.parseMarkdownToPlain(text);

        const result = await TextProcessor.processTextDetailed(text, options);
        const title = file.name.replace(/\.[^/.]+$/, '');

        LibraryStore.save({
          title,
          project: defaultProject || 'Batch Import',
          tags: ['batch'],
          content: result.text,
          originalContent: text,
        });

        updated[i] = {
          ...updated[i],
          status: 'done',
          wordCount: result.text.trim().split(/\s+/).filter(Boolean).length,
        };
      } catch (err) {
        updated[i] = { ...updated[i], status: 'error', error: 'Processing failed' };
      }

      setFiles([...updated]);
      setProgress(Math.round(((i + 1) / rawFiles.length) * 100));
    }

    setRunning(false);
    const doneCount = updated.filter(f => f.status === 'done').length;
    toast.success(`Batch complete — ${doneCount} of ${rawFiles.length} files saved to Library`);
    onComplete();
  };

  const statusIcon = (status: BatchFile['status']) => {
    if (status === 'done') return <CheckCircle2 className="w-4 h-4 text-green-500" />;
    if (status === 'error') return <XCircle className="w-4 h-4 text-red-500" />;
    if (status === 'processing') return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
    return <div className="w-4 h-4 rounded-full border-2 border-slate-300" />;
  };

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-blue-400 bg-blue-50 dark:bg-blue-950'
            : 'border-slate-300 dark:border-slate-600 hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800'
        }`}
      >
        <FolderOpen className="w-10 h-10 mx-auto mb-3 text-slate-400" />
        <p className="font-medium text-slate-600 dark:text-slate-300">
          Drop files here or click to select
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Supports .txt, .md, .json — multiple files at once
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".txt,.md,.json"
          className="hidden"
          onChange={handleFileInput}
        />
      </div>

      {/* File list */}
      {files.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">{files.length} file{files.length !== 1 ? 's' : ''} queued</p>
            {!running && (
              <Button size="sm" onClick={runBatch} className="bg-blue-500 hover:bg-blue-600 text-white">
                <Upload className="w-3 h-3 mr-1" />
                Process All & Save to Library
              </Button>
            )}
          </div>

          {running && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Processing…</span>
                <span>{progress}%</span>
              </div>
              <Progress value={progress} />
            </div>
          )}

          <div className="space-y-1 max-h-64 overflow-y-auto">
            {files.map((f, i) => (
              <div key={i} className="flex items-center gap-2 py-1.5 px-2 rounded-md bg-slate-50 dark:bg-slate-800">
                {statusIcon(f.status)}
                <span className="text-sm flex-1 truncate text-slate-700 dark:text-slate-300">{f.name}</span>
                {f.wordCount !== undefined && (
                  <span className="text-xs text-slate-400">{f.wordCount.toLocaleString()} words</span>
                )}
                {f.error && <Badge variant="destructive" className="text-xs">{f.error}</Badge>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
