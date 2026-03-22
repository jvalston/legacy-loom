import React from 'react';

interface Props {
  text: string;
}

type Block =
  | { type: 'heading'; text: string }
  | { type: 'divider'; label: string }
  | { type: 'paragraph'; text: string }
  | { type: 'dialogue'; speaker: string; text: string };

function parse(raw: string): Block[] {
  const lines = raw.split('\n');
  const blocks: Block[] = [];
  let sectionCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Heading: ## or ### prefix
    if (/^#{1,3}\s+/.test(line)) {
      blocks.push({ type: 'heading', text: line.replace(/^#{1,3}\s+/, '') });
      continue;
    }

    // Divider: --- or *** line
    if (/^[-*]{3,}$/.test(line)) {
      sectionCount++;
      blocks.push({ type: 'divider', label: `Section ${sectionCount}` });
      continue;
    }

    // Dialogue: "Speaker: text" where speaker is 1-3 words
    const dialogueMatch = line.match(/^([A-Z][a-zA-Z\s]{0,25}):\s+(.+)$/);
    if (dialogueMatch && dialogueMatch[1].split(' ').length <= 3) {
      blocks.push({ type: 'dialogue', speaker: dialogueMatch[1], text: dialogueMatch[2] });
      continue;
    }

    // Accumulate paragraph — merge adjacent non-special lines
    let para = line;
    while (
      i + 1 < lines.length &&
      lines[i + 1].trim() &&
      !/^#{1,3}\s+/.test(lines[i + 1].trim()) &&
      !/^[-*]{3,}$/.test(lines[i + 1].trim()) &&
      !/^([A-Z][a-zA-Z\s]{0,25}):\s+/.test(lines[i + 1].trim())
    ) {
      i++;
      para += ' ' + lines[i].trim();
    }
    blocks.push({ type: 'paragraph', text: para });
  }

  return blocks;
}

export function ReadingView({ text }: Props) {
  if (!text) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-400 text-sm italic">
        No text to display yet.
      </div>
    );
  }

  const blocks = parse(text);

  return (
    <div className="bg-white dark:bg-slate-950 rounded-lg px-8 py-12 min-h-[500px]">
      <div className="max-w-[720px] mx-auto space-y-0">
        {blocks.map((block, i) => {
          if (block.type === 'heading') {
            return (
              <h2
                key={i}
                className="font-serif text-xl font-bold text-slate-800 dark:text-slate-100 mt-10 mb-4 first:mt-0"
              >
                {block.text}
              </h2>
            );
          }

          if (block.type === 'divider') {
            return (
              <div key={i} className="flex items-center gap-4 my-10">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                <span className="text-xs tracking-widest uppercase text-slate-400 dark:text-slate-500 font-sans">
                  {block.label}
                </span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
              </div>
            );
          }

          if (block.type === 'dialogue') {
            return (
              <p
                key={i}
                className="font-serif text-base leading-[1.75] text-slate-700 dark:text-slate-300 mb-4"
              >
                <span className="font-bold text-slate-900 dark:text-slate-100 not-italic">
                  {block.speaker}:
                </span>{' '}
                {block.text}
              </p>
            );
          }

          // paragraph
          return (
            <p
              key={i}
              className="font-serif text-base leading-[1.75] text-slate-700 dark:text-slate-300 mb-5 indent-8 first:indent-0"
            >
              {block.text}
            </p>
          );
        })}
      </div>
    </div>
  );
}
