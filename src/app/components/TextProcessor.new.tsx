import React from 'react';

export type OutputStyle =
  | 'continuous'
  | 'dialogue'
  | 'sections'
  | 'manuscript'
  | 'transcript'
  | 'ghostwriterFeed';

export interface ProcessingOptions {
  removeTimestamps: boolean;
  removeLabels: boolean;
  removeMetadata: boolean;
  cleanFormatting: boolean;
  outputStyle: OutputStyle;

  chunkOutput: boolean;
  chunkSize: number;

  lettersOnly: boolean;

  // Speaker labeling
  addSpeakerLabels?: boolean;
  speakerNames: { user: string; assistant: string };

  softBreaks?: boolean;
  sectionBreaks?: boolean;

  dedupeWithinChunk?: boolean;
  computeReadiness?: boolean;
  
  includeSystem?: boolean; // default false - skip system messages
  enableResume?: boolean; // default false - track completion in localStorage
}

export type ChunkReport = {
  chunkIndex: number;
  charCount: number;
  turns: number;
  nanaLines: number;
  assistantLines: number;
  duplicatesRemoved: number;
  readiness: 'ready' | 'needs-split' | 'missing-roles' | 'low-signal';
  notes: string[];
  hash?: string; // For resume functionality
  completed?: boolean; // Tracked in localStorage
};

export type ProcessingResult = {
  text: string;
  reports?: ChunkReport[];
};

export interface ReadinessReport {
  status: 'ready' | 'warning' | 'error';
  statusLabel: string;
  turnCount: number;
  userLines: number;
  assistantLines: number;
  duplicateRate: number;
  instructionDumpRatio: number;
  recommendations: string[];
}

export interface ManuscriptMetadata {
  title?: string;
  author?: string;
  copyrightYear?: string;
  dedication?: string;
  preface?: string;
  acknowledgments?: string;
  aboutAuthor?: string;
}

type MsgRole = 'user' | 'assistant' | 'system';
type Msg = { role: MsgRole; text: string };

export class TextProcessor {
  private static readonly STORAGE_KEY = 'ai-text-formatter-chunk-completion';

  // ===== UNIFIED PIPELINE: Everything flows through Msg[] =====

  static async processTextDetailed(
    input: string,
    options: ProcessingOptions,
    onProgress?: (progress: number) => void,
    manuscriptMetadata?: ManuscriptMetadata
  ): Promise<ProcessingResult> {
    const isVeryLarge = input.length > 5000000;
    if (isVeryLarge) await new Promise(r => setTimeout(r, 0));

    onProgress?.(5);

    // STEP 1: JSON → Msg[] OR Plaintext → Msg[]
    const messages = this.inputToMessages(input);
    onProgress?.(15);

    if (isVeryLarge) await new Promise(r => setTimeout(r, 0));

    // STEP 2: Filter roles (skip system by default)
    const filtered = options.includeSystem 
      ? messages 
      : messages.filter(m => m.role !== 'system');
    onProgress?.(20);

    // STEP 3: Deduplicate
    let duplicatesRemoved = 0;
    let deduplicated = filtered;
    if (options.dedupeWithinChunk) {
      const before = filtered.length;
      deduplicated = this.deduplicateMessages(filtered);
      duplicatesRemoved = before - deduplicated.length;
    }
    onProgress?.(30);

    if (isVeryLarge) await new Promise(r => setTimeout(r, 0));

    // STEP 4: Chunking (message-boundary aware)
    let chunks: Msg[][];
    let chunkReports: ChunkReport[] = [];

    if (options.chunkOutput && options.chunkSize) {
      chunks = this.chunkByMessageBoundaries(deduplicated, options.chunkSize);
      onProgress?.(45);

      if (options.computeReadiness) {
        // Score each chunk
        chunks.forEach((chunk, idx) => {
          const report = this.scoreChunk(chunk, duplicatesRemoved, idx);
          
          // Add hash for resume functionality
          if (options.enableResume) {
            report.hash = this.hashChunk(chunk);
            report.completed = this.isChunkCompleted(report.hash);
          }
          
          chunkReports.push(report);
        });
      }
    } else {
      chunks = [deduplicated];
      if (options.computeReadiness) {
        chunkReports = [this.scoreChunk(deduplicated, duplicatesRemoved, 0)];
      }
    }

    onProgress?.(55);

    // STEP 5: Msg[] → formatted text for each chunk
    const formattedChunks: string[] = [];
    
    for (let i = 0; i < chunks.length; i++) {
      if (isVeryLarge && i % 10 === 0) {
        await new Promise(r => setTimeout(r, 0));
      }

      // Skip if already completed (resume feature)
      if (options.enableResume && chunkReports[i]?.completed) {
        formattedChunks.push(`[CHUNK ${i} ALREADY PROCESSED - SKIPPED]`);
        continue;
      }

      const formatted = this.messagesToText(
        chunks[i],
        options.outputStyle,
        options.speakerNames,
        manuscriptMetadata
      );
      
      formattedChunks.push(formatted);

      // Mark as completed
      if (options.enableResume && chunkReports[i]?.hash) {
        this.markChunkCompleted(chunkReports[i].hash!);
      }
    }

    onProgress?.(70);

    // STEP 6: Apply post-processing (soft breaks, section breaks)
    let finalText = formattedChunks.join(
      options.outputStyle === 'ghostwriterFeed' 
        ? '\n\n=== CHUNK SEPARATOR ===\n\n'
        : '\n\n---\n\n'
    );

    if (options.softBreaks) {
      finalText = this.applySoftBreaks(finalText);
    }
    onProgress?.(80);

    if (options.sectionBreaks) {
      finalText = this.insertSectionBreaks(finalText);
    }
    onProgress?.(90);

    if (options.lettersOnly) {
      finalText = this.lettersOnly(finalText);
    }

    onProgress?.(100);

    return {
      text: finalText,
      reports: chunkReports
    };
  }

