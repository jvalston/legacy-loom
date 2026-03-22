# ✦ Legacy Loom

**A local-first archival tool for weaving raw text into readable records.**

Legacy Loom cleans, structures, and archives conversations, transcripts, manuscripts, and notes — turning raw AI chat exports and documents into polished, readable output you actually own.

---

## What it does

- **Cleans ChatGPT exports** — paste or upload JSON/TXT exports, strip timestamps, metadata, and labels
- **Multiple output modes** — Continuous Prose, Dialogue, Sections, Ghostwriter Feed, Transcript
- **PDF, DOCX, TXT, Markdown export** — take your cleaned text in any format
- **Reading Mode** — renders processed output as a book-style page
- **Library** — save, tag, search, and filter your processed documents locally
- **Local-first** — everything stays on your machine, no accounts, no cloud

---

## Tech stack

| Layer     | Tech                              |
| --------- | --------------------------------- |
| UI        | React + TypeScript + Tailwind CSS |
| Desktop   | Tauri v2 (Rust)                   |
| Components| shadcn/ui + Radix UI              |
| Export    | jsPDF, docx, file-saver           |
| Local API | Node.js + Express (port 3741)     |

---

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Rust](https://rustup.rs/) (for desktop build)

### Install

```bash
git clone https://github.com/jvalston/legacy-loom.git
cd legacy-loom
npm install
```

### Run in browser

```bash
npm run dev
```

### Run as desktop app

```bash
npx tauri dev
```

### Build installer

```bash
npx tauri build
```

---

## Local API (optional)

Legacy Loom includes a lightweight text-processing API for local agent integrations.

```bash
cd api
npm install
node server.js
```

Runs on `http://127.0.0.1:3741`

| Method | Path       | Description                  |
| ------ | ---------- | ---------------------------- |
| GET    | `/health`  | Status check                 |
| GET    | `/modes`   | Available processing options |
| POST   | `/process` | Clean and format text        |

**Example:**

```bash
curl -X POST http://localhost:3741/process \
  -H "Content-Type: application/json" \
  -d '{"text": "raw transcript here", "options": {"removeTimestamps": true}}'
```

---

## Attributions

- UI components from [shadcn/ui](https://ui.shadcn.com/) — MIT License
- Icons from [Lucide](https://lucide.dev/) — ISC License
- Photos from [Unsplash](https://unsplash.com) — Unsplash License

---

## License

[MIT](./LICENSE)
