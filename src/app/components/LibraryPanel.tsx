import React, { useState, useMemo } from 'react';
import { LibraryStore, LibraryEntry, SUGGESTED_PROJECTS, VERSION_LABELS, VersionHistory } from './LibraryStore';
import { ExportUtils } from './ExportUtils';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Card, CardContent } from './ui/card';
import { Trash2, Download, Upload, Search, BookOpen, FolderOpen, Tag, Calendar, History } from 'lucide-react';
import { toast } from 'sonner';

interface LibraryPanelProps {
  onLoad: (content: string) => void;
}

type DatePreset = 'all' | '7d' | '30d' | 'custom';

function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

function withinPreset(isoDate: string, preset: DatePreset, customStart: string, customEnd: string): boolean {
  if (preset === 'all') return true;
  const date = new Date(isoDate);
  const now = new Date();
  if (preset === '7d') return date >= new Date(now.getTime() - 7 * 86400000);
  if (preset === '30d') return date >= new Date(now.getTime() - 30 * 86400000);
  if (preset === 'custom') {
    const start = customStart ? startOfDay(new Date(customStart)) : null;
    const end = customEnd ? new Date(new Date(customEnd).setHours(23, 59, 59, 999)) : null;
    if (start && date < start) return false;
    if (end && date > end) return false;
  }
  return true;
}