  // ===== STEP 1: INPUT PARSING =====

  private static inputToMessages(input: string): Msg[] {
    // Try JSON first
    try {
      const parsed = JSON.parse(input);
      return this.jsonToMessages(parsed);
    } catch {
      // Fall back to plaintext parsing
      return this.plaintextToMessages(input);
    }
  }

  private static jsonToMessages(data: any): Msg[] {
    const messages: Msg[] = [];

    // Handle ChatGPT export format with mapping
    if (data.mapping) {
      const nodes: any[] = [];
      Object.values(data.mapping).forEach((node: any) => {
        if (node.message?.content?.parts) {
          const role = node.message.author?.role || 'user';
          const content = node.message.content.parts.join(' ');
          const createTime = node.message.create_time || 0;
          if (content.trim()) {
            nodes.push({ role, content, createTime });
          }
        }
      });

      // Sort by creation time
      nodes.sort((a, b) => a.createTime - b.createTime);
      nodes.forEach(n => {
        messages.push({
          role: this.normalizeRole(n.role),
          text: n.content.trim()
        });
      });
    }
    // Array of conversations
    else if (Array.isArray(data)) {
      data.forEach(item => {
        if (item.mapping) {
          messages.push(...this.jsonToMessages(item));
        } else {
          const msg = this.extractMessage(item);
          if (msg) messages.push(msg);
        }
      });
    }
    // Object with messages/conversations
    else if (data.messages || data.conversations) {
      const arr = data.messages || data.conversations;
      if (Array.isArray(arr)) {
        arr.forEach(item => {
          if (item.mapping) {
            messages.push(...this.jsonToMessages(item));
          } else {
            const msg = this.extractMessage(item);
            if (msg) messages.push(msg);
          }
        });
      }
    }
    // Single message
    else {
      const msg = this.extractMessage(data);
      if (msg) messages.push(msg);
    }

    return messages;
  }

  private static extractMessage(item: any): Msg | null {
    if (typeof item === 'string') {
      return { role: 'user', text: item };
    }
    
    let content = '';
    if (item.content) {
      content = typeof item.content === 'string' 
        ? item.content 
        : item.content.parts?.join(' ') || '';
    } else if (item.text) {
      content = item.text;
    } else if (item.message?.content) {
      content = typeof item.message.content === 'string'
        ? item.message.content
        : item.message.content.parts?.join(' ') || '';
    }

    if (!content.trim()) return null;

    const role = this.normalizeRole(
      item.role || item.author?.role || item.message?.author?.role || 'user'
    );

    return { role, text: content.trim() };
  }

