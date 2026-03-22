import React, { useState, useCallback, useRef } from 'react';
import { Textarea } from './components/ui/textarea';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Label } from './components/ui/label';
import { Switch } from './components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Separator } from './components/ui/separator';
import { Download, FileText, Sparkles, Trash2, Copy, Check, Upload, AlertTriangle, BookOpen, CheckCircle2, XCircle, AlertCircle, Eye, EyeOff, FolderOpen, ImageIcon } from 'lucide-react';
import { TextProcessor, ProcessingOptions, ManuscriptMetadata, ReadinessReport, ProcessingResult, ChunkReport } from './components/TextProcessor';
import { ExportUtils } from './components/ExportUtils';
import { ChunkHealthTable } from './components/ChunkHealthTable';
import { toast } from 'sonner';
import { ThemeProvider } from './components/theme-provider';
import { ThemeToggle } from './components/theme-toggle';
import { Progress } from './components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Input } from './components/ui/input';
import { LibraryStore, SUGGESTED_PROJECTS } from './components/LibraryStore';
import { LibraryPanel } from './components/LibraryPanel';
import { ReadingView } from './components/ReadingView';
import { BatchProcessor } from './components/BatchProcessor';
import { HelpGuide } from './components/HelpGuide';
import { ImageExtractor } from './components/ImageExtractor';

