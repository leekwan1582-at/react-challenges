const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const TurndownService = require('turndown');
const AdmZip = require('adm-zip');
const { XMLParser } = require('fast-xml-parser');
const { PDFDocument } = require('pdf-lib');
const PDFKitDocument = require('pdfkit');

function parseArgs(argv) {
  let sourcesArg;
  let resultsArg;
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      console.log(
        'Usage: node merge_pdf.js [sourcesDir] [resultsDir]\n' +
          '       node merge_pdf.js [--sources <dir>] [--results <dir>]\n\n' +
          'Defaults: sourcesDir = sources, resultsDir = results'
      );
      process.exit(0);
    } else if (arg === '-s' || arg === '--sources') {
      sourcesArg = argv[++i];
    } else if (arg.startsWith('--sources=')) {
      sourcesArg = arg.slice('--sources='.length);
    } else if (arg === '-r' || arg === '--results') {
      resultsArg = argv[++i];
    } else if (arg.startsWith('--results=')) {
      resultsArg = arg.slice('--results='.length);
    } else {
      positional.push(arg);
    }
  }

  const sourcesDir = path.resolve(process.cwd(), sourcesArg || positional[0] || path.join(__dirname, 'sources'));
  const resultsDir = path.resolve(process.cwd(), resultsArg || positional[1] || path.join(__dirname, 'results'));
  return { sourcesDir, resultsDir };
}

const { sourcesDir: SOURCES_DIR, resultsDir: RESULTS_DIR } = parseArgs(process.argv.slice(2));
const OUTPUT_FILE = path.join(RESULTS_DIR, 'merged.pdf');

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
});

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  trimValues: false,
});

/**
 * Normalize Unicode characters that standard PDFKit WinAnsi fonts cannot render.
 */
function sanitizeText(str) {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF\u25AA]/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ');
}