  private static plaintextToMessages(text: string): Msg[] {
    const messages: Msg[] = [];
    const lines = text.split('\n');
    
    let currentMsg: Msg | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Check for speaker labels
      const match = trimmed.match(/^(User|Assistant|AI|Nana|Human|ChatGPT|Bot|System|You|Speaker \d+):\s*(.*)$/i);
      
      if (match) {
        // Save previous message
        if (currentMsg) {
          messages.push(currentMsg);
        }

        // Start new message
        const label = match[1].toLowerCase();
        const content = match[2].trim();
        const role = this.labelToRole(label);
        
        currentMsg = { role, text: content };
      } else {
        // Continue current message
        if (currentMsg) {
          currentMsg.text += ' ' + trimmed;
        } else {
          // No label - default to user
          currentMsg = { role: 'user', text: trimmed };
        }
      }
    }

    // Add last message
    if (currentMsg) {
      messages.push(currentMsg);
    }

    return messages;
  }

  private static normalizeRole(role: string): MsgRole {
    const r = role.toLowerCase();
    if (r === 'user' || r === 'human' || r === 'nana' || r === 'you') return 'user';
    if (r === 'assistant' || r === 'ai' || r === 'chatgpt' || r === 'bot') return 'assistant';
    if (r === 'system') return 'system';
    return 'user'; // default
  }

  private static labelToRole(label: string): MsgRole {
    const l = label.toLowerCase();
    if (l.includes('user') || l.includes('nana') || l.includes('human') || l.includes('you') || l.includes('speaker 1')) {
      return 'user';
    }
    if (l.includes('assistant') || l.includes('ai') || l.includes('chatgpt') || l.includes('bot') || l.includes('speaker 2')) {
      return 'assistant';
    }
    if (l.includes('system')) {
      return 'system';
    }
    return 'user';
  }

  // ===== STEP 2: DEDUPLICATION =====

  private static deduplicateMessages(messages: Msg[]): Msg[] {
    const seen = new Set<string>();
    const unique: Msg[] = [];

    messages.forEach(m => {
      const key = this.stableKeyForDedupe(m.text);
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(m);
      }
    });

    return unique;
  }

  private static stableKeyForDedupe(s: string): string {
    return s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ===== STEP 3: CHUNKING (Message-boundary aware) =====

  private static chunkByMessageBoundaries(messages: Msg[], maxChars: number): Msg[][] {
    const chunks: Msg[][] = [];
    let currentChunk: Msg[] = [];
    let currentCharCount = 0;

    for (const msg of messages) {
      const msgLength = msg.text.length;

      // If adding this message would exceed the limit, start new chunk
      if (currentCharCount + msgLength > maxChars && currentChunk.length > 0) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentCharCount = 0;
      }

      // Add message to current chunk
      currentChunk.push(msg);
      currentCharCount += msgLength;
    }

    // Add last chunk
    if (currentChunk.length > 0) {
      chunks.push(currentChunk);
    }

    return chunks;
  }

  // ===== STEP 4: SCORING =====

  private static scoreChunk(messages: Msg[], duplicatesRemoved: number, chunkIndex: number): ChunkReport {
    const nanaLines = messages.filter(m => m.role === 'user' && m.text.trim()).length;
    const assistantLines = messages.filter(m => m.role === 'assistant' && m.text.trim()).length;
    const turns = nanaLines + assistantLines;
    const charCount = messages.reduce((sum, m) => sum + m.text.length, 0);

    const notes: string[] = [];
    let readiness: ChunkReport['readiness'] = 'ready';

    if (turns < 4) {
      readiness = 'low-signal';
      notes.push('Very few turns in this chunk.');
    }
    if (nanaLines === 0 || assistantLines === 0) {
      readiness = 'missing-roles';
      notes.push('Chunk is missing Nana or Assistant lines.');
    }
    if (charCount > 9000 && turns <= 3) {
      readiness = 'needs-split';
      notes.push('Large instruction block; consider smaller chunk size.');
    }

    if (notes.length === 0) {
      notes.push('Chunk is ready for processing.');
    }

    return {
      chunkIndex,
      charCount,
      turns,
      nanaLines,
      assistantLines,
      duplicatesRemoved,
      readiness,
      notes,
    };
  }

  // ===== STEP 5: MSG[] → TEXT =====

  private static messagesToText(
    messages: Msg[],
    style: OutputStyle,
    speakerNames: { user: string; assistant: string },
    metadata?: ManuscriptMetadata
  ): string {
    switch (style) {
      case 'transcript':
      case 'ghostwriterFeed':
        return this.renderTranscript(messages, speakerNames);

      case 'dialogue':
        return this.renderDialogue(messages, speakerNames);

      case 'sections':
        return this.renderSections(messages);

      case 'manuscript':
        return this.renderManuscript(messages, metadata);

      case 'continuous':
      default:
        return this.renderContinuous(messages);
    }
  }

  private static renderTranscript(messages: Msg[], names: { user: string; assistant: string }): string {
    return messages.map(m => {
      const label = m.role === 'user' ? names.user : names.assistant;
      return `${label}: ${m.text}`;
    }).join('\n');
  }

  private static renderDialogue(messages: Msg[], names: { user: string; assistant: string }): string {
    return messages.map(m => {
      const label = m.role === 'user' ? names.user : names.assistant;
      return `${label}: ${m.text}`;
    }).join('\n\n');
  }

  private static renderSections(messages: Msg[]): string {
    return messages.map((m, i) => {
      if (i % 5 === 0 && i > 0) {
        return `\n--- Section ${Math.floor(i / 5)} ---\n\n${m.text}`;
      }
      return m.text;
    }).join('\n\n');
  }

  private static renderContinuous(messages: Msg[]): string {
    return messages.map(m => m.text).join('\n\n');
  }

  private static renderManuscript(messages: Msg[], metadata?: ManuscriptMetadata): string {
    const paragraphs = messages.map(m => m.text);
    const frontMatter = this.buildFrontMatter(metadata);
    const bodyContent = this.buildBodyContent(paragraphs);
    const backMatter = this.buildBackMatter(metadata);
    return frontMatter + bodyContent + backMatter;
  }

  private static buildFrontMatter(metadata?: ManuscriptMetadata): string {
    const title = metadata?.title || '[BOOK TITLE]';
    const author = metadata?.author || '[AUTHOR NAME]';
    const year = metadata?.copyrightYear || new Date().getFullYear().toString();

    let front = '\n'.repeat(12);
    front += `${title.toUpperCase()}\n\n\n\n\nby\n\n\n${author}\n` + '\n'.repeat(14) + '\n\n\n';
    front += '\n'.repeat(10);
    front += `Copyright © ${year} by ${author}\n\nAll rights reserved.\n\nFirst Edition\n\nISBN: [INSERT ISBN]\n\nPublisher: [INSERT PUBLISHER]\n` + '\n'.repeat(12);

    if (metadata?.dedication) {
      front += '\n'.repeat(12) + `DEDICATION\n\n\n${metadata.dedication}\n` + '\n'.repeat(14);
    }

    if (metadata?.preface) {
      front += `\n\n\nPREFACE\n\n\n`;
      const paras = metadata.preface.split(/\n\n+/);
      paras.forEach(p => {
        if (p.trim()) front += `     ${p.trim()}\n\n`;
      });
      front += '\n\n\n';
    }

    return front;
  }

  private static buildBodyContent(paragraphs: string[]): string {
    let body = '';
    let chapterCount = 0;

    paragraphs.forEach(p => {
      const t = p.trim();
      if (t.length < 50 && /^[A-Z]/.test(t)) {
        chapterCount++;
        body += `\n\n\n\n\nCHAPTER ${chapterCount}\n\n${t}\n\n\n`;
      } else if (t === '***' || t === '* * *' || t === '#') {
        body += '\n\n\n* * *\n\n\n';
      } else if (t.length > 0) {
        body += `     ${t}\n\n`;
      }
    });

    return body;
  }

  private static buildBackMatter(metadata?: ManuscriptMetadata): string {
    let back = '';

    if (metadata?.acknowledgments) {
      back += `\n\n\n\n\nACKNOWLEDGMENTS\n\n\n`;
      const paras = metadata.acknowledgments.split(/\n\n+/);
      paras.forEach(p => {
        if (p.trim()) back += `     ${p.trim()}\n\n`;
      });
      back += '\n\n';
    }

    if (metadata?.aboutAuthor) {
      back += `\n\n\n\n\nABOUT THE AUTHOR\n\n\n`;
      const paras = metadata.aboutAuthor.split(/\n\n+/);
      paras.forEach(p => {
        if (p.trim()) back += `     ${p.trim()}\n\n`;
      });
    }

    return back;
  }

  // ===== STEP 6: POST-PROCESSING =====

  private static applySoftBreaks(text: string): string {
    const triggers = ['\nSTEP', '\nPLAN', '\nOPTION', '\nSCENES', '\nAUDIO FILTERS', '\nNEXT STEPS'];
    let out = text;
    triggers.forEach(t => {
      out = out.replaceAll(t, `\n\n${t.trimStart()}`);
    });
    out = out.replace(/([A-Za-z][A-Za-z\s]{2,30}):\s*/g, '\n\n$1: ');
    out = out.replace(/\n{3,}/g, '\n\n');
    return out.trim();
  }

  private static insertSectionBreaks(text: string): string {
    const patterns = [/\n(Nana|Assistant):.*\b(so here|next step|plan|option|would you like)\b/gi];
    let out = text;
    patterns.forEach(p => {
      out = out.replace(p, match => `\n---\n${match.trim()}`);
    });
    out = out.replace(/\n{3,}/g, '\n\n');
    return out.trim();
  }

  private static lettersOnly(text: string): string {
    return text.replace(/[^a-zA-Z\s\n]/g, '');
  }

  // ===== RESUME FUNCTIONALITY =====

  private static hashChunk(messages: Msg[]): string {
    // Simple hash: first 100 chars + last 100 chars + length
    const text = messages.map(m => m.text).join('');
    const first = text.slice(0, 100);
    const last = text.slice(-100);
    return `${first}__${last}__${text.length}`;
  }

  private static getCompletedChunks(): Set<string> {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  }

  private static markChunkCompleted(hash: string): void {
    try {
      const completed = this.getCompletedChunks();
      completed.add(hash);
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify([...completed]));
    } catch {
      // Silently fail if localStorage unavailable
    }
  }

  private static isChunkCompleted(hash: string): boolean {
    return this.getCompletedChunks().has(hash);
  }

  static clearCompletionState(): void {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch {
      // Silently fail
    }
  }

  // ===== READINESS ANALYSIS =====

  static analyzeReadiness(messages: Msg[]): ReadinessReport {
    const userLines = messages.filter(m => m.role === 'user').length;
    const assistantLines = messages.filter(m => m.role === 'assistant').length;
    const turnCount = userLines + assistantLines;
    const charCount = messages.reduce((sum, m) => sum + m.text.length, 0);

    // Duplicate detection
    const seen = new Set<string>();
    let duplicates = 0;
    messages.forEach(m => {
      const key = this.stableKeyForDedupe(m.text);
      if (seen.has(key)) {
        duplicates++;
      } else {
        seen.add(key);
      }
    });
    const duplicateRate = messages.length > 0 ? (duplicates / messages.length) * 100 : 0;

    // Instruction dump detection
    let instructionCount = 0;
    messages.forEach(m => {
      if (m.text.length < 50 && /^(write|create|make|generate|show|give|tell|explain|list|describe|provide)/i.test(m.text)) {
        instructionCount++;
      }
    });
    const instructionDumpRatio = messages.length > 0 ? (instructionCount / messages.length) * 100 : 0;

    // Determine status
    const recommendations: string[] = [];
    let status: 'ready' | 'warning' | 'error' = 'ready';
    let statusLabel = '✅ Ready for processing';

    if (userLines === 0 && assistantLines === 0) {
      status = 'error';
      statusLabel = '❌ No messages found';
      recommendations.push('Input appears to be empty or unparseable');
    } else if (userLines === 0) {
      status = 'warning';
      statusLabel = '⚠️ Missing user messages';
      recommendations.push('Consider adding user input');
    } else if (assistantLines === 0) {
      status = 'warning';
      statusLabel = '⚠️ Missing assistant messages';
      recommendations.push('Consider adding assistant responses');
    }

    if (turnCount < 3) {
      status = status === 'error' ? 'error' : 'warning';
      recommendations.push('Very short conversation - add more exchanges');
    }

    if (duplicateRate > 10) {
      status = status === 'error' ? 'error' : 'warning';
      recommendations.push(`High duplicate rate (${duplicateRate.toFixed(1)}%) - enable deduplication`);
    }

    if (instructionDumpRatio > 30) {
      status = status === 'error' ? 'error' : 'warning';
      recommendations.push(`High instruction ratio (${instructionDumpRatio.toFixed(1)}%)`);
    }

    if (charCount > 50000) {
      recommendations.push('Large conversation detected - consider enabling chunking');
    }

    if (status === 'ready' && recommendations.length === 0) {
      recommendations.push('Text is ready to process!');
    }

    return {
      status,
      statusLabel,
      turnCount,
      userLines,
      assistantLines,
      duplicateRate: Math.round(duplicateRate * 10) / 10,
      instructionDumpRatio: Math.round(instructionDumpRatio * 10) / 10,
      recommendations,
    };
  }
}