export default function App() {
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [copied, setCopied] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [activeTab, setActiveTab] = useState('input');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [saveProject, setSaveProject] = useState('');
  const [saveTags, setSaveTags] = useState('');
  const [exportFormat, setExportFormat] = useState<'txt' | 'docx' | 'md' | 'pdf' | 'html'>('txt');
  const [inputStats, setInputStats] = useState<{ words: number; chars: number } | null>(null);
  const [readingMode, setReadingMode] = useState(false);
  
  const [options, setOptions] = useState<ProcessingOptions>({
    removeTimestamps: true,
    removeLabels: true,
    removeMetadata: true,
    cleanFormatting: true,
    outputStyle: 'continuous',
    chunkOutput: false,
    chunkSize: 8000,
    lettersOnly: false,
    addSpeakerLabels: false,
    speakerNames: {
      user: 'Nana',
      assistant: 'Assistant',
    },
    softBreaks: false,
    sectionBreaks: false,
    dedupeWithinChunk: true, // Default true for huge exports
    computeReadiness: true, // Default true
  });

  const [readinessReport, setReadinessReport] = useState<ReadinessReport | null>(null);

  const [reports, setReports] = useState<ChunkReport[]>([]);

  const [manuscriptMetadata, setManuscriptMetadata] = useState<ManuscriptMetadata>({
    title: '',
    author: '',
    copyrightYear: new Date().getFullYear().toString(),
    dedication: '',
    preface: '',
    acknowledgments: '',
    aboutAuthor: '',
  });

  const isLargeFile = inputText.length > 1000000; // > 1MB
  const isVeryLargeFile = inputText.length > 10000000; // > 10MB

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Check file size (limit to 50MB for safety)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      toast.error('File too large! Maximum size is 50MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      let text = e.target?.result as string;
      if (file.name.endsWith('.md')) {
        text = ExportUtils.parseMarkdownToPlain(text);
      }
      setInputText(text);
      toast.success(`Loaded ${(file.size / 1024 / 1024).toFixed(2)}MB file`);
    };
    reader.onerror = () => {
      toast.error('Error reading file');
    };
    reader.readAsText(file);
  }, []);

  const handleProcess = useCallback(async () => {
    if (!inputText.trim()) {
      toast.error('Please enter some text to process');
      return;
    }

    setIsProcessing(true);
    setProcessingProgress(0);
    setInputStats({
      words: inputText.trim().split(/\s+/).filter(Boolean).length,
      chars: inputText.length,
    });

    try {
      // Use setTimeout to allow UI to update
      await new Promise(resolve => setTimeout(resolve, 100));

      const result = await TextProcessor.processTextDetailed(
        inputText,
        options,
        (progress) => setProcessingProgress(progress),
        options.outputStyle === 'manuscript' ? manuscriptMetadata : undefined
      );
      
      setOutputText(result.text);
      setReports(result.reports ?? []);
      
      // Automatically switch to output tab
      setActiveTab('output');
      
      toast.success('Text processed successfully! Click "Output Preview" to view.');
    } catch (error) {
      toast.error('Error processing text. Please check your input.');
      console.error(error);
    } finally {
      setIsProcessing(false);
      setProcessingProgress(0);
    }
  }, [inputText, options, manuscriptMetadata]);

  const handleClear = () => {
    setInputText('');
    setOutputText('');
    toast.info('Cleared all text');
  };

  const handleCopy = async () => {
    if (!outputText) {
      toast.error('No text to copy');
      return;
    }

    try {
      await navigator.clipboard.writeText(outputText);
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleDownloadText = async () => {
    if (!outputText) { toast.error('No text to download'); return; }
    await ExportUtils.downloadAsText(outputText);
  };

  const handleDownloadHtml = async () => {
    if (!outputText) { toast.error('No text to download'); return; }
    await ExportUtils.downloadAsHtml(outputText, 'Manuscript');
  };

  const handleDownloadMarkdown = async () => {
    if (!outputText) { toast.error('No text to download'); return; }
    await ExportUtils.downloadAsMarkdown(outputText);
  };

  const handleDownloadPdf = async () => {
    if (!outputText) { toast.error('No text to download'); return; }
    await ExportUtils.downloadAsPdf(outputText);
  };

  const handleQuickDownload = async () => {
    if (!outputText) { toast.error('No text to download'); return; }
    if (exportFormat === 'txt') await ExportUtils.downloadAsText(outputText);
    else if (exportFormat === 'md') await ExportUtils.downloadAsMarkdown(outputText);
    else if (exportFormat === 'pdf') await ExportUtils.downloadAsPdf(outputText);
    else if (exportFormat === 'html') await ExportUtils.downloadAsHtml(outputText, 'Manuscript');
    else await ExportUtils.downloadAsDocx(outputText);
  };

  const handleSaveToLibrary = () => {
    if (!outputText) {
      toast.error('No text to save');
      return;
    }
    const title = saveTitle.trim() || outputText.trim().split(/\s+/).slice(0, 6).join(' ') + '…';
    const tags = saveTags.split(',').map(t => t.trim()).filter(Boolean);
    LibraryStore.save({ title, project: saveProject || 'Uncategorized', tags, content: outputText, originalContent: inputText || undefined });
    toast.success(`Saved "${title}" to library`);
    setShowSaveForm(false);
    setSaveTitle('');
    setSaveProject('');
    setSaveTags('');
  };

  const handleDownloadDocx = async () => {
    if (!outputText) {
      toast.error('No text to download');
      return;
    }

    try {
      await ExportUtils.downloadAsDocx(outputText);
      toast.success('Downloaded as DOCX file');
    } catch (error) {
      toast.error('Error creating DOCX file');
      console.error(error);
    }
  };

  const handleAnalyzeReadiness = useCallback(() => {
    if (!inputText.trim()) {
      toast.error('Please enter some text to analyze');
      return;
    }

    const report = TextProcessor.analyzeReadiness(inputText, options.speakerNames);
    setReadinessReport(report);
    
    if (report.status === 'ready') {
      toast.success(report.statusLabel);
    } else if (report.status === 'warning') {
      toast.info(report.statusLabel);
    } else {
      toast.error(report.statusLabel);
    }
  }, [inputText, options.speakerNames]);

  const wordCount = outputText.split(/\s+/).filter(w => w.length > 0).length;
  const charCount = outputText.length;

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4 md:p-8">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="text-center space-y-2 relative">
            {/* Theme Toggle - positioned absolutely in top right */}
            <div className="absolute right-0 top-0">
              <ThemeToggle />
            </div>
            
            <div className="flex items-center justify-center gap-2">
              <Sparkles className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-400 dark:to-purple-400 bg-clip-text text-transparent">
                Legacy Loom
              </h1>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              A local-first archival tool for weaving raw text into readable records
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Panel - Settings */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle>Processing Options</CardTitle>
                <CardDescription>Configure how to clean your text</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Processing Mode Selection */}
                <div className="space-y-3">
                  <Label className="text-sm font-semibold">Processing Mode</Label>
                  <div className="space-y-3 pl-2 border-l-2 border-purple-500">
                    <div className="flex items-center space-x-2">
                      <input
                        type="radio"
                        id="mode-transcript"
                        name="processing-mode"
                        checked={!options.removeLabels}
                        onChange={() => setOptions({ ...options, removeLabels: false, chunkOutput: false })}
                        className="w-4 h-4 text-purple-600"
                      />
                      <div className="flex-1">
                        <Label htmlFor="mode-transcript" className="text-sm font-medium cursor-pointer">
                          Transcript Mode
                        </Label>
                        <p className="text-xs text-slate-500">
                          Keep "User:" / "Assistant:" labels - just clean timestamps/metadata
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <input
                        type="radio"
                        id="mode-ghostwriter"
                        name="processing-mode"
                        checked={options.removeLabels}
                        onChange={() => setOptions({ ...options, removeLabels: true })}
                        className="w-4 h-4 text-purple-600"
                      />
                      <div className="flex-1">
                        <Label htmlFor="mode-ghostwriter" className="text-sm font-medium cursor-pointer">
                          Ghostwriter Feed Mode
                        </Label>
                        <p className="text-xs text-slate-500">
                          Remove labels, ready for chunking - no content rewriting
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Cleaning Options */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="timestamps" className="text-sm">Remove Timestamps</Label>
                    <Switch
                      id="timestamps"
                      checked={options.removeTimestamps}
                      onCheckedChange={(checked) => setOptions({ ...options, removeTimestamps: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label htmlFor="metadata" className="text-sm">Remove Metadata</Label>
                    <Switch
                      id="metadata"
                      checked={options.removeMetadata}
                      onCheckedChange={(checked) => setOptions({ ...options, removeMetadata: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label htmlFor="formatting" className="text-sm">Clean Formatting</Label>
                    <Switch
                      id="formatting"
                      checked={options.cleanFormatting}
                      onCheckedChange={(checked) => setOptions({ ...options, cleanFormatting: checked })}
                    />
                  </div>
                </div>

                <Separator />

                {/* Output Style */}
                <div className="space-y-2">
                  <Label htmlFor="output-style">Output Style</Label>
                  <Select
                    value={options.outputStyle}
                    onValueChange={(value: any) => {
                      // Auto-set toggles for transcript and ghostwriterFeed modes
                      if (value === 'transcript') {
                        setOptions({
                          ...options,
                          outputStyle: value,
                          addSpeakerLabels: true,
                          softBreaks: true,
                          sectionBreaks: false,
                          removeLabels: false,
                        });
                      } else if (value === 'ghostwriterFeed') {
                        setOptions({
                          ...options,
                          outputStyle: value,
                          addSpeakerLabels: true,
                          softBreaks: true,
                          sectionBreaks: true,
                          removeLabels: false,
                          chunkOutput: true, // Auto-enable chunking for ghostwriter feed
                        });
                      } else {
                        setOptions({ ...options, outputStyle: value });
                      }
                    }}
                  >
                    <SelectTrigger id="output-style">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="continuous">Continuous Prose</SelectItem>
                      <SelectItem value="dialogue">Dialogue Format</SelectItem>
                      <SelectItem value="sections">Sectioned</SelectItem>
                      <SelectItem value="manuscript">Manuscript Format</SelectItem>
                      <SelectItem value="transcript">Transcript Mode (Step 2)</SelectItem>
                      <SelectItem value="ghostwriterFeed">Ghostwriter Feed (Step 3 input)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500">
                    {options.outputStyle === 'continuous' && 'Merge into flowing paragraphs'}
                    {options.outputStyle === 'dialogue' && 'Format as speaker dialogue'}
                    {options.outputStyle === 'sections' && 'Organize into sections'}
                    {options.outputStyle === 'manuscript' && 'Professional manuscript formatting with chapters and indentation'}
                    {options.outputStyle === 'transcript' && '📝 Clean transcript with speaker labels - removes timestamps/metadata only'}
                    {options.outputStyle === 'ghostwriterFeed' && '🤖 Ready for AI processing - with chunk separators and section breaks'}
                  </p>
                </div>

                <Separator />

                {/* Chunk Output Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="chunk-output" className="text-sm">Split into Chunks</Label>
                    <Switch
                      id="chunk-output"
                      checked={options.chunkOutput}
                      onCheckedChange={(checked) => setOptions({ ...options, chunkOutput: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Separate output into {options.chunkSize?.toLocaleString()} character segments with clear dividers
                  </p>
                  
                  {options.chunkOutput && (
                    <div className="space-y-2 pl-2 border-l-2 border-blue-500">
                      <Label htmlFor="chunk-size" className="text-sm">Chunk Size (characters)</Label>
                      <Input
                        id="chunk-size"
                        type="number"
                        min="1000"
                        max="50000"
                        step="1000"
                        value={options.chunkSize}
                        onChange={(e) => setOptions({ ...options, chunkSize: parseInt(e.target.value) || 8000 })}
                        className="text-sm"
                      />
                      <p className="text-xs text-slate-500">
                        Recommended: 8000 for most use cases
                      </p>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Letters Only Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="letters-only" className="text-sm">Letters Only</Label>
                    <Switch
                      id="letters-only"
                      checked={options.lettersOnly}
                      onCheckedChange={(checked) => setOptions({ ...options, lettersOnly: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Remove all punctuation, numbers, and special characters - keep only letters and spaces
                  </p>
                  {options.lettersOnly && (
                    <div className="p-2 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded text-xs text-amber-800 dark:text-amber-200">
                      <strong>Note:</strong> This removes ALL non-letter characters including: * ( ) [ ] { } ! ? . , ; : - \" ' # @ $ % & numbers, etc.
                    </div>
                  )}
                </div>

                {/* Add Speaker Labels Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="add-speaker-labels" className="text-sm">Add Speaker Labels</Label>
                    <Switch
                      id="add-speaker-labels"
                      checked={options.addSpeakerLabels}
                      onCheckedChange={(checked) => setOptions({ ...options, addSpeakerLabels: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Add custom speaker labels to the dialogue format
                  </p>
                  {options.addSpeakerLabels && (
                    <div className="space-y-2 pl-2 border-l-2 border-blue-500">
                      <Label htmlFor="user-name" className="text-sm">User Name</Label>
                      <Input
                        id="user-name"
                        type="text"
                        value={options.speakerNames.user}
                        onChange={(e) => setOptions({ ...options, speakerNames: { ...options.speakerNames, user: e.target.value } })}
                        className="text-sm"
                      />
                      <Label htmlFor="assistant-name" className="text-sm">Assistant Name</Label>
                      <Input
                        id="assistant-name"
                        type="text"
                        value={options.speakerNames.assistant}
                        onChange={(e) => setOptions({ ...options, speakerNames: { ...options.speakerNames, assistant: e.target.value } })}
                        className="text-sm"
                      />
                    </div>
                  )}
                </div>

                {/* Soft Breaks Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="soft-breaks" className="text-sm">Soft Breaks</Label>
                    <Switch
                      id="soft-breaks"
                      checked={options.softBreaks}
                      onCheckedChange={(checked) => setOptions({ ...options, softBreaks: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Add soft breaks (line breaks) between paragraphs
                  </p>
                </div>

                {/* Section Breaks Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="section-breaks" className="text-sm">Section Breaks</Label>
                    <Switch
                      id="section-breaks"
                      checked={options.sectionBreaks}
                      onCheckedChange={(checked) => setOptions({ ...options, sectionBreaks: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Add section breaks (double line breaks) between sections
                  </p>
                </div>

                {/* Deduplicate Option */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="deduplicate" className="text-sm">Deduplicate</Label>
                    <Switch
                      id="deduplicate"
                      checked={options.dedupeWithinChunk}
                      onCheckedChange={(checked) => setOptions({ ...options, dedupeWithinChunk: checked })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Remove duplicate paragraphs (recommended for huge exports)
                  </p>
                </div>

                {/* Manuscript Metadata - Only show when manuscript format is selected */}
                {options.outputStyle === 'manuscript' && (
                  <>
                    <Separator />
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <Label className="font-semibold">Book Details</Label>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="title" className="text-sm">Title</Label>
                        <Input
                          id="title"
                          placeholder="My Awesome Book"
                          value={manuscriptMetadata.title}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, title: e.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="author" className="text-sm">Author</Label>
                        <Input
                          id="author"
                          placeholder="John Doe"
                          value={manuscriptMetadata.author}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, author: e.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="copyright-year" className="text-sm">Copyright Year</Label>
                        <Input
                          id="copyright-year"
                          placeholder="2025"
                          value={manuscriptMetadata.copyrightYear}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, copyrightYear: e.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="dedication" className="text-sm">Dedication (Optional)</Label>
                        <Textarea
                          id="dedication"
                          placeholder="To my family and friends..."
                          value={manuscriptMetadata.dedication}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, dedication: e.target.value })}
                          className="min-h-[60px] text-sm"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="preface" className="text-sm">Preface (Optional)</Label>
                        <Textarea
                          id="preface"
                          placeholder="Introduction or foreword..."
                          value={manuscriptMetadata.preface}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, preface: e.target.value })}
                          className="min-h-[80px] text-sm"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="acknowledgments" className="text-sm">Acknowledgments (Optional)</Label>
                        <Textarea
                          id="acknowledgments"
                          placeholder="Thank you to everyone who helped..."
                          value={manuscriptMetadata.acknowledgments}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, acknowledgments: e.target.value })}
                          className="min-h-[60px] text-sm"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="about-author" className="text-sm">About the Author (Optional)</Label>
                        <Textarea
                          id="about-author"
                          placeholder="Author bio..."
                          value={manuscriptMetadata.aboutAuthor}
                          onChange={(e) => setManuscriptMetadata({ ...manuscriptMetadata, aboutAuthor: e.target.value })}
                          className="min-h-[60px] text-sm"
                        />
                      </div>
                    </div>
                  </>
                )}

                <Separator />

                {/* Action Buttons */}
                <div className="space-y-2">
                  <Button
                    onClick={handleProcess}
                    className="w-full"
                    size="lg"
                    disabled={isProcessing || !inputText.trim()}
                  >
                    <Sparkles className="w-4 h-4 mr-2" />
                    {isProcessing ? 'Processing...' : 'Process Text'}
                  </Button>
                  {outputText && (
                    <Button
                      onClick={handleQuickDownload}
                      className="w-full bg-green-600 hover:bg-green-700 text-white"
                      size="lg"
                      disabled={isProcessing}
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Download as {exportFormat.toUpperCase()}
                    </Button>
                  )}
                  <Button
                    onClick={handleClear}
                    variant="outline"
                    className="w-full"
                    disabled={isProcessing}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Clear All
                  </Button>
                </div>

                {/* Export Format Selector */}
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Export Format</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['txt', 'docx', 'md', 'pdf', 'html'] as const).map(fmt => (
                      <button
                        key={fmt}
                        onClick={() => setExportFormat(fmt)}
                        className={`rounded-md border py-2 text-sm font-medium transition-colors ${
                          exportFormat === fmt
                            ? 'bg-blue-500 text-white border-blue-500'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">
                    {exportFormat === 'txt' && 'Plain text file'}
                    {exportFormat === 'docx' && 'Microsoft Word document'}
                    {exportFormat === 'md' && 'Markdown file'}
                    {exportFormat === 'pdf' && 'PDF document'}
                    {exportFormat === 'html' && 'Styled HTML page'}
                  </p>
                </div>

                <Separator />

                {/* Before/After Stats */}
                {outputText && inputStats && (
                  <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Before → After</p>
                    <div className="grid grid-cols-3 text-xs text-center gap-1">
                      <div />
                      <div className="font-semibold text-slate-500">Before</div>
                      <div className="font-semibold text-slate-500">After</div>

                      <div className="text-left text-slate-500">Words</div>
                      <div>{inputStats.words.toLocaleString()}</div>
                      <div className="text-green-600 dark:text-green-400 font-medium">{wordCount.toLocaleString()}</div>

                      <div className="text-left text-slate-500">Chars</div>
                      <div>{inputStats.chars.toLocaleString()}</div>
                      <div className="text-green-600 dark:text-green-400 font-medium">{charCount.toLocaleString()}</div>

                      <div className="text-left text-slate-500">Removed</div>
                      <div className="col-span-2 text-amber-600 dark:text-amber-400 font-medium">
                        {(inputStats.words - wordCount).toLocaleString()} words ({inputStats.words > 0 ? Math.round((1 - wordCount / inputStats.words) * 100) : 0}%)
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right Panel - Text Areas */}
            <div className="lg:col-span-2 space-y-6">
              <Tabs key="main-tabs" value={activeTab} onValueChange={(value) => setActiveTab(value)} className="w-full">
                <TabsList className="grid w-full grid-cols-7">
                  <TabsTrigger value="input" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    Input Text
                  </TabsTrigger>
                  <TabsTrigger value="output" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <span>Output Preview</span>
                    {outputText && (
                      <span className="ml-2 h-2 w-2 rounded-full bg-green-500" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="chunks" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <span>Chunk Health</span>
                    {reports.length > 0 && (
                      <span className="ml-2 h-2 w-2 rounded-full bg-purple-500" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="library" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <BookOpen className="w-3 h-3 mr-1" />
                    <span>Library</span>
                  </TabsTrigger>
                  <TabsTrigger value="batch" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <FolderOpen className="w-3 h-3 mr-1" />
                    <span>Batch</span>
                  </TabsTrigger>
                  <TabsTrigger value="images" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <ImageIcon className="w-3 h-3 mr-1" />
                    <span>Images</span>
                  </TabsTrigger>
                  <TabsTrigger value="help" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
                    <span>Help</span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="input" className="space-y-4">
                  {/* Large File Warning */}
                  {isLargeFile && (
                    <Alert variant={isVeryLargeFile ? "destructive" : "default"}>
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>
                        {isVeryLargeFile ? 'Very Large File Detected' : 'Large File Detected'}
                      </AlertTitle>
                      <AlertDescription>
                        {isVeryLargeFile 
                          ? `Your input is ${(inputText.length / 1000000).toFixed(1)}M characters. Processing may take a while and could cause browser slowdown.`
                          : `Your input is ${(inputText.length / 1000000).toFixed(1)}M characters. Processing should work but may take a few seconds.`
                        }
                      </AlertDescription>
                    </Alert>
                  )}

                  {/* Processing Progress */}
                  {isProcessing && (
                    <Card>
                      <CardContent className="pt-6">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-medium">Processing...</p>
                            <p className="text-sm text-slate-500">{processingProgress}%</p>
                          </div>
                          <Progress value={processingProgress} />
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Paste Your Chat</CardTitle>
                          <CardDescription>
                            Paste ChatGPT conversation text or exported JSON
                          </CardDescription>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          Upload File
                        </Button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".txt,.json,.md"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        placeholder="Paste your ChatGPT conversation here... Supports both plain text and JSON exports.&#10;&#10;Or click 'Upload File' to load a file (up to 50MB supported)."
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        className="min-h-[500px] font-mono text-sm"
                        disabled={isProcessing}
                      />
                      <div className="mt-4 flex items-center justify-between">
                        <div className="text-sm text-slate-500">
                          <p><strong>Tip:</strong> You can paste or upload:</p>
                          <ul className="list-disc list-inside ml-2 space-y-1">
                            <li>Direct copy from ChatGPT interface</li>
                            <li>Exported JSON from Settings → Data Controls → Export Data</li>
                            <li>Any conversation with "User:" and "Assistant:" labels</li>
                          </ul>
                        </div>
                        {inputText && (
                          <div className="text-right text-sm text-slate-500">
                            <p>{(inputText.length / 1000).toFixed(1)}K chars</p>
                            <p>{(inputText.length / 1024 / 1024).toFixed(2)}MB</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="output" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Processed Manuscript</CardTitle>
                          <CardDescription>
                            Clean, formatted text ready for export
                          </CardDescription>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          <Button
                            onClick={() => setReadingMode(v => !v)}
                            variant={readingMode ? 'default' : 'outline'}
                            size="sm"
                            disabled={!outputText}
                            className={readingMode ? 'bg-blue-500 text-white' : ''}
                          >
                            {readingMode ? <EyeOff className="w-4 h-4 mr-2" /> : <Eye className="w-4 h-4 mr-2" />}
                            {readingMode ? 'Edit View' : 'Read'}
                          </Button>
                          <Button
                            onClick={handleCopy}
                            variant="outline"
                            size="sm"
                            disabled={!outputText}
                          >
                            {copied ? (
                              <>
                                <Check className="w-4 h-4 mr-2" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4 mr-2" />
                                Copy
                              </>
                            )}
                          </Button>
                          <Button
                            onClick={handleDownloadText}
                            variant="outline"
                            size="sm"
                            disabled={!outputText}
                          >
                            <FileText className="w-4 h-4 mr-2" />
                            TXT
                          </Button>
                          <Button
                            onClick={handleDownloadDocx}
                            size="sm"
                            disabled={!outputText}
                          >
                            <Download className="w-4 h-4 mr-2" />
                            DOCX
                          </Button>
                          <Button
                            onClick={handleDownloadMarkdown}
                            variant="outline"
                            size="sm"
                            disabled={!outputText}
                          >
                            <FileText className="w-4 h-4 mr-2" />
                            MD
                          </Button>
                          <Button
                            onClick={handleDownloadHtml}
                            variant="outline"
                            size="sm"
                            disabled={!outputText}
                          >
                            <FileText className="w-4 h-4 mr-2" />
                            HTML
                          </Button>
                          <Button
                            onClick={handleDownloadPdf}
                            variant="outline"
                            size="sm"
                            disabled={!outputText}
                          >
                            <FileText className="w-4 h-4 mr-2" />
                            PDF
                          </Button>
                          <Button
                            onClick={() => setShowSaveForm(v => !v)}
                            size="sm"
                            disabled={!outputText}
                            className="bg-purple-600 hover:bg-purple-700 text-white"
                          >
                            <BookOpen className="w-4 h-4 mr-2" />
                            Save to Library
                          </Button>
                        </div>
                      </div>
                      {showSaveForm && (
                        <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-xs text-slate-500 mb-1 block">Title</label>
                              <Input
                                placeholder="Give this a title..."
                                value={saveTitle}
                                onChange={e => setSaveTitle(e.target.value)}
                                className="h-8 text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-slate-500 mb-1 block">Project</label>
                              <Input
                                list="project-suggestions"
                                placeholder="e.g. Seraphim Legacy"
                                value={saveProject}
                                onChange={e => setSaveProject(e.target.value)}
                                className="h-8 text-sm"
                              />
                              <datalist id="project-suggestions">
                                {SUGGESTED_PROJECTS.map(p => <option key={p} value={p} />)}
                              </datalist>
                            </div>
                          </div>
                          <div>
                            <label className="text-xs text-slate-500 mb-1 block">Tags (comma separated)</label>
                            <Input
                              placeholder="e.g. draft, chapter-1, archive"
                              value={saveTags}
                              onChange={e => setSaveTags(e.target.value)}
                              className="h-8 text-sm"
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowSaveForm(false)}>
                              Cancel
                            </Button>
                            <Button size="sm" className="h-7 text-xs bg-purple-600 hover:bg-purple-700 text-white" onClick={handleSaveToLibrary}>
                              Save
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {readingMode ? (
                        <ReadingView text={outputText} />
                      ) : (
                        <Textarea
                          placeholder="Your processed text will appear here..."
                          value={outputText}
                          readOnly
                          className="min-h-[500px] font-serif text-base bg-white dark:bg-slate-900"
                        />
                      )}
                      
                      {/* Chunk Statistics Panel */}
                      {reports.length > 0 && (
                        <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-sm">Chunk Analysis</h4>
                            <span className="text-xs text-slate-500">{reports.length} total chunks</span>
                          </div>
                          
                          <div className="grid grid-cols-4 gap-2">
                            <div className="bg-white dark:bg-slate-900 rounded p-2 text-center">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Ready</p>
                              <p className="text-lg font-bold text-green-600 dark:text-green-400">
                                {reports.filter(r => r.readiness === 'ready').length}
                              </p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 rounded p-2 text-center">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Needs Split</p>
                              <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                                {reports.filter(r => r.readiness === 'needs-split').length}
                              </p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 rounded p-2 text-center">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Low Signal</p>
                              <p className="text-lg font-bold text-orange-600 dark:text-orange-400">
                                {reports.filter(r => r.readiness === 'low-signal').length}
                              </p>
                            </div>
                            <div className="bg-white dark:bg-slate-900 rounded p-2 text-center">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Missing Roles</p>
                              <p className="text-lg font-bold text-red-600 dark:text-red-400">
                                {reports.filter(r => r.readiness === 'missing-roles').length}
                              </p>
                            </div>
                          </div>
                          
                          <div className="text-xs text-slate-500">
                            <p>
                              ✅ <strong>Ready:</strong> {((reports.filter(r => r.readiness === 'ready').length / reports.length) * 100).toFixed(0)}% 
                              {reports.filter(r => r.readiness !== 'ready').length > 0 && (
                                <span className="ml-2">
                                  ⚠️ <strong>{reports.filter(r => r.readiness !== 'ready').length}</strong> chunks need attention
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Readiness Report Card */}
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Readiness Score</CardTitle>
                          <CardDescription>
                            Analyze your conversation for ghostwriting readiness
                          </CardDescription>
                        </div>
                        <Button
                          onClick={handleAnalyzeReadiness}
                          variant="outline"
                          size="sm"
                          disabled={!inputText.trim()}
                        >
                          <CheckCircle2 className="w-4 h-4 mr-2" />
                          Analyze
                        </Button>
                      </div>
                    </CardHeader>
                    {readinessReport && (
                      <CardContent>
                        <div className="space-y-4">
                          {/* Status Banner */}
                          <Alert
                            variant={readinessReport.status === 'error' ? 'destructive' : 'default'}
                            className={readinessReport.status === 'ready' ? 'bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800' : readinessReport.status === 'warning' ? 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800' : ''}
                          >
                            {readinessReport.status === 'ready' && <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />}
                            {readinessReport.status === 'warning' && <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
                            {readinessReport.status === 'error' && <XCircle className="h-4 w-4" />}
                            <AlertTitle className={readinessReport.status === 'ready' ? 'text-green-800 dark:text-green-200' : readinessReport.status === 'warning' ? 'text-amber-800 dark:text-amber-200' : ''}>
                              {readinessReport.statusLabel}
                            </AlertTitle>
                          </Alert>

                          {/* Metrics Grid */}
                          <div className="grid grid-cols-2 gap-3">
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Turn Count</p>
                              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{readinessReport.turnCount}</p>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                              <p className="text-xs text-slate-500 dark:text-slate-400">User Lines</p>
                              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{readinessReport.userLines}</p>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Assistant Lines</p>
                              <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">{readinessReport.assistantLines}</p>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Duplicate Rate</p>
                              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{readinessReport.duplicateRate}%</p>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 col-span-2">
                              <p className="text-xs text-slate-500 dark:text-slate-400">Instruction Dump Ratio</p>
                              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{readinessReport.instructionDumpRatio}%</p>
                            </div>
                          </div>

                          {/* Recommendations */}
                          <div className="space-y-2">
                            <Label className="text-sm font-semibold">Recommendations</Label>
                            <ul className="space-y-1">
                              {readinessReport.recommendations.map((rec, idx) => (
                                <li key={idx} className="text-sm text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                  <span className="text-blue-500 mt-1">•</span>
                                  <span>{rec}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </CardContent>
                    )}
                  </Card>
                </TabsContent>

                <TabsContent value="chunks" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Chunk Health</CardTitle>
                          <CardDescription>
                            Analyze and manage your text chunks
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ChunkHealthTable reports={reports} />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="batch" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>Batch Processing</CardTitle>
                      <CardDescription>
                        Drop multiple files — each is cleaned and saved to your Library automatically
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <BatchProcessor
                        options={options}
                        defaultProject={saveProject || 'Batch Import'}
                        onComplete={() => setActiveTab('library')}
                      />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="library" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Project Library</CardTitle>
                          <CardDescription>
                            Your saved and archived manuscripts
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <LibraryPanel onLoad={(content) => { setOutputText(content); setActiveTab('output'); }} />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="images" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>Image Extractor</CardTitle>
                      <CardDescription>
                        Find and download images from your ChatGPT export
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ImageExtractor inputText={inputText} />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="help" className="space-y-4">
                  <Card>
                    <CardContent className="pt-6">
                      <HelpGuide />
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>

              {/* Instructions Card */}
              <Card>
                <CardHeader>
                  <CardTitle>How to Use</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
                  <div className="space-y-2">
                    <p><strong>Step 1:</strong> Export your ChatGPT conversation</p>
                    <ul className="list-disc list-inside ml-4 space-y-1">
                      <li>Copy directly from the ChatGPT interface, or</li>
                      <li>Go to Settings → Data Controls → Export Data (receives JSON via email)</li>
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <p><strong>Step 2:</strong> Paste your text in the Input Text tab</p>
                    <p className="text-xs text-slate-500 dark:text-slate-500">The tool automatically detects JSON format</p>
                  </div>
                  <div className="space-y-2">
                    <p><strong>Step 3:</strong> Configure processing options</p>
                    <p className="text-xs text-slate-500 dark:text-slate-500">Choose what to remove and your preferred output style</p>
                  </div>
                  <div className="space-y-2">
                    <p><strong>Step 4:</strong> Click "Process Text" and view results in Output Preview</p>
                  </div>
                  <div className="space-y-2">
                    <p><strong>Step 5:</strong> Download as TXT or DOCX (Microsoft Word format)</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </ThemeProvider>
  );
}