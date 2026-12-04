# Knowledge Base Merger (`kb`)

A Node.js tool and local web UI that recursively merges `.pdf`, `.pptx`, `.docx`, `.md`, and `.txt` files from a source folder into a single **Markdown** (`merged.md`) or **PDF** (`merged.pdf`) document.

## Features

- **Recursive scanning**: Walks the source folder and all subdirectories in natural sort order.
- **Multi-format support**:
  - **PDF (`.pdf`)**: Extracts page-by-page text for Markdown, or copies original pages directly for PDF output.
  - **PowerPoint (`.pptx`)**: Extracts slide text, speaker notes, and embedded slide images.
  - **Word (`.docx`)**: Converts headings, lists, code, and tables, and extracts/embeds images.
  - **Markdown / Text (`.md`, `.txt`)**: Included directly with formatting.
- **Two output modes**:
  - **Markdown (`merged.md`)**: Generates a Table of Contents, section headers, and an `assets/` folder for extracted images.
  - **PDF (`merged.pdf`)**: Generates a Table of Contents page followed by all merged documents in a single PDF.
- **Local Web UI**: Folder browser modal (with subfolder creation), format radio selector, live progress bar via Server-Sent Events (SSE), and completion status banner.

## Project Structure

```text
kb/
├── merge.js          # CLI script to merge sources into results/merged.md
├── merge_pdf.js      # CLI script to merge sources into results/merged.pdf
├── server.js         # Local HTTP + SSE server for the web UI
├── public/
│   └── index.html    # Web UI
├── sources/          # Default input folder
├── results/          # Default output folder (created automatically)
└── package.json
```

## Installation

```bash
npm install
```

## Usage

### 1. Web UI (Recommended)

Start the local server:

```bash
npm run ui
```

Open `http://localhost:3456` in your browser (override the port with `PORT=4000 npm run ui`), select your source and destination folders, choose **Markdown (.md)** or **PDF (.pdf)**, and click **Merge Files**.

### 2. CLI — Merge to Markdown

```bash
npm run merge
```

With custom folders:

```bash
node merge.js <sourcesDir> <resultsDir>
# or
node merge.js --sources path/to/sources --results path/to/results
```

### 3. CLI — Merge to PDF

```bash
npm run merge:pdf
```

With custom folders:

```bash
node merge_pdf.js <sourcesDir> <resultsDir>
# or
node merge_pdf.js --sources path/to/sources --results path/to/results
```

> **Note:** Both scripts automatically create the destination folder if it does not exist.
