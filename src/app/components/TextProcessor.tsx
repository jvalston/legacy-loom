import React from 'react';

export type OutputStyle =
  | "continuous"
  | "dialogue"
  | "sections"
  | "manuscript"
  | "transcript"
  | "ghostwriterFeed";

export interface ProcessingOptions {
  removeTimestamps: boolean;
  removeLabels: boolean; // labels inside TEXT, not JSON fields
  removeMetadata: boolean; // ignored for JSON (we parse), used for messy pasted logs
  cleanFormatting: boolean;
  outputStyle: OutputStyle;

  chunkOutput: boolean;
  chunkSize: number;

  lettersOnly: boolean;

  addSpeakerLabels?: boolean;
  speakerNames?: { user: string; assistant: string };

  softBreaks?: boolean;
  sectionBreaks?: boolean;

  dedupeWithinChunk?: boolean;
  computeReadiness?: boolean;
}

export type ChunkReport = {
  chunkIndex: number;
  charCount: number;
  turns: number;
  nanaLines: number;
  assistantLines: number;
  duplicatesRemoved: number;
  readiness: "ready" | "needs-split" | "missing-roles" | "low-signal";
  notes: string[];
};

export type ProcessingResult = {
  text: string;
  reports?: ChunkReport[];
};

export interface ReadinessReport {
  status: "ready" | "warning" | "error";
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

type MsgRole = "user" | "assistant" | "system";
type Msg = { role: MsgRole; text: string; t?: number };

type Normalized = { messages: Msg[]; wasJson: boolean };

export class TextProcessor {
  // =========================
  // Public API
  // =========================

  static async processTextDetailed(
    input: string,
    options: ProcessingOptions,
    onProgress?: (progress: number) => void,
    manuscriptMetadata?: ManuscriptMetadata
  ): Promise<ProcessingResult> {
    const names = options.speakerNames ?? { user: "Nana", assistant: "Assistant" };
    const isVeryLarge = input.length > 5_000_000; // > ~5MB chars

    const yieldToUI = async () => {
      // Lets browser paint, reduces "freeze"
      await new Promise<void>((r) => setTimeout(() => r(), 0));
    };

    onProgress?.(5);
    if (isVeryLarge) await yieldToUI();

    // 1) Normalize into Msg[]
    const normalized = this.normalizeInputToMessages(input, names);
    let messages = normalized.messages;

    onProgress?.(20);
    if (isVeryLarge) await yieldToUI();

    // 2) Clean each message text (safe, doesn't destroy roles)
    messages = messages.map((m) => ({
      ...m,
      text: this.cleanMessageText(m.text, options),
    }));

    onProgress?.(35);
    if (isVeryLarge) await yieldToUI();

    // 3) Deduplicate (message-level)
    let duplicatesRemoved = 0;
    if (options.dedupeWithinChunk) {
      const before = messages.length;
      messages = this.dedupeMessages(messages);
      duplicatesRemoved = before - messages.length;
    }

    onProgress?.(45);
    if (isVeryLarge) await yieldToUI();

    // 4) Render by output style
    let text = this.renderByStyle(messages, options, names, manuscriptMetadata);

    onProgress?.(65);
    if (isVeryLarge) await yieldToUI();

    // 5) Soft breaks / section breaks (insertion only)
    if (options.softBreaks) text = this.applySoftBreaks(text);
    if (options.sectionBreaks) text = this.insertSectionBreaks(text, names);

    onProgress?.(75);
    if (isVeryLarge) await yieldToUI();

    // 6) Chunk output (message boundary–aware)
    let reports: ChunkReport[] | undefined;

    if (options.chunkOutput && options.chunkSize > 500) {
      const chunked = this.chunkRenderedText(text, options.chunkSize, options.outputStyle);
      text = chunked.text;
      // If you want per-chunk scoring based on Msg[], score is better done on Msg[] chunks,
      // but we keep it simple + reliable here:
      reports = options.computeReadiness
        ? [this.scoreMessages(messages, duplicatesRemoved, 0)]
        : undefined;
    } else if (options.computeReadiness) {
      reports = [this.scoreMessages(messages, duplicatesRemoved, 0)];
    }

    onProgress?.(90);
    if (isVeryLarge) await yieldToUI();

    // 7) Letters only (last, destructive)
    if (options.lettersOnly) {
      text = this.lettersOnly(text);
    }

    onProgress?.(100);

    return { text, reports };
  }

