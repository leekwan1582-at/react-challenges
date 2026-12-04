const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const TurndownService = require('turndown');
const AdmZip = require('adm-zip');
const { XMLParser } = require('fast-xml-parser');
const { PDFParse } = require('pdf-parse');

function parseArgs(argv) {
  let sourcesArg;
  let resultsArg;
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      console.log(
        'Usage: node merge.js [sourcesDir] [resultsDir]\n' +
          '       node merge.js [--sources <dir>] [--results <dir>]\n\n' +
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
const ASSETS_DIR = path.join(RESULTS_DIR, 'assets');
const OUTPUT_FILE = path.join(RESULTS_DIR, 'merged.md');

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
 * Create a GitHub-style markdown anchor slug from a heading string.
 */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Recursively collect paragraphs (<a:p>) from a preserveOrder XML tree.
 */
function extractParagraphsFromXml(nodes, paragraphs = []) {
  if (!Array.isArray(nodes)) return paragraphs;

  for (const node of nodes) {
    if (node['a:p']) {
      const runs = [];
      collectTextRuns(node['a:p'], runs);
      const line = runs.join('').replace(/\s+/g, ' ').trim();
      if (line) {
        paragraphs.push(line);
      }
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

function collectTextRuns(nodes, runs) {
  if (!Array.isArray(nodes)) return;

  for (const node of nodes) {
    if (node['a:t']) {
      for (const child of node['a:t']) {
        if (typeof child['#text'] === 'string') {
          runs.push(child['#text']);
        } else if (typeof child['#text'] === 'number') {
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

async function parseMarkdown(filePath) {
  const content = fs.readFileSync(filePath, 'utf8').trim();
  return { meta: 'Markdown', body: content };
}

async function parseDocx(filePath, fileSlug) {
  let imgCounter = 0;
  const result = await mammoth.convertToHtml(
    { path: filePath },
    {
      convertImage: mammoth.images.imgElement((image) => {
        return image.read().then((buffer) => {
          imgCounter += 1;
          const ext = (image.contentType.split('/')[1] || 'png').replace('jpeg', 'jpg');
          const imgName = `${fileSlug}_img_${imgCounter}.${ext}`;
          fs.writeFileSync(path.join(ASSETS_DIR, imgName), buffer);
          return { src: `assets/${imgName}` };
        });
      }),
    }
  );
  const markdown = turndown.turndown(result.value).trim();
  return { meta: `Word Document (.docx, ${imgCounter} images)`, body: markdown };
}

async function parsePptx(filePath, fileSlug) {
  const zip = new AdmZip(filePath);
  const entries = zip.getEntries();

  const slideEntries = entries
    .map((entry) => {
      const match = entry.entryName.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return match ? { num: Number(match[1]), entry } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.num - b.num);

  const sections = [];

  for (const { num, entry } of slideEntries) {
    const xml = entry.getData().toString('utf8');
    const parsed = xmlParser.parse(xml);
    const paragraphs = extractParagraphsFromXml(parsed);

    let notes = [];
    const slideImages = [];
    const relsPath = `ppt/slides/_rels/slide${num}.xml.rels`;
    const relsEntry = zip.getEntry(relsPath);
    if (relsEntry) {
      const relsXml = relsEntry.getData().toString('utf8');

      // Extract speaker notes
      const notesMatch = relsXml.match(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/);
      if (notesMatch) {
        const notesEntry = zip.getEntry(`ppt/notesSlides/${notesMatch[1]}`);
        if (notesEntry) {
          const notesParsed = xmlParser.parse(notesEntry.getData().toString('utf8'));
          notes = extractParagraphsFromXml(notesParsed).filter((p) => p !== String(num));
        }
      }

      // Extract embedded slide images
      const imgRegex = /Type="[^"]*\/image"[^>]*Target="\.\.\/media\/([^"]+)"|Target="\.\.\/media\/([^"]+)"[^>]*Type="[^"]*\/image"/g;
      let imgMatch;
      let imgIdx = 0;
      while ((imgMatch = imgRegex.exec(relsXml)) !== null) {
        const mediaFile = imgMatch[1] || imgMatch[2];
        const mediaEntry = zip.getEntry(`ppt/media/${mediaFile}`);
        if (mediaEntry) {
          imgIdx += 1;
          const ext = path.extname(mediaFile) || '.png';
          const outName = `${fileSlug}_slide${num}_${imgIdx}${ext}`;
          fs.writeFileSync(path.join(ASSETS_DIR, outName), mediaEntry.getData());
          slideImages.push(`![Slide ${num}](assets/${outName})`);
        }
      }
    }

    const slideLines = [`## Slide ${num}`];
    if (paragraphs.length > 0) {
      slideLines.push('', ...paragraphs.map((p) => `- ${p}`));
    }
    if (slideImages.length > 0) {
      slideLines.push('', ...slideImages);
    }
    if (paragraphs.length === 0 && slideImages.length === 0) {
      slideLines.push('', '_No extractable text or images on this slide._');
    }

    if (notes.length > 0) {
      slideLines.push('', '**Speaker Notes:**', ...notes.map((n) => `> ${n}`));
    }

    sections.push(slideLines.join('\n'));
  }

  return {
    meta: `PowerPoint Presentation (.pptx, ${slideEntries.length} slides)`,
    body: sections.join('\n\n'),
  };
}

async function parsePdf(filePath) {
  const buffer = fs.readFileSync(filePath);
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const pages = Array.isArray(result.pages) ? result.pages : [];

    if (pages.length === 0) {
      const text = (result.text || '').trim();
      return { meta: 'PDF Document (.pdf)', body: text || '_No extractable text._' };
    }

    const pageSections = pages.map((page) => {
      const pageNum = page.num ?? '?';
      const text = (page.text || '').trim();
      return `## Page ${pageNum}\n\n${text || '_No extractable text on this page._'}`;
    });

    return {
      meta: `PDF Document (.pdf, ${pages.length} pages)`,
      body: pageSections.join('\n\n'),
    };
  } finally {
    await parser.destroy();
  }
}

const PARSERS = {
  '.md': parseMarkdown,
  '.txt': parseMarkdown,
  '.docx': parseDocx,
  '.pptx': parsePptx,
  '.pdf': parsePdf,
};

/**
 * Recursively collect supported files under `dir`, returning forward-slash paths relative to `baseDir`.
 */
function collectSourceFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (PARSERS[ext]) {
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
  fs.rmSync(ASSETS_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const files = collectSourceFiles(SOURCES_DIR).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );

  if (files.length === 0) {
    console.log(`No supported files found in ${SOURCES_DIR}.`);
    return;
  }

  const sourcesLabel = path.basename(SOURCES_DIR);
  const toc = ['# Knowledge Base — Merged Sources', '', `Generated: ${new Date().toISOString()}`, '', '## Table of Contents', ''];
  const sections = [];

  for (let i = 0; i < files.length; i++) {
    const relPath = files[i];
    const filePath = path.join(SOURCES_DIR, relPath);
    const ext = path.extname(relPath).toLowerCase();
    const heading = `${i + 1}. ${relPath}`;

    const fileSlug = slugify(relPath.slice(0, -ext.length).replace(/\//g, '-'));

    console.log(`Processing (${i + 1}/${files.length}): ${relPath}...`);
    const { meta, body } = await PARSERS[ext](filePath, fileSlug);

    toc.push(`- [${heading}](#${slugify(heading)}) — *${meta}*`);
    sections.push(
      `---\n\n# ${heading}\n\n> **Source:** \`${sourcesLabel}/${relPath}\`  \n> **Format:** ${meta}\n\n${body}`
    );
  }

  const output = `${toc.join('\n')}\n\n${sections.join('\n\n')}\n`;
  fs.writeFileSync(OUTPUT_FILE, output, 'utf8');
  console.log(`\nMerged ${files.length} files into ${OUTPUT_FILE} (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB).`);
}

main().catch((err) => {
  console.error('Merge failed:', err);
  process.exit(1);
});