export function LibraryPanel({ onLoad }: LibraryPanelProps) {
  const [entries, setEntries] = useState<LibraryEntry[]>(() => LibraryStore.getAll());
  const [search, setSearch] = useState('');
  const [activeProject, setActiveProject] = useState('All');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    entries.forEach(e => e.tags.forEach(t => tags.add(t)));
    return [...tags].sort();
  }, [entries]);

  const projects = useMemo(() => {
    return [...new Set(entries.map(e => e.project).filter(Boolean))];
  }, [entries]);

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => {
      const next = new Set(prev);
      next.has(tag) ? next.delete(tag) : next.add(tag);
      return next;
    });
  };

  const filtered = useMemo(() => {
    return entries.filter(e => {
      if (activeProject !== 'All' && e.project !== activeProject) return false;
      if (selectedTags.size > 0 && !e.tags.some(t => selectedTags.has(t))) return false;
      if (!withinPreset(e.date, datePreset, customStart, customEnd)) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          e.title.toLowerCase().includes(q) ||
          e.project.toLowerCase().includes(q) ||
          e.tags.some(t => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [entries, activeProject, selectedTags, datePreset, customStart, customEnd, search]);

  const handleDelete = (id: string) => {
    LibraryStore.delete(id);
    setEntries(LibraryStore.getAll());
    toast.success('Entry removed from library');
  };

  const handleLoad = (entry: LibraryEntry) => {
    onLoad(entry.content);
    toast.success(`Loaded "${entry.title}"`);
  };

  const handleExport = async (entry: LibraryEntry, format: 'txt' | 'md' | 'pdf' | 'docx' | 'html') => {
    const filename = entry.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    if (format === 'txt') ExportUtils.downloadAsText(entry.content, `${filename}.txt`);
    else if (format === 'md') ExportUtils.downloadAsMarkdown(entry.content, `${filename}.md`);
    else if (format === 'pdf') ExportUtils.downloadAsPdf(entry.content, `${filename}.pdf`);
    else if (format === 'html') ExportUtils.downloadAsHtml(entry.content, entry.title, `${filename}.html`);
    else await ExportUtils.downloadAsDocx(entry.content, `${filename}.docx`);
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const clearFilters = () => {
    setSearch('');
    setActiveProject('All');
    setSelectedTags(new Set());
    setDatePreset('all');
    setCustomStart('');
    setCustomEnd('');
  };

  const hasActiveFilters = search || activeProject !== 'All' || selectedTags.size > 0 || datePreset !== 'all';

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-400 dark:text-slate-600 space-y-3">
        <BookOpen className="w-12 h-12" />
        <p className="text-lg font-medium">Your library is empty</p>
        <p className="text-sm text-center max-w-xs">
          Process some text and click <strong>Save to Library</strong> to start archiving your work.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          className="pl-9"
          placeholder="Search titles, projects, tags..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Project filters */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1">
          <FolderOpen className="w-3 h-3" /> Project
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant={activeProject === 'All' ? 'default' : 'outline'} size="sm" onClick={() => setActiveProject('All')}>
            All ({entries.length})
          </Button>
          {projects.map(p => (
            <Button key={p} variant={activeProject === p ? 'default' : 'outline'} size="sm" onClick={() => setActiveProject(p)}>
              {p} ({entries.filter(e => e.project === p).length})
            </Button>
          ))}
        </div>
      </div>

      {/* Tag multi-select */}
      {allTags.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1">
            <Tag className="w-3 h-3" /> Tags
          </p>
          <div className="flex flex-wrap gap-2">
            {allTags.map(tag => (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                className={`rounded-full px-3 py-1 text-xs border transition-colors ${
                  selectedTags.has(tag)
                    ? 'bg-blue-500 text-white border-blue-500'
                    : 'bg-transparent border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400 hover:border-blue-400'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Date filter */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1">
          <Calendar className="w-3 h-3" /> Date
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          {(['all', '7d', '30d', 'custom'] as DatePreset[]).map(p => (
            <Button
              key={p}
              variant={datePreset === p ? 'default' : 'outline'}
              size="sm"
              onClick={() => setDatePreset(p)}
            >
              {p === 'all' ? 'All time' : p === '7d' ? 'Last 7 days' : p === '30d' ? 'Last 30 days' : 'Custom'}
            </Button>
          ))}
        </div>
        {datePreset === 'custom' && (
          <div className="flex gap-2 mt-2 items-center">
            <Input type="date" className="h-8 text-xs w-40" value={customStart} onChange={e => setCustomStart(e.target.value)} />
            <span className="text-slate-400 text-xs">to</span>
            <Input type="date" className="h-8 text-xs w-40" value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
          </div>
        )}
      </div>

      {/* Filter summary + clear */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{filtered.length} of {entries.length} entries</span>
        {hasActiveFilters && (
          <button onClick={clearFilters} className="text-blue-500 hover:underline">Clear filters</button>
        )}
      </div>

      {/* Entry list */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <p className="text-center text-slate-400 py-8 text-sm">No entries match your filters.</p>
        ) : (
          filtered.map(entry => (
            <EntryCard
              key={entry.id}
              entry={entry}
              onLoad={handleLoad}
              onExport={handleExport}
              onDelete={handleDelete}
              formatDate={formatDate}
            />
          ))
        )}
      </div>
    </div>
  );
}

// ── EntryCard ────────────────────────────────────────────────────────────────

interface EntryCardProps {
  entry: LibraryEntry;
  onLoad: (entry: LibraryEntry) => void;
  onExport: (entry: LibraryEntry, fmt: 'txt' | 'md' | 'pdf' | 'docx' | 'html') => void;
  onDelete: (id: string) => void;
  formatDate: (iso: string) => string;
}

function EntryCard({ entry, onLoad, onExport, onDelete, formatDate }: EntryCardProps) {
  const [activeVersion, setActiveVersion] = useState<keyof VersionHistory>('cleaned');
  const [showVersions, setShowVersions] = useState(false);

  const availableVersions = (Object.keys(entry.versions) as (keyof VersionHistory)[])
    .filter(k => !!entry.versions[k]);

  const versionContent = entry.versions[activeVersion] ?? entry.content;

  const entryForVersion = { ...entry, content: versionContent };

  return (
    <Card className="group">
      <CardContent className="pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm truncate">{entry.title}</span>
              {entry.project && <Badge variant="secondary" className="text-xs shrink-0">{entry.project}</Badge>}
              {entry.tags.map(tag => <Badge key={tag} variant="outline" className="text-xs shrink-0">{tag}</Badge>)}
            </div>
            <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
              <span>{formatDate(entry.date)}</span>
              <span>{entry.wordCount.toLocaleString()} words</span>
              <span>{(entry.charCount / 1000).toFixed(1)}K chars</span>
              {availableVersions.length > 1 && (
                <button
                  onClick={() => setShowVersions(v => !v)}
                  className="flex items-center gap-1 text-blue-500 hover:underline"
                >
                  <History className="w-3 h-3" />
                  {availableVersions.length} versions
                </button>
              )}
            </div>

            {/* Version switcher */}
            {showVersions && availableVersions.length > 1 && (
              <div className="flex gap-1 mt-2 flex-wrap">
                {availableVersions.map(v => (
                  <button
                    key={v}
                    onClick={() => setActiveVersion(v)}
                    className={`rounded px-2 py-0.5 text-xs border transition-colors ${
                      activeVersion === v
                        ? 'bg-blue-500 text-white border-blue-500'
                        : 'border-slate-300 dark:border-slate-600 text-slate-500 hover:border-blue-400'
                    }`}
                  >
                    {VERSION_LABELS[v]}
                  </button>
                ))}
                {activeVersion !== 'cleaned' && (
                  <span className="text-xs text-slate-400 self-center ml-1">
                    Viewing: {VERSION_LABELS[activeVersion]}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
            <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={() => onLoad(entryForVersion)} title="Load into editor">
              <Upload className="w-3 h-3 mr-1" /> Load
            </Button>
            <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={() => onExport(entryForVersion, 'txt')}>TXT</Button>
            <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={() => onExport(entryForVersion, 'md')}>MD</Button>
            <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={() => onExport(entryForVersion, 'html')}>HTML</Button>
            <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={() => onExport(entryForVersion, 'pdf')}>
              <Download className="w-3 h-3 mr-1" /> PDF
            </Button>
            <Button
              size="sm" variant="ghost"
              className="text-xs h-7 px-2 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
              onClick={() => onDelete(entry.id)}
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