  static async processText(
    input: string,
    options: ProcessingOptions,
    onProgress?: (progress: number) => void,
    manuscriptMetadata?: ManuscriptMetadata
  ): Promise<string> {
    const result = await this.processTextDetailed(input, options, onProgress, manuscriptMetadata);
    return result.text;
  }

  // =========================
  // Core: Normalize input → Msg[]
  // =========================

  private static normalizeInputToMessages(input: string, names: { user: string; assistant: string }): Normalized {
    // Try JSON first
    const jsonMsgs = this.tryParseChatGPTJson(input);
    if (jsonMsgs) {
      return { messages: this.coerceSpeakerNames(jsonMsgs, names), wasJson: true };
    }

    // Else: labeled plaintext
    const textMsgs = this.parseLabeledPlaintext(input, names);
    return { messages: textMsgs, wasJson: false };
  }

  private static tryParseChatGPTJson(raw: string): Msg[] | null {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;

    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }

    // ChatGPT export can be: { conversations: [...] } or an array of conversation objects, etc.
    const conversations: any[] =
      Array.isArray(data) ? data : Array.isArray(data.conversations) ? data.conversations : Array.isArray(data.messages) ? data.messages : [data];

    const out: Msg[] = [];

    for (const convo of conversations) {
      if (convo?.mapping && typeof convo.mapping === "object") {
        const nodes = Object.values(convo.mapping) as any[];
        for (const node of nodes) {
          const msg = node?.message;
          const role = msg?.author?.role as string | undefined;
          const parts = msg?.content?.parts;
          const contentType = msg?.content?.content_type;

          if (!role || !parts || !Array.isArray(parts) || parts.length === 0) continue;

          // Only text-ish
          if (contentType && contentType !== "text") continue;

          const text = parts.join(" ").trim();
          if (!text) continue;

          const t = typeof msg.create_time === "number" ? msg.create_time : undefined;

          if (role === "user" || role === "assistant" || role === "system") {
            out.push({ role, text, t });
          }
        }
      } else {
        // Fallback: try common shapes
        const role = convo?.role ?? convo?.author?.role;
        const text =
          typeof convo?.content === "string"
            ? convo.content
            : Array.isArray(convo?.content?.parts)
            ? convo.content.parts.join(" ")
            : typeof convo?.message?.content === "string"
            ? convo.message.content
            : Array.isArray(convo?.message?.content?.parts)
            ? convo.message.content.parts.join(" ")
            : "";

        if (text && (role === "user" || role === "assistant" || role === "system")) {
          out.push({ role, text: String(text).trim() });
        }
      }
    }