function renderPdfKitBuffer(drawFn, docOptions = { size: 'A4', margin: 50 }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFKitDocument(docOptions);
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      drawFn(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function renderMarkdownLinesToPdf(title, subtitle, markdownText, imageMap = new Map()) {
  return renderPdfKitBuffer((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#111111').text(sanitizeText(title));
    if (subtitle) {
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(9).fillColor('#555555').text(sanitizeText(subtitle));
    }
    doc.moveDown(0.5);
    doc
      .moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.width - doc.page.margins.right, doc.y)
      .strokeColor('#cccccc')
      .stroke();
    doc.moveDown(0.75);

    const lines = markdownText.split(/\r?\n/);
    let inCodeBlock = false;

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();

      if (line.startsWith('```')) {
        inCodeBlock = !inCodeBlock;
        doc.moveDown(0.25);
        continue;
      }

      if (inCodeBlock) {
        doc.font('Courier').fontSize(9).fillColor('#222222').text(sanitizeText(line), { indent: 12 });
        continue;
      }

      const imgTokenMatch = line.match(/!\[[^\]]*\]\((__IMG_\d+__)\)/);
      if (imgTokenMatch) {
        const imgBuf = imageMap.get(imgTokenMatch[1]);
        if (imgBuf) {
          const maxWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
          if (doc.y > doc.page.height - doc.page.margins.bottom - 180) {
            doc.addPage();
          }
          try {
            doc.moveDown(0.3);
            doc.image(imgBuf, { fit: [maxWidth, 320], align: 'center' });
            doc.moveDown(0.4);
          } catch {
            // Skip unsupported image formats
          }
        }
        continue;
      }

      if (!line.trim()) {
        doc.moveDown(0.35);
        continue;
      }

      const h1 = line.match(/^#\s+(.+)/);
      const h2 = line.match(/^##\s+(.+)/);
      const h3 = line.match(/^###\s+(.+)/);
      const h4 = line.match(/^#{4,6}\s+(.+)/);

      if (h1) {
        doc.moveDown(0.5);
        doc.font('Helvetica-Bold').fontSize(14).fillColor('#111111').text(sanitizeText(h1[1]));
        doc.moveDown(0.2);
      } else if (h2) {
        doc.moveDown(0.4);
        doc.font('Helvetica-Bold').fontSize(12).fillColor('#1a1a1a').text(sanitizeText(h2[1]));
        doc.moveDown(0.15);
      } else if (h3) {
        doc.moveDown(0.3);
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#222222').text(sanitizeText(h3[1]));
        doc.moveDown(0.1);
      } else if (h4) {
        doc.moveDown(0.2);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#333333').text(sanitizeText(h4[1]));
      } else {
        const clean = line
          .replace(/\*\*(.+?)\*\*/g, '$1')
          .replace(/__(.+?)__/g, '$1')
          .replace(/`([^`]+)`/g, '$1')
          .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
        doc.font('Helvetica').fontSize(10).fillColor('#222222').text(sanitizeText(clean), {
          lineGap: 2,
        });
      }
    }
  });
}

function collectTextRuns(nodes, runs) {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (node['a:t']) {
      for (const child of node['a:t']) {
        if (typeof child['#text'] === 'string' || typeof child['#text'] === 'number') {
          runs.push(String(child['#text']));
        }
      }
    } else if (node['a:br']) {
      runs.push('\n');
    } else if (node['a:tab']) {
      runs.push('\t');
    } else {
      for (const key of Object.keys(node)) {
        if (key !== ':@' && Array.isArray(node[key])) {
          collectTextRuns(node[key], runs);
        }
      }
    }
  }
}

function extractParagraphsFromXml(nodes, paragraphs = []) {
  if (!Array.isArray(nodes)) return paragraphs;
  for (const node of nodes) {
    if (node['a:p']) {
      const runs = [];
      collectTextRuns(node['a:p'], runs);
      const line = runs.join('').replace(/\s+/g, ' ').trim();
      if (line) paragraphs.push(line);
    } else {
      for (const key of Object.keys(node)) {
        if (key !== ':@' && Array.isArray(node[key])) {
          extractParagraphsFromXml(node[key], paragraphs);
        }
      }
    }
  }
  return paragraphs;
}

async function appendPdfBuffer(mergedPdf, buffer) {
  const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pages = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
  for (const page of pages) {
    mergedPdf.addPage(page);
  }
  return pages.length;
}

async function appendTextFile(mergedPdf, filePath, relPath) {
  const content = fs.readFileSync(filePath, 'utf8').trim();
  const buf = await renderMarkdownLinesToPdf(relPath, 'Source: Markdown / Text', content);
  return appendPdfBuffer(mergedPdf, buf);
}

async function appendDocxFile(mergedPdf, filePath, relPath) {
  let imgCounter = 0;
  const imageMap = new Map();

  const result = await mammoth.convertToHtml(
    { path: filePath },
    {
      convertImage: mammoth.images.imgElement((image) => {
        return image.read().then((buffer) => {
          const token = `__IMG_${imgCounter++}__`;
          imageMap.set(token, buffer);
          return { src: token };
        });
      }),
    }
  );

  const markdown = turndown.turndown(result.value).trim();
  const buf = await renderMarkdownLinesToPdf(relPath, `Source: Word Document (${imgCounter} images)`, markdown, imageMap);
  return appendPdfBuffer(mergedPdf, buf);
}

async function appendPptxFile(mergedPdf, filePath, relPath) {
  const zip = new AdmZip(filePath);
  const slideEntries = zip
    .getEntries()
    .map((entry) => {
      const match = entry.entryName.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return match ? { num: Number(match[1]), entry } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.num - b.num);

  let totalPages = 0;

  for (const { num, entry } of slideEntries) {
    const parsed = xmlParser.parse(entry.getData().toString('utf8'));
    const paragraphs = extractParagraphsFromXml(parsed);

    let notes = [];
    const slideImages = [];
    const relsEntry = zip.getEntry(`ppt/slides/_rels/slide${num}.xml.rels`);

    if (relsEntry) {
      const relsXml = relsEntry.getData().toString('utf8');
      const notesMatch = relsXml.match(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/);
      if (notesMatch) {
        const notesEntry = zip.getEntry(`ppt/notesSlides/${notesMatch[1]}`);
        if (notesEntry) {
          const notesParsed = xmlParser.parse(notesEntry.getData().toString('utf8'));
          notes = extractParagraphsFromXml(notesParsed).filter((p) => p !== String(num));
        }
      }

      const imgRegex = /Type="[^"]*\/image"[^>]*Target="\.\.\/media\/([^"]+)"|Target="\.\.\/media\/([^"]+)"[^>]*Type="[^"]*\/image"/g;
      let imgMatch;
      while ((imgMatch = imgRegex.exec(relsXml)) !== null) {
        const mediaFile = imgMatch[1] || imgMatch[2];
        const mediaEntry = zip.getEntry(`ppt/media/${mediaFile}`);
        if (mediaEntry) {
          slideImages.push({ ext: path.extname(mediaFile).toLowerCase(), data: mediaEntry.getData() });
        }
      }
    }

    // If the slide is a full-bleed image slide with no XML text, embed the image directly onto a widescreen PDF page
    if (paragraphs.length === 0 && slideImages.length > 0) {
      for (const img of slideImages) {
        let embedded;
        if (img.ext === '.png') {
          embedded = await mergedPdf.embedPng(img.data);
        } else if (img.ext === '.jpg' || img.ext === '.jpeg') {
          embedded = await mergedPdf.embedJpg(img.data);
        }
        if (embedded) {
          const page = mergedPdf.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
          totalPages += 1;
        }
      }
    } else {
      const mdLines = [`## Slide ${num}`];
      if (paragraphs.length > 0) {
        mdLines.push('', ...paragraphs.map((p) => `- ${p}`));
      }
      if (notes.length > 0) {
        mdLines.push('', '### Speaker Notes', ...notes.map((n) => n));
      }
      const buf = await renderMarkdownLinesToPdf(`${relPath} — Slide ${num}`, 'Source: PowerPoint Presentation', mdLines.join('\n'));
      totalPages += await appendPdfBuffer(mergedPdf, buf);
    }
  }

  return totalPages;
}

async function appendPdfFile(mergedPdf, filePath) {
  const bytes = fs.readFileSync(filePath);
  return appendPdfBuffer(mergedPdf, bytes);
}

const HANDLERS = {
  '.md': appendTextFile,
  '.txt': appendTextFile,
  '.docx': appendDocxFile,
  '.pptx': appendPptxFile,
  '.pdf': appendPdfFile,
};

function collectSourceFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (HANDLERS[ext]) {
        const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');
        results.push(relPath);
      }
    }
  }
  return results;
}

async function main() {
  if (!fs.existsSync(SOURCES_DIR)) {
    throw new Error(`Sources directory not found: ${SOURCES_DIR}`);
  }

  fs.mkdirSync(RESULTS_DIR, { recursive: true });

  const files = collectSourceFiles(SOURCES_DIR).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );

  if (files.length === 0) {
    console.log(`No supported files found in ${SOURCES_DIR}.`);
    return;
  }

  const finalPdf = await PDFDocument.create();
  const tocEntries = [];
  let runningPage = 1;

  for (let i = 0; i < files.length; i++) {
    const relPath = files[i];
    const filePath = path.join(SOURCES_DIR, relPath);
    const ext = path.extname(relPath).toLowerCase();

    console.log(`Processing (${i + 1}/${files.length}): ${relPath}...`);
    const addedPages = await HANDLERS[ext](finalPdf, filePath, relPath);
    tocEntries.push({
      index: i + 1,
      relPath,
      pages: addedPages,
      startPage: runningPage,
    });
    runningPage += addedPages;
  }

  // Generate Cover + Table of Contents page(s)
  const tocPdfBuf = await renderPdfKitBuffer((doc) => {
    doc.font('Helvetica-Bold').fontSize(20).fillColor('#111111').text('Knowledge Base — Merged Sources');
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(10).fillColor('#555555').text(`Generated: ${new Date().toISOString()}`);
    doc.moveDown(1);
    doc.font('Helvetica-Bold').fontSize(14).fillColor('#111111').text('Table of Contents');
    doc.moveDown(0.5);

    for (const entry of tocEntries) {
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#222222')
        .text(`${entry.index}. ${sanitizeText(entry.relPath)}`, { continued: true });
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#555555')
        .text(`  (${entry.pages} ${entry.pages === 1 ? 'page' : 'pages'})`);
      doc.moveDown(0.3);
    }
  });

  // Insert TOC page(s) at the beginning without re-copying all content pages
  const tocDoc = await PDFDocument.load(tocPdfBuf);
  const tocPages = await finalPdf.copyPages(tocDoc, tocDoc.getPageIndices());
  for (let i = 0; i < tocPages.length; i++) {
    finalPdf.insertPage(i, tocPages[i]);
  }

  const pdfBytes = await finalPdf.save({ useObjectStreams: false });
  fs.writeFileSync(OUTPUT_FILE, pdfBytes);
  console.log(
    `\nMerged ${files.length} files (${finalPdf.getPageCount()} total pages) into ${OUTPUT_FILE} (${(pdfBytes.length / (1024 * 1024)).toFixed(2)} MB).`
  );
}

main().catch((err) => {
  console.error('PDF merge failed:', err);
  process.exit(1);
});
