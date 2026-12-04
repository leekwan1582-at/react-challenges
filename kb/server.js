const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT) || 3456;
const KB_ROOT = __dirname;
const PUBLIC_HTML = path.join(__dirname, 'public', 'index.html');

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function handleBrowse(reqUrl, res) {
  const rawDir = reqUrl.searchParams.get('dir') || KB_ROOT;
  const targetDir = path.resolve(KB_ROOT, rawDir);

  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    return sendJson(res, 400, { error: `Directory not found: ${targetDir}` });
  }

  const parentDir = path.dirname(targetDir);
  let entries = [];
  try {
    entries = fs
      .readdirSync(targetDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
      .map((d) => ({
        name: d.name,
        path: path.join(targetDir, d.name),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  } catch (err) {
    return sendJson(res, 403, { error: `Cannot read directory: ${err.message}` });
  }

  return sendJson(res, 200, {
    current: targetDir,
    parent: parentDir !== targetDir ? parentDir : null,
    directories: entries,
  });
}

function handleCreateDir(req, res) {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    try {
      const { dir } = JSON.parse(body || '{}');
      if (!dir) return sendJson(res, 400, { error: 'Missing "dir" parameter.' });
      const targetDir = path.resolve(KB_ROOT, dir);
      fs.mkdirSync(targetDir, { recursive: true });
      return sendJson(res, 200, { created: targetDir });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  });
}

function handleMergeSse(reqUrl, res) {
  const sourcesParam = reqUrl.searchParams.get('sources') || 'sources';
  const resultsParam = reqUrl.searchParams.get('results') || 'results';
  const format = reqUrl.searchParams.get('format') === 'pdf' ? 'pdf' : 'markdown';

  const sourcesDir = path.resolve(KB_ROOT, sourcesParam);
  const resultsDir = path.resolve(KB_ROOT, resultsParam);
  const scriptFile = format === 'pdf' ? 'merge_pdf.js' : 'merge.js';
  const scriptPath = path.join(KB_ROOT, scriptFile);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });

  const emit = (event, payload) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  if (!fs.existsSync(sourcesDir) || !fs.statSync(sourcesDir).isDirectory()) {
    emit('failed', { error: `Source folder does not exist: ${sourcesDir}` });
    return res.end();
  }

  emit('status', {
    message: `Starting ${format.toUpperCase()} merge...`,
    sourcesDir,
    resultsDir,
  });

  const child = spawn(process.execPath, [scriptPath, '--sources', sourcesDir, '--results', resultsDir], {
    cwd: KB_ROOT,
  });

  let stdoutBuf = '';
  let lastSummary = '';

  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const progressMatch = trimmed.match(/^Processing \((\d+)\/(\d+)\):\s*(.+?)\.\.\.$/);
    if (progressMatch) {
      emit('progress', {
        current: Number(progressMatch[1]),
        total: Number(progressMatch[2]),
        file: progressMatch[3],
        message: trimmed,
      });
      return;
    }

    if (trimmed.startsWith('Merged ')) {
      lastSummary = trimmed;
    }

    emit('log', { message: trimmed });
  };

  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString('utf8');
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || '';
    lines.forEach(processLine);
  });

  let stderrBuf = '';
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    stderrBuf += text;
    text
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .forEach((l) => emit('log', { message: l, level: 'error' }));
  });

  child.on('close', (code) => {
    if (stdoutBuf.trim()) processLine(stdoutBuf);

    if (code === 0) {
      const outputFile = path.join(resultsDir, format === 'pdf' ? 'merged.pdf' : 'merged.md');
      emit('done', {
        message: lastSummary || `Output generated successfully at ${outputFile}`,
        outputFile,
        format,
      });
    } else {
      emit('failed', {
        error: stderrBuf.trim() || `Merge process exited with code ${code}`,
      });
    }
    res.end();
  });

  reqUrl &&
    res.on('close', () => {
      if (!child.killed) {
        child.kill();
      }
    });
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'GET' && reqUrl.pathname === '/') {
    const html = fs.readFileSync(PUBLIC_HTML, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/defaults') {
    return sendJson(res, 200, {
      root: KB_ROOT,
      sources: path.join(KB_ROOT, 'sources'),
      results: path.join(KB_ROOT, 'results'),
    });
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/browse') {
    return handleBrowse(reqUrl, res);
  }

  if (req.method === 'POST' && reqUrl.pathname === '/api/mkdir') {
    return handleCreateDir(req, res);
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/merge') {
    return handleMergeSse(reqUrl, res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`KB Merger UI running at http://localhost:${PORT}`);
});