    // Sort by create_time if we have it
    const hasAnyTime = out.some((m) => typeof m.t === "number");
    if (hasAnyTime) out.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));

    // Collapse consecutive same-role messages (common in exports)
    return this.mergeConsecutive(out);
  }

  private static coerceSpeakerNames(messages: Msg[], names: { user: string; assistant: string }): Msg[] {
    // Keep roles as user/assistant/system; speakerNames only affects rendering labels.
    return messages;
  }

  private static parseLabeledPlaintext(input: string, names: { user: string; assistant: string }): Msg[] {
    const lines = input.replace(/\r\n/g, "\n").split("\n");

    const knownUserLabels = new Set([
      "User",
      "Human",
      "You",
      "Nana",
      names.user,
      "Speaker 1",
    ]);
    const knownAssistantLabels = new Set([
      "Assistant",
      "AI",
      "ChatGPT",
      names.assistant,
      "Speaker 2",
      "Bot",
    ]);
    const isSystemLabel = (s: string) => s.toLowerCase() === "system";

    const msgs: Msg[] = [];
    let current: Msg | null = null;

    const pushCurrent = () => {
      if (current && current.text.trim()) msgs.push({ ...current, text: current.text.trim() });
      current = null;
    };

    const parseLabelLine = (line: string): { role: MsgRole; text: string } | null => {
      // Match "Label: rest..."
      const m = line.match(/^([A-Za-z][A-Za-z0-9 _-]{0,30}):\s*(.*)$/);
      if (!m) return null;

      const label = m[1].trim();
      const rest = m[2] ?? "";

      if (knownUserLabels.has(label)) return { role: "user", text: rest };
      if (knownAssistantLabels.has(label)) return { role: "assistant", text: rest };
      if (isSystemLabel(label)) return { role: "system", text: rest };

      return null; // Unknown label = treat as content, not a speaker change
    };

    for (const rawLine of lines) {
      const line = rawLine.replace(/\u00A0/g, ""); // nbsp
      const trimmed = line.trim();
      if (!trimmed) {
        // Preserve paragraph breaks inside a message
        if (current) current.text += "\n\n";
        continue;
      }

      const labeled = parseLabelLine(trimmed);

      if (labeled) {
        pushCurrent();
        current = { role: labeled.role, text: labeled.text };
      } else {
        // Unlabeled line: append to current if exists, else start a system-ish bucket?
        if (!current) {
          // Better default: start as user only if it looks like user text; otherwise system.
          current = { role: "user", text: trimmed };
        } else {
          current.text += (current.text.endsWith("\n\n") ? "" : " ") + trimmed;
        }
      }
    }

    pushCurrent();
    return this.mergeConsecutive(msgs);
  }

  private static mergeConsecutive(messages: Msg[]): Msg[] {
    const out: Msg[] = [];
    for (const m of messages) {
      const last = out[out.length - 1];
      if (last && last.role === m.role) {
        last.text = (last.text + "\n\n" + m.text).trim();
      } else {
        out.push({ ...m, text: m.text.trim() });
      }
    }
    return out;
  }

  // =========================
  // Cleaning (safe)
  // =========================

  private static cleanMessageText(text: string, options: ProcessingOptions): string {
    let out = text;

    if (options.removeTimestamps) out = this.removeTimestamps(out);

    // Important: DO NOT remove generic "Label:" patterns. Only known speaker labels belong in parsing.
    // removeLabels here means: remove leftover "User:" etc inside message text (rare, but happens).
    if (options.removeLabels) out = this.removeInlineSpeakerLabels(out);

    if (options.removeMetadata) out = this.removeObviousMetadataLines(out);

    if (options.cleanFormatting) out = this.normalizeText(out);

    return out.trim();
  }

  private static normalizeText(s: string): string {
    return s
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  private static removeTimestamps(text: string): string {
    const patterns = [
      /\b\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?\b/g,
      /\b\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}(?::\d{2})?\b/g,
      /\[\d{2}:\d{2}(?::\d{2})?\]/g,
      /\b\d{10,}\b/g,
    ];
    let out = text;
    for (const p of patterns) out = out.replace(p, "");
    return out;
  }

  private static removeInlineSpeakerLabels(text: string): string {
    // Only remove common speaker prefixes if they appear mid-content.
    const patterns = [
      /^\s*(User|Assistant|AI|ChatGPT|Human|You|Nana|Bot|System):\s*/gim,
    ];
    let out = text;
    for (const p of patterns) out = out.replace(p, "");
    return out;
  }

  private static removeObviousMetadataLines(text: string): string {
    // Only remove lines that look like pure metadata garbage, not JSON blocks.
    const lines = text.split("\n");
    const cleaned = lines.filter((l) => {
      const t = l.trim();
      if (!t) return true;
      if (/^(id|create_time|update_time|model_slug|turn_exchange_id)\s*[:=]/i.test(t)) return false;
      if (/^"?(id|create_time|update_time|model_slug|metadata)"?\s*:\s*/i.test(t)) return false;
      return true;
    });
    return cleaned.join("\n");
  }

  private static stableKeyForDedupe(s: string): string {
    return this.normalizeText(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  private static dedupeMessages(messages: Msg[]): Msg[] {
    const seen = new Set<string>();
    const out: Msg[] = [];

    for (const m of messages) {
      const key = `${m.role}::${this.stableKeyForDedupe(m.text)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(m);
      }
    }
    return out;
  }

  // =========================
  // Rendering
  // =========================

  private static renderByStyle(
    messages: Msg[],
    options: ProcessingOptions,
    names: { user: string; assistant: string },
    manuscriptMetadata?: ManuscriptMetadata
  ): string {
    const style = options.outputStyle;

    if (style === "transcript" || style === "ghostwriterFeed") {
      return this.renderTranscript(messages, names);
    }

    // For non-transcript styles, start from plain text (role-less) but derived from Msg order.
    const plain = messages
      .filter((m) => m.role !== "system")
      .map((m) => m.text)
      .join("\n\n")
      .trim();

    if (style === "continuous") return plain;
    if (style === "dialogue") return this.formatAsDialogue(plain);
    if (style === "sections") return this.formatAsSections(plain);
    if (style === "manuscript") return this.formatAsManuscript(plain, manuscriptMetadata);

    return plain;
  }

  private static renderTranscript(messages: Msg[], names: { user: string; assistant: string }): string {
    const lines: string[] = [];
    for (const m of messages) {
      if (m.role === "system") continue;
      const label = m.role === "user" ? names.user : names.assistant;
      lines.push(`${label}: ${m.text}`);
    }
    return lines.join("\n");
  }

  private static formatAsDialogue(text: string): string {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
    return paragraphs
      .map((p, i) => {
        const speaker = i % 2 === 0 ? "Speaker 1:" : "Speaker 2:";
        return `${speaker} ${p.trim()}`;
      })
      .join("\n\n");
  }

  private static formatAsSections(text: string): string {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
    return paragraphs
      .map((p, i) => {
        if (i === 0) return p;
        const sectionNumber = Math.floor(i / 3) + 1;
        if (i % 3 === 0) return `\n--- Section ${sectionNumber} ---\n\n${p}`;
        return p;
      })
      .join("\n\n");
  }

  private static formatAsManuscript(text: string, metadata?: ManuscriptMetadata): string {
    // Keep your existing manuscript builder if you like;
    // here we do a light, reliable version:
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());
    const title = metadata?.title || "[BOOK TITLE]";
    const author = metadata?.author || "[AUTHOR NAME]";
    const year = metadata?.copyrightYear || new Date().getFullYear().toString();

    let out = "";
    out += `${title.toUpperCase()}\n\nby\n\n${author}\n\n\n`;
    out += `Copyright © ${year} by ${author}\n\nAll rights reserved.\n\n\n`;

    for (const p of paragraphs) {
      out += `     ${p.trim()}\n\n`;
    }
    return out.trim();
  }

  // =========================
  // Post-format helpers
  // =========================

  private static applySoftBreaks(text: string): string {
    const triggers = ["\nSTEP", "\nPLAN", "\nOPTION", "\nSCENES", "\nAUDIO FILTERS", "\nNEXT STEPS"];
    let out = text;
    for (const t of triggers) out = out.replaceAll(t, `\n\n${t.trimStart()}`);
    out = out.replace(/\n{3,}/g, "\n\n");
    return out.trim();
  }

  private static insertSectionBreaks(text: string, names: { user: string; assistant: string }): string {
    // Adds separators at common "shift" phrases, safe (insert-only).
    const pattern = new RegExp(
      `\\n(${this.escapeReg(names.user)}|${this.escapeReg(names.assistant)}):.*\\b(so here|next step|plan|option|would you like)\\b`,
      "gi"
    );
    let out = text.replace(pattern, (match) => `\n---\n${match.trim()}`);
    out = out.replace(/\n{3,}/g, "\n\n");
    return out.trim();
  }

  private static escapeReg(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  private static lettersOnly(text: string): string {
    return text.replace(/[^a-zA-Z\s\n]/g, "");
  }

  private static chunkRenderedText(
    text: string,
    chunkSize: number,
    style: OutputStyle
  ): { text: string } {
    // Chunk at paragraph boundaries
    const paras = text.split(/\n\n+/);
    const chunks: string[] = [];

    let current = "";
    for (const p of paras) {
      const candidate = current ? current + "\n\n" + p : p;
      if (candidate.length > chunkSize && current) {
        chunks.push(current.trim());
        current = p;
      } else {
        current = candidate;
      }
    }
    if (current.trim()) chunks.push(current.trim());

    const sep = style === "ghostwriterFeed" ? "=== CHUNK SEPARATOR ===" : "---";
    const joined = chunks.map((c, i) => {
      const header = `CHUNK ${i + 1} of ${chunks.length} | Characters: ${c.length}`;
      return `${"=".repeat(72)}\n${header}\n${"=".repeat(72)}\n\n${c}`;
    });

    return { text: joined.join(`\n\n${sep}\n\n`) };
  }

  private static scoreMessages(messages: Msg[], duplicatesRemoved: number, chunkIndex: number): ChunkReport {
    const nanaLines = messages.filter((m) => m.role === "user" && m.text.trim()).length;
    const assistantLines = messages.filter((m) => m.role === "assistant" && m.text.trim()).length;
    const turns = nanaLines + assistantLines;
    const charCount = messages.reduce((sum, m) => sum + m.text.length, 0);

    const notes: string[] = [];
    let readiness: ChunkReport["readiness"] = "ready";

    if (turns < 4) {
      readiness = "low-signal";
      notes.push("Very few turns in this chunk.");
    }
    if (nanaLines === 0 || assistantLines === 0) {
      readiness = "missing-roles";
      notes.push("Chunk is missing Nana or Assistant lines.");
    }
    if (charCount > 9000 && turns <= 3) {
      readiness = "needs-split";
      notes.push("Large instruction block; consider smaller chunk size.");
    }

    if (notes.length === 0) notes.push("Chunk is ready for processing.");

    return { chunkIndex, charCount, turns, nanaLines, assistantLines, duplicatesRemoved, readiness, notes };
  }

  // =========================
  // (Optional) Your readiness analyzer can stay as-is
  // =========================
  static analyzeReadiness(text: string, speakerNames: { user: string; assistant: string }): ReadinessReport {
    const lines = text.split(/\n+/).filter((l) => l.trim());
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim());

    let userLines = 0;
    let assistantLines = 0;
    let turnCount = 0;
    let lastSpeaker = "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.match(new RegExp(`^${this.escapeReg(speakerNames.user)}:`, "i"))) {
        userLines++;
        if (lastSpeaker !== "user") {
          turnCount++;
          lastSpeaker = "user";
        }
      } else if (trimmed.match(new RegExp(`^${this.escapeReg(speakerNames.assistant)}:`, "i"))) {
        assistantLines++;
        if (lastSpeaker !== "assistant") {
          turnCount++;
          lastSpeaker = "assistant";
        }
      }
    }

    // duplicate rate
    const seen = new Set<string>();
    let dup = 0;
    for (const p of paragraphs) {
      const k = p.toLowerCase().replace(/\s+/g, " ").trim();
      if (seen.has(k)) dup++;
      else seen.add(k);
    }
    const duplicateRate = paragraphs.length ? (dup / paragraphs.length) * 100 : 0;

    // instruction ratio
    let instructionLines = 0;
    for (const p of paragraphs) {
      const t = p.trim();
      if (t.length < 50 && (/^(write|create|make|generate|show|give|tell|explain|list|describe|provide)/i.test(t) || /\?$/.test(t))) {
        instructionLines++;
      }
    }
    const instructionDumpRatio = paragraphs.length ? (instructionLines / paragraphs.length) * 100 : 0;

    const recommendations: string[] = [];
    let status: "ready" | "warning" | "error" = "ready";
    let statusLabel = "✅ Ready for ghostwriting";

    if (userLines === 0 && assistantLines === 0) {
      status = "error";
      statusLabel = "❌ Missing speaker roles";
      recommendations.push('Enable transcript mode or make sure speaker labels exist.');
    } else if (userLines === 0) {
      status = "warning";
      statusLabel = "⚠️ Missing user lines";
      recommendations.push("Check parsing—user messages may be getting swallowed.");
    } else if (assistantLines === 0) {
      status = "warning";
      statusLabel = "⚠️ Missing assistant lines";
      recommendations.push("Check parsing—assistant messages may be getting swallowed.");
    }

    if (turnCount < 3) {
      status = status === "error" ? "error" : "warning";
      recommendations.push("Very short conversation—consider larger chunk or include more turns.");
    }

    if (duplicateRate > 10) {
      status = status === "error" ? "error" : "warning";
      recommendations.push(`High duplicate rate (${duplicateRate.toFixed(1)}%)—enable dedupeWithinChunk.`);
    }

    if (instructionDumpRatio > 30) {
      status = status === "error" ? "error" : "warning";
      recommendations.push(`High instruction ratio (${instructionDumpRatio.toFixed(1)}%)—might need better chunk boundaries.`);
    }

    if (text.length > 50_000) recommendations.push("Large text detected—enable chunking.");

    if (status === "ready" && recommendations.length === 0) recommendations.push("Text is ready to process!");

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
