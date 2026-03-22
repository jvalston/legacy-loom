import React from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from './ui/accordion';
import { Badge } from './ui/badge';

interface Section {
  id: string;
  icon: string;
  title: string;
  content: React.ReactNode;
}

const sections: Section[] = [
  {
    id: 'what-is',
    icon: '📖',
    title: 'What is Legacy Loom?',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>
          Legacy Loom is a <strong>local-first archival tool</strong> for transforming raw text —
          chat exports, transcripts, notes, manuscripts — into clean, readable documents.
          Everything runs on your machine. Nothing is sent to the cloud.
        </p>
        <p>
          Think of it as a two-step pipeline:
        </p>
        <ol className="list-decimal list-inside space-y-1 ml-2">
          <li><strong>Paste or upload</strong> your raw text (ChatGPT exports, transcripts, notes)</li>
          <li><strong>Process</strong> it — Legacy Loom cleans, formats, and structures it</li>
          <li><strong>Export or archive</strong> the result in any format you need</li>
        </ol>
        <p className="text-slate-400 text-xs italic">
          Great for authors, researchers, archivists, and anyone with a large collection of raw text to organize.
        </p>
      </div>
    ),
  },
  {
    id: 'input',
    icon: '📥',
    title: 'Step 1 — Input Text',
    content: (
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <p>There are three ways to get text into Legacy Loom:</p>

        <div className="space-y-3">
          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">📋 Paste directly</p>
            <p>Click inside the text area on the Input Text tab and paste any raw text. Works with copied ChatGPT conversations, notes, drafts, anything.</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">📁 Upload a file</p>
            <p>Click <strong>Upload File</strong> to load a single file. Supported formats: <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.txt</code> <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.json</code> <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.md</code></p>
            <p className="mt-1 text-xs text-slate-400">Markdown files are automatically stripped of <code># ## **bold**</code> syntax before loading.</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">📦 Batch upload (Batch tab)</p>
            <p>Go to the <strong>Batch</strong> tab to drop a whole folder or select multiple files at once. Each file is processed and saved to your Library automatically.</p>
          </div>
        </div>

        <div className="border-l-2 border-blue-400 pl-3">
          <p className="font-semibold text-blue-600 dark:text-blue-400">How to export from ChatGPT</p>
          <ol className="list-decimal list-inside space-y-1 mt-1 text-xs">
            <li>Go to ChatGPT Settings → Data Controls → Export Data</li>
            <li>You'll receive a .zip by email — extract it</li>
            <li>Upload the <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">conversations.json</code> file directly</li>
          </ol>
        </div>
      </div>
    ),
  },
  {
    id: 'processing-options',
    icon: '⚙️',
    title: 'Step 2 — Processing Options (left panel)',
    content: (
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <p>The left panel controls how your text is cleaned and formatted.</p>

        <div className="space-y-3">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-2">Processing Mode</p>
            <div className="space-y-2 ml-2">
              <div className="flex gap-2">
                <Badge variant="outline" className="shrink-0 self-start mt-0.5">Transcript Mode</Badge>
                <p>Keeps speaker labels (User / Assistant). Cleans timestamps and metadata but preserves the conversation structure. Best for chat archives you still want to read as a dialogue.</p>
              </div>
              <div className="flex gap-2">
                <Badge variant="outline" className="shrink-0 self-start mt-0.5">Ghostwriter Feed Mode</Badge>
                <p>Strips all labels and metadata entirely. Outputs pure flowing text. Best when feeding content into AI writing tools or preparing manuscript drafts.</p>
              </div>
            </div>
          </div>

          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-2">Toggles</p>
            <div className="space-y-2 ml-2">
              {[
                ['Remove Timestamps', 'Strips out date/time markers like [2024-01-15 3:42pm] that appear in raw exports.'],
                ['Remove Metadata', 'Removes system-level lines like conversation IDs, model names, token counts.'],
                ['Clean Formatting', 'Fixes broken spacing, removes double line breaks, normalizes punctuation.'],
                ['Split into Chunks', 'Divides the output into segments (default 8,000 characters each). Useful when feeding into AI tools that have context limits.'],
                ['Letters Only', 'Nuclear option — strips all punctuation, numbers, and symbols. Only letters and spaces remain. Use with caution.'],
                ['Add Speaker Labels', 'Lets you customize the names that appear before each speaker\'s lines (e.g. replace "User" with your own name).'],
              ].map(([name, desc]) => (
                <div key={name} className="flex gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200 shrink-0 w-36">{name}</span>
                  <span className="text-slate-500 dark:text-slate-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-2">Output Style</p>
            <div className="space-y-2 ml-2">
              {[
                ['Continuous Prose', 'Merges everything into flowing paragraphs. Best for narrative reading.'],
                ['Dialogue Format', 'Formats as a script with speaker names clearly labeled.'],
                ['Sectioned', 'Adds section breaks between topic shifts or speaker changes.'],
                ['Manuscript Format', 'Adds a full title page, dedication, preface, and chapter structure. Fill in the metadata fields that appear below.'],
                ['Transcript Mode', 'Preserves the raw back-and-forth structure but cleans it up.'],
                ['Ghostwriter Feed', 'Clean text only — no labels, no breaks. Pure content.'],
              ].map(([name, desc]) => (
                <div key={name} className="flex gap-2">
                  <Badge variant="secondary" className="shrink-0 self-start mt-0.5 text-xs">{name}</Badge>
                  <span className="text-slate-500 dark:text-slate-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-2">Export Format</p>
            <p>Pick your format before hitting Process. After processing, a green <strong>Download</strong> button appears that uses your selected format.</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              {[['TXT','Plain text'],['DOCX','Microsoft Word'],['MD','Markdown'],['PDF','PDF document'],['HTML','Styled web page']].map(([fmt, desc]) => (
                <div key={fmt} className="flex items-center gap-1">
                  <Badge>{fmt}</Badge>
                  <span className="text-xs text-slate-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'output',
    icon: '📄',
    title: 'Step 3 — Output Preview',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>After clicking <strong>Process Text</strong>, the app switches to the Output Preview tab automatically.</p>

        <div className="space-y-3">
          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">👁 Read / Edit View toggle</p>
            <p>Click <strong>Read</strong> to switch from the raw textarea to a clean book-style reading view — 720px centered column, serif font, proper spacing. Click <strong>Edit View</strong> to go back.</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">📊 Before → After stats</p>
            <p>The left panel shows a comparison table of word count and character count before and after processing, including how much was removed and the percentage.</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">💾 Save to Library</p>
            <p>Click <strong>Save to Library</strong> to archive the processed output. You'll be prompted for:</p>
            <ul className="list-disc list-inside mt-1 space-y-0.5 text-xs ml-2">
              <li><strong>Title</strong> — auto-fills from the first few words if left blank</li>
              <li><strong>Project</strong> — group by project name (type or pick from suggestions)</li>
              <li><strong>Tags</strong> — comma-separated keywords for filtering later</li>
            </ul>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">⬇️ Export buttons</p>
            <p>Copy to clipboard, or download as TXT / DOCX / MD / HTML / PDF directly from the header.</p>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'library',
    icon: '🗂️',
    title: 'Library — Your Archive',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>The Library tab is your personal knowledge vault. Every document you save lives here.</p>

        <div className="space-y-2">
          {[
            ['🔍 Search', 'Type any keyword to search titles, projects, and tags at once.'],
            ['📁 Project filter', 'Click a project button to show only entries from that project.'],
            ['🏷️ Tag filter', 'Click one or more tag pills to filter by tag. Multiple tags are combined — entries must match at least one.'],
            ['📅 Date filter', 'Filter by Last 7 days, Last 30 days, All time, or set a custom start/end date.'],
            ['Clear filters', 'A "Clear filters" link appears when any filter is active. Click it to reset everything.'],
          ].map(([name, desc]) => (
            <div key={name} className="flex gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-200 shrink-0 w-28">{name}</span>
              <span className="text-slate-500 dark:text-slate-400">{desc}</span>
            </div>
          ))}
        </div>

        <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 mt-2">
          <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">🕐 Version History</p>
          <p>Each library entry stores up to 4 versions of your document:</p>
          <div className="flex gap-2 mt-2 flex-wrap">
            {[['Original','The raw text before processing'],['Cleaned','The processed output'],['Edited','Your manual edits'],['Final','Marked as complete']].map(([v, d]) => (
              <div key={v} className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1">
                <span className="font-semibold">{v}</span>
                <span className="text-slate-400 ml-1">— {d}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Click the "X versions" link on any card to show version tabs and switch between them. Load or export any version independently.
          </p>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
          <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">Entry actions</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mt-1">
            <div><span className="font-medium">Load</span> — puts the document back into the editor</div>
            <div><span className="font-medium">TXT / MD / HTML / PDF</span> — export that entry directly</div>
            <div><span className="font-medium">🗑️ Delete</span> — permanently removes the entry</div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'batch',
    icon: '📦',
    title: 'Batch Processing',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>The <strong>Batch</strong> tab lets you process an entire folder of files in one go.</p>
        <ol className="list-decimal list-inside space-y-2 ml-2">
          <li>Go to the <strong>Batch</strong> tab</li>
          <li>Drag and drop multiple files onto the drop zone, or click to open a file picker</li>
          <li>Supported: <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.txt</code> <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.md</code> <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">.json</code></li>
          <li>Click <strong>Process All & Save to Library</strong></li>
          <li>Each file is cleaned using your current Processing Options and saved to the Library with the tag <Badge className="text-xs">batch</Badge></li>
          <li>When done, you're taken straight to the Library to see the results</li>
        </ol>
        <p className="text-xs text-slate-400 italic">
          Tip: Set your Project name in the Save to Library form before switching to Batch — it carries over as the default project for all batch imports.
        </p>
      </div>
    ),
  },
  {
    id: 'chunk-health',
    icon: '🔬',
    title: 'Chunk Health',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>The <strong>Chunk Health</strong> tab appears after processing when <strong>Split into Chunks</strong> is enabled.</p>
        <p>It analyzes each chunk and labels it:</p>
        <div className="space-y-2 ml-2">
          {[
            ['✅ Ready', 'Good balance of user and assistant turns, clean signal, no obvious issues.'],
            ['⚠️ Needs Split', 'The chunk is too long and should be divided further.'],
            ['🔶 Low Signal', 'Very little actual content — mostly filler or repeated lines.'],
            ['🔴 Missing Roles', 'Only one speaker detected. May need review before using in AI workflows.'],
          ].map(([label, desc]) => (
            <div key={label} className="flex gap-2">
              <span className="font-medium shrink-0 w-32">{label}</span>
              <span className="text-slate-500 dark:text-slate-400">{desc}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-400 italic">Most useful when preparing text for AI training, fine-tuning, or large-context AI workflows.</p>
      </div>
    ),
  },
  {
    id: 'tips',
    icon: '💡',
    title: 'Tips & Best Practices',
    content: (
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <div className="grid gap-3">
          {[
            ['Start with Transcript Mode', 'If you\'re not sure which mode to use, start with Transcript Mode. It\'s the most conservative — it cleans without destroying structure.'],
            ['Use Projects to stay organized', 'Before saving to the Library, always set a Project name. It makes filtering much faster when your archive grows.'],
            ['Tags are your index', 'Add a few tags like "draft", "chapter-1", "archived", "AI-ready" — these become powerful filters later.'],
            ['Reading Mode before exporting', 'Always check Reading Mode before exporting to PDF or DOCX. It shows exactly how the document will look.'],
            ['Version History is automatic', 'Every Save to Library captures both the original input and the cleaned version. You never lose the raw source.'],
            ['Batch imports use your current settings', 'The Batch processor uses whatever Processing Options you currently have set. Configure them before running a batch.'],
            ['Large files (>1MB)', 'Legacy Loom handles files up to 50MB. For very large files, enable Split into Chunks first to avoid slow exports.'],
          ].map(([title, body]) => (
            <div key={title} className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
              <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">💡 {title}</p>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </div>
    ),
  },
];

export function HelpGuide() {
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="text-center space-y-1 pb-2">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">How to Use Legacy Loom</h2>
        <p className="text-sm text-slate-500">Everything you need to know — click any section to expand it.</p>
      </div>

      {/* Quick flow */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 rounded-xl p-5 border border-blue-100 dark:border-blue-900">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">The basic flow</p>
        <div className="flex items-center gap-2 flex-wrap text-sm font-medium">
          {['Paste / Upload text', 'Set processing options', 'Click Process Text', 'Read / Export / Save'].map((step, i, arr) => (
            <React.Fragment key={step}>
              <span className="bg-white dark:bg-slate-900 rounded-full px-3 py-1 shadow-sm border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                {i + 1}. {step}
              </span>
              {i < arr.length - 1 && <span className="text-slate-400">→</span>}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Accordion sections */}
      <Accordion type="multiple" className="space-y-2">
        {sections.map(section => (
          <AccordionItem
            key={section.id}
            value={section.id}
            className="border border-slate-200 dark:border-slate-700 rounded-lg px-4 data-[state=open]:bg-slate-50 dark:data-[state=open]:bg-slate-800/50"
          >
            <AccordionTrigger className="text-base font-semibold text-slate-800 dark:text-slate-100 hover:no-underline py-4">
              <span className="flex items-center gap-2">
                <span className="text-xl">{section.icon}</span>
                {section.title}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-4">
              {section.content}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <p className="text-center text-xs text-slate-400 pb-4">
        Legacy Loom is local-first. Your data never leaves your machine.
      </p>
    </div>
  );
}
