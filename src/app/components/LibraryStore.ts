const STORAGE_KEY = 'legacy-loom-library';

export interface VersionHistory {
  original?: string;   // raw input before any processing
  cleaned?: string;    // output after processing (always set)
  edited?: string;     // user-edited version
  final?: string;      // marked as final
}

export interface LibraryEntry {
  id: string;
  title: string;
  project: string;
  tags: string[];
  date: string;
  wordCount: number;
  charCount: number;
  content: string;          // active/display content (mirrors cleaned by default)
  versions: VersionHistory;
}

export const SUGGESTED_PROJECTS = [
  'Next Level Sisters',
  'Seraphim Legacy',
  'App Development',
  'Personal Archive',
  'Uncategorized',
];

export const VERSION_LABELS: Record<keyof VersionHistory, string> = {
  original: 'Original',
  cleaned:  'Cleaned',
  edited:   'Edited',
  final:    'Final',
};

export const LibraryStore = {
  getAll(): LibraryEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const entries: LibraryEntry[] = JSON.parse(raw);
      // Back-compat: older entries without versions field
      return entries.map(e => ({
        ...e,
        versions: e.versions ?? { cleaned: e.content },
      }));
    } catch {
      return [];
    }
  },

  save(entry: {
    title: string;
    project: string;
    tags: string[];
    content: string;
    originalContent?: string;
  }): LibraryEntry {
    const entries = LibraryStore.getAll();
    const versions: VersionHistory = {
      cleaned: entry.content,
    };
    if (entry.originalContent) versions.original = entry.originalContent;

    const newEntry: LibraryEntry = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      wordCount: entry.content.trim().split(/\s+/).filter(Boolean).length,
      charCount: entry.content.length,
      title: entry.title,
      project: entry.project,
      tags: entry.tags,
      content: entry.content,
      versions,
    };
    entries.unshift(newEntry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return newEntry;
  },

  saveVersion(id: string, versionKey: keyof VersionHistory, content: string): void {
    const entries = LibraryStore.getAll();
    const idx = entries.findIndex(e => e.id === id);
    if (idx === -1) return;
    entries[idx].versions[versionKey] = content;
    // Update active content and stats if saving edited or final
    if (versionKey === 'edited' || versionKey === 'final') {
      entries[idx].content = content;
      entries[idx].wordCount = content.trim().split(/\s+/).filter(Boolean).length;
      entries[idx].charCount = content.length;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  },

  delete(id: string): void {
    const entries = LibraryStore.getAll().filter(e => e.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  },

  getProjects(): string[] {
    const entries = LibraryStore.getAll();
    return [...new Set(entries.map(e => e.project).filter(Boolean))];
  },
};
