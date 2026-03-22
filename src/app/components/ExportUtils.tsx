import { Document, Paragraph, TextRun, HeadingLevel, Packer } from 'docx';
import jsPDF from 'jspdf';
import { save } from '@tauri-apps/plugin-dialog';
import { writeTextFile, writeFile } from '@tauri-apps/plugin-fs';

// ── Save helper ───────────────────────────────────────────────────────────────

async function saveText(content: string, defaultName: string, ext: string, mime: string) {
  const filePath = await save({
    defaultPath: defaultName,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (!filePath) return; // user cancelled
  await writeTextFile(filePath, content);
}

async function saveBytes(bytes: Uint8Array, defaultName: string, ext: string) {
  const filePath = await save({
    defaultPath: defaultName,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (!filePath) return;
  await writeFile(filePath, bytes);
}

// ── ExportUtils ───────────────────────────────────────────────────────────────

export class ExportUtils {

  static async downloadAsText(content: string, filename = 'manuscript.txt') {
    await saveText(content, filename, 'txt', 'text/plain');
  }

  static async downloadAsMarkdown(content: string, filename = 'manuscript.md') {
    const md = content
      .split('\n')
      .map(line => (line.trim() === '---' ? '\n---\n' : line))
      .join('\n');
    await saveText(md, filename, 'md', 'text/markdown');
  }

  static async downloadAsHtml(content: string, title = 'Document', filename = 'manuscript.html') {
    const escape = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let sectionCount = 0;
    const lines = content.split('\n');
    const bodyParts: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (/^#{1,3}\s+/.test(line)) {
        bodyParts.push(`<h2>${escape(line.replace(/^#{1,3}\s+/, ''))}</h2>`);
        continue;
      }
      if (/^[-*]{3,}$/.test(line)) {
        sectionCount++;
        bodyParts.push(`<hr><p class="section-label">Section ${sectionCount}</p>`);
        continue;
      }
      const dlg = line.match(/^([A-Z][a-zA-Z\s]{0,25}):\s+(.+)$/);
      if (dlg && dlg[1].split(' ').length <= 3) {
        bodyParts.push(`<p><strong>${escape(dlg[1])}:</strong> ${escape(dlg[2])}</p>`);
        continue;
      }
      let para = line;
      while (
        i + 1 < lines.length &&
        lines[i + 1].trim() &&
        !/^#{1,3}\s+/.test(lines[i + 1].trim()) &&
        !/^[-*]{3,}$/.test(lines[i + 1].trim())
      ) { i++; para += ' ' + lines[i].trim(); }
      bodyParts.push(`<p>${escape(para)}</p>`);
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(title)}</title>
<style>
  body { font-family: Georgia, serif; max-width: 720px; margin: 60px auto; padding: 0 24px; line-height: 1.75; color: #1a1a1a; background: #fff; }
  h1 { font-size: 1.5rem; font-weight: bold; margin-bottom: 2rem; }
  h2 { font-size: 1.25rem; font-weight: bold; margin: 2.5rem 0 1rem; }
  p { margin: 0 0 1.25rem; }
  hr { border: none; border-top: 1px solid #ddd; margin: 3rem 0 1rem; }
  .section-label { text-align: center; font-size: 0.75rem; letter-spacing: 0.15em; text-transform: uppercase; color: #999; margin: 0 0 2.5rem; }
</style>
</head>
<body>
<h1>${escape(title)}</h1>
${bodyParts.join('\n')}
</body>
</html>`;

    await saveText(html, filename, 'html', 'text/html');
  }

  static async downloadAsPdf(content: string, filename = 'manuscript.pdf') {
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const margin = 60;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const maxLineWidth = pageWidth - margin * 2;
    const lineHeight = 16;
    const fontSize = 11;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);

    let y = margin;
    for (const para of content.split('\n')) {
      if (!para.trim()) { y += lineHeight * 0.6; continue; }

      if (para.startsWith('---') || para.startsWith('##')) {
        const headerText = para.replace(/^[#-]+\s*/, '');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        y += lineHeight * 0.5;
        if (y + lineHeight > pageHeight - margin) { doc.addPage(); y = margin; }
        doc.text(headerText, margin, y);
        y += lineHeight * 1.4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(fontSize);
        continue;
      }

      const lines = doc.splitTextToSize(para, maxLineWidth);
      for (const line of lines) {
        if (y + lineHeight > pageHeight - margin) { doc.addPage(); y = margin; }
        doc.text(line, margin, y);
        y += lineHeight;
      }
      y += lineHeight * 0.4;
    }

    const bytes = doc.output('arraybuffer');
    await saveBytes(new Uint8Array(bytes), filename, 'pdf');
  }

  static async downloadAsDocx(content: string, filename = 'manuscript.docx') {
    const paragraphs = content.split('\n').filter(p => p.trim());
    const docParagraphs: Paragraph[] = [];

    for (const text of paragraphs) {
      if (text.startsWith('---') || text.startsWith('###') || text.startsWith('##')) {
        docParagraphs.push(new Paragraph({
          text: text.replace(/^[#-]+\s*/, ''),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 400, after: 200 },
        }));
      } else if (text.includes(':') && text.split(':')[0].split(' ').length <= 2) {
        const [speaker, ...rest] = text.split(':');
        docParagraphs.push(new Paragraph({
          children: [
            new TextRun({ text: speaker + ': ', bold: true }),
            new TextRun({ text: rest.join(':').trim() }),
          ],
          spacing: { before: 200, after: 200 },
        }));
      } else {
        docParagraphs.push(new Paragraph({
          text,
          spacing: { before: 200, after: 200 },
        }));
      }
    }

    const wordDoc = new Document({
      sections: [{ properties: {}, children: docParagraphs }],
    });

    const blob = await Packer.toBlob(wordDoc);
    const buffer = await blob.arrayBuffer();
    await saveBytes(new Uint8Array(buffer), filename, 'docx');
  }

  // ── Utility (non-download) ─────────────────────────────────────────────────

  static parseMarkdownToPlain(markdown: string): string {
    return markdown
      .replace(/^#{1,6}\s+(.+)$/gm, '$1')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/_(.+?)_/g, '$1')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/`{3}[\s\S]*?`{3}/g, '')
      .replace(/`(.+?)`/g, '$1')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/\[(.+?)\]\(.+?\)/g, '$1')
      .replace(/!\[.*?\]\(.+?\)/g, '')
      .replace(/^[-*_]{3,}$/gm, '---')
      .replace(/^\s*>\s+/gm, '')
      .trim();
  }
}
