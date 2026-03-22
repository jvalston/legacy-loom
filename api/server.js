/**
 * Legacy Loom API
 * Port 3741 — Text processing endpoint for constellation agents
 *
 * POST /process   — clean and format raw text
 * GET  /health    — confirm the server is running
 * GET  /modes     — list available processing options
 */

const express = require('express');
const app = express();
const PORT = 3741;

app.use(express.json({ limit: '50mb' }));

// ── CORS (allow Openclaw gateway and localhost) ────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── Logging ────────────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${req.method} ${req.path}`);
  next();
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEXT PROCESSOR
// Core logic ported from TextProcessor.tsx — no browser or React dependencies
// ═══════════════════════════════════════════════════════════════════════════════

function processText(rawText, options = {}) {
  const {
    removeTimestamps = true,
    removeMetadata   = true,
    removeLabels     = false,
    cleanFormatting  = true,
    outputStyle      = 'continuous',   // continuous | dialogue | sections | ghostwriterFeed | transcript
    chunkOutput      = false,
    chunkSize        = 8000,
    addSpeakerLabels = false,
    speakerNames     = { user: 'User', assistant: 'Assistant' },
    lettersOnly      = false,
  } = options;

  // ── 1. Detect and parse JSON export ─────────────────────────────────────────
  let messages = null;
  try {
    const parsed = JSON.parse(rawText);
    messages = extractMessagesFromJson(parsed);
  } catch {
    // Not JSON — treat as plain text
  }

  let text = messages ? messagesToText(messages, { addSpeakerLabels, speakerNames }) : rawText;

  // ── 2. Remove timestamps ─────────────────────────────────────────────────────
  if (removeTimestamps) {
    text = text
      .replace(/\[\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2})?(?:\s?[AP]M)?(?:\s?[+-]\d{4})?\]/gi, '')
      .replace(/\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s?(?:[AP]M)?/gi, '')
      .replace(/^\d{2}:\d{2}(?::\d{2})?\s*/gm, '')
      .replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+\d{1,2}\s+\w+\s+\d{4}\b/gi, '');
  }

  // ── 3. Remove metadata lines ─────────────────────────────────────────────────
  if (removeMetadata) {
    text = text
      .replace(/^(?:conversation id|model|tokens?|id|system|source):\s*.+$/gim, '')
      .replace(/^---+\s*$/gm, '')
      .replace(/^\[(?:system|metadata|info)\].*$/gim, '');
  }

  // ── 4. Remove speaker labels ─────────────────────────────────────────────────
  if (removeLabels) {
    text = text
      .replace(/^(?:User|Human|You|Assistant|AI|ChatGPT|GPT|Nana):\s*/gim, '')
      .replace(/^\[(?:User|Assistant|Human|AI)\]\s*/gim, '');
  }

  // ── 5. Clean formatting ──────────────────────────────────────────────────────
  if (cleanFormatting) {
    text = text
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\s+|\s+$/gm, '')
      .trim();
  }

  // ── 6. Letters only ──────────────────────────────────────────────────────────
  if (lettersOnly) {
    text = text.replace(/[^a-zA-Z\s\n]/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  // ── 7. Apply output style ────────────────────────────────────────────────────
  text = applyOutputStyle(text, outputStyle);

  // ── 8. Chunk if requested ────────────────────────────────────────────────────
  if (chunkOutput) {
    return chunkText(text, chunkSize);
  }

  return text;
}

// ── JSON parsing ───────────────────────────────────────────────────────────────

function extractMessagesFromJson(parsed) {
  // Format 1: OpenAI data export — array of conversation objects
  if (Array.isArray(parsed) && parsed[0]?.mapping) {
    const msgs = [];
    for (const convo of parsed) {
      if (!convo.mapping) continue;
      const nodes = Object.values(convo.mapping)
        .filter(n => n.message?.content?.parts && n.message.author?.role !== 'system')
        .sort((a, b) => (a.message.create_time ?? 0) - (b.message.create_time ?? 0));
      for (const node of nodes) {
        const role = node.message.author.role;
        const parts = node.message.content.parts;
        const text = parts.filter(p => typeof p === 'string').join(' ').trim();
        if (text) msgs.push({ role, text, t: node.message.create_time });
      }
    }
    return msgs.length ? msgs : null;
  }

  // Format 2: Simple { messages: [{role, content}] }
  if (parsed.messages && Array.isArray(parsed.messages)) {
    return parsed.messages.map(m => ({
      role: m.role ?? 'unknown',
      text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
    }));
  }

  return null;
}

function messagesToText(messages, { addSpeakerLabels, speakerNames }) {
  return messages
    .filter(m => m.role !== 'system' && m.text)
    .map(m => {
      if (!addSpeakerLabels) return m.text;
      const label = m.role === 'user'
        ? (speakerNames.user ?? 'User')
        : (speakerNames.assistant ?? 'Assistant');
      return `${label}: ${m.text}`;
    })
    .join('\n\n');
}

// ── Output styles ──────────────────────────────────────────────────────────────

function applyOutputStyle(text, style) {
  switch (style) {
    case 'continuous':
      return text
        .split('\n\n')
        .map(p => p.replace(/\n/g, ' ').trim())
        .filter(Boolean)
        .join('\n\n');

    case 'ghostwriterFeed':
      return text
        .replace(/^(?:User|Human|Assistant|AI|ChatGPT|Nana):\s*/gim, '')
        .split('\n\n')
        .map(p => p.replace(/\n/g, ' ').trim())
        .filter(Boolean)
        .join('\n\n');

    case 'dialogue':
      return text
        .split('\n\n')
        .map(p => p.trim())
        .filter(Boolean)
        .join('\n\n');

    case 'sections':
      return text
        .split('\n\n')
        .reduce((acc, para, i) => {
          if (i > 0 && i % 8 === 0) acc += '\n\n---\n\n';
          return acc + para.trim() + '\n\n';
        }, '')
        .trim();

    case 'transcript':
    default:
      return text;
  }
}

// ── Chunking ───────────────────────────────────────────────────────────────────

function chunkText(text, chunkSize) {
  const paragraphs = text.split('\n\n');
  const chunks = [];
  let current = '';

  for (const para of paragraphs) {
    if (current.length + para.length + 2 > chunkSize && current) {
      chunks.push(current.trim());
      current = '';
    }
    current += (current ? '\n\n' : '') + para;
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks.map((c, i) =>
    `=== CHUNK ${i + 1} OF ${chunks.length} ===\n\n${c}`
  ).join('\n\n\n');
}

// ── Word / char counting ───────────────────────────────────────────────────────

function countWords(text) {
  return text.split(/\s+/).filter(w => w.length > 0).length;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /health
 * Returns server status. Agents can ping this to confirm Legacy Loom is running.
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'legacy-loom-api',
    version: '1.0.0',
    port: PORT,
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /modes
 * Returns all available processing options with descriptions.
 */
app.get('/modes', (req, res) => {
  res.json({
    outputStyles: {
      continuous:       'Merge into flowing paragraphs (default)',
      dialogue:         'Preserve speaker labels, clean line breaks',
      sections:         'Add section breaks every 8 paragraphs',
      ghostwriterFeed:  'Strip all labels — pure text, no attribution',
      transcript:       'Minimal cleaning, preserve structure',
    },
    options: {
      removeTimestamps: 'Strip date/time markers (default: true)',
      removeMetadata:   'Strip system lines and IDs (default: true)',
      removeLabels:     'Strip User/Assistant labels (default: false)',
      cleanFormatting:  'Fix spacing and line breaks (default: true)',
      chunkOutput:      'Split into chunks (default: false)',
      chunkSize:        'Characters per chunk (default: 8000)',
      addSpeakerLabels: 'Add custom speaker names (default: false)',
      speakerNames:     '{ user: "...", assistant: "..." }',
      lettersOnly:      'Strip all non-letter characters (default: false)',
    },
  });
});

/**
 * POST /process
 *
 * Body:
 *   { text: string, options?: ProcessingOptions }
 *
 * Returns:
 *   {
 *     output: string,
 *     stats: { inputWords, outputWords, inputChars, outputChars, removed }
 *   }
 */
app.post('/process', (req, res) => {
  const { text, options } = req.body;

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'text field is required and must be a string' });
  }

  try {
    const output = processText(text, options ?? {});

    const inputWords  = countWords(text);
    const outputWords = countWords(output);
    const inputChars  = text.length;
    const outputChars = output.length;

    res.json({
      output,
      stats: {
        inputWords,
        outputWords,
        inputChars,
        outputChars,
        removedWords: inputWords - outputWords,
        removedChars: inputChars - outputChars,
        reductionPct: inputChars > 0
          ? Math.round(((inputChars - outputChars) / inputChars) * 100)
          : 0,
      },
    });
  } catch (err) {
    console.error('Processing error:', err);
    res.status(500).json({ error: 'Processing failed', detail: err.message });
  }
});

// ── Start ──────────────────────────────────────────────────────────────────────

app.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  ✦ Legacy Loom API');
  console.log(`  ✦ Running on http://127.0.0.1:${PORT}`);
  console.log('');
  console.log('  Endpoints:');
  console.log(`    GET  /health   — status check`);
  console.log(`    GET  /modes    — available options`);
  console.log(`    POST /process  — clean and format text`);
  console.log('');
});
