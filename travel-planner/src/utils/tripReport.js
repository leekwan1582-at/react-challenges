import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ExternalHyperlink
} from 'docx';

export function buildBaiduMapUrl(loc) {
  if (!loc.bd09_lat || !loc.bd09_lng) return null;
  const title = encodeURIComponent(loc.name || 'Location');
  const content = encodeURIComponent(loc.address || loc.name || '');
  return `https://api.map.baidu.com/marker?location=${loc.bd09_lat},${loc.bd09_lng}&title=${title}&content=${content}&output=html&src=webapp.travel-planner`;
}

export function buildBaiduPlaceUrl(query, region = '') {
  if (!query) return null;
  const base = 'http://api.map.baidu.com/place/search';
  const params = new URLSearchParams({
    query,
    region: region || '',
    output: 'html',
    src: 'webapp.baidu.openAPIdemo'
  });
  return `${base}?${params.toString()}`;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeFilename(name) {
  return (name || 'trip-report').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '_');
}

function groupLocationsByDate(locations = []) {
  const sorted = [...locations].sort((a, b) => {
    const dateA = a.visit_date || '';
    const dateB = b.visit_date || '';
    if (dateA && !dateB) return -1;
    if (!dateA && dateB) return 1;
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const orderA = Number(a.sort_order ?? 0);
    const orderB = Number(b.sort_order ?? 0);
    if (orderA !== orderB) return orderA - orderB;
    return Number(a.id ?? 0) - Number(b.id ?? 0);
  });

  const groups = [];
  const map = new Map();
  sorted.forEach((loc) => {
    const key = loc.visit_date || 'Unscheduled';
    if (!map.has(key)) {
      const entry = { date: key, items: [] };
      map.set(key, entry);
      groups.push(entry);
    }
    map.get(key).items.push(loc);
  });
  return groups;
}

function generateMarkdown(tripTitle, tripDesc, locations) {
  const groups = groupLocationsByDate(locations);
  const lines = [`# ${tripTitle}`, ''];
  if (tripDesc) {
    lines.push(tripDesc, '');
  }
  lines.push(`**Total Destinations:** ${locations.length}`, '');

  groups.forEach((group) => {
    lines.push(`## ${group.date}`, '');
    group.items.forEach((loc, idx) => {
      const baiduUrl = buildBaiduMapUrl(loc);
      const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address, loc.region || '');
      lines.push(`### ${idx + 1}. ${loc.name}`);
      if (loc.address) lines.push(`- **Address:** ${loc.address}`);
      if (loc.description) lines.push(`- **Description:** ${loc.description}`);
      if (loc.lat && loc.lng) lines.push(`- **WGS-84:** ${loc.lat}, ${loc.lng}`);
      if (loc.gcj02_lat && loc.gcj02_lng) lines.push(`- **GCJ-02:** ${loc.gcj02_lat}, ${loc.gcj02_lng}`);
      if (loc.bd09_lat && loc.bd09_lng) lines.push(`- **BD-09:** ${loc.bd09_lat}, ${loc.bd09_lng}`);
      if (baiduUrl) lines.push(`- **Baidu Map:** [Open in Baidu Map](${baiduUrl})`);
      if (baiduPlaceUrl) lines.push(`- **Baidu Search:** [Search in Baidu Map](${baiduPlaceUrl})`);
      lines.push('');
    });
  });

  return lines.join('\n');
}

function generateHtml(tripTitle, tripDesc, locations) {
  const groups = groupLocationsByDate(locations);
  const sections = groups
    .map((group) => {
      const rows = group.items
        .map((loc, idx) => {
          const baiduUrl = buildBaiduMapUrl(loc);
          const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address, loc.region || '');
          return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(loc.name)}</strong><br/><small>${escapeHtml(loc.address || '')}</small></td>
          <td>${loc.lat && loc.lng ? `${escapeHtml(loc.lat)}, ${escapeHtml(loc.lng)}` : '-'}</td>
          <td>${loc.gcj02_lat && loc.gcj02_lng ? `${escapeHtml(loc.gcj02_lat)}, ${escapeHtml(loc.gcj02_lng)}` : '-'}</td>
          <td>${loc.bd09_lat && loc.bd09_lng ? `${escapeHtml(loc.bd09_lat)}, ${escapeHtml(loc.bd09_lng)}` : '-'}</td>
          <td>${baiduUrl ? `<a href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>` : '-'}</td>
          <td>${baiduPlaceUrl ? `<a href="${escapeHtml(baiduPlaceUrl)}" target="_blank" rel="noopener">Baidu Search</a>` : '-'}</td>
        </tr>${
            loc.description
              ? `\n        <tr><td></td><td colspan="6">${escapeHtml(loc.description)}</td></tr>`
              : ''
          }`;
        })
        .join('\n');

      return `
  <h2>${escapeHtml(group.date)}</h2>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Destination</th>
        <th>WGS-84</th>
        <th>GCJ-02</th>
        <th>BD-09</th>
        <th>Baidu Map</th>
        <th>Baidu Search</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(tripTitle)} - Trip Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #212529; }
    h1 { margin-bottom: 0.25rem; }
    h2 { margin-top: 2rem; margin-bottom: 0.5rem; border-bottom: 2px solid #dee2e6; padding-bottom: 0.25rem; }
    p.desc { color: #6c757d; margin-top: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.75rem; font-size: 0.9rem; }
    th, td { border: 1px solid #dee2e6; padding: 0.6rem 0.75rem; text-align: left; vertical-align: top; }
    th { background: #f8f9fa; }
    a { color: #0d6efd; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>${escapeHtml(tripTitle)}</h1>
  ${tripDesc ? `<p class="desc">${escapeHtml(tripDesc)}</p>` : ''}
  <p><strong>Total Destinations:</strong> ${locations.length}</p>
  ${sections}
</body>
</html>`;
}

async function generateDocx(tripTitle, tripDesc, locations) {
  const groups = groupLocationsByDate(locations);
  const children = [
    new Paragraph({
      text: tripTitle,
      heading: HeadingLevel.HEADING_1
    })
  ];

  if (tripDesc) {
    children.push(new Paragraph({ text: tripDesc }));
  }

  children.push(
    new Paragraph({
      children: [new TextRun({ text: `Total Destinations: ${locations.length}`, bold: true })]
    })
  );

  groups.forEach((group) => {
    children.push(
      new Paragraph({
        text: group.date,
        heading: HeadingLevel.HEADING_2
      })
    );

    group.items.forEach((loc, idx) => {
      const baiduUrl = buildBaiduMapUrl(loc);
      const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address, loc.region || '');
      children.push(
        new Paragraph({
          text: `${idx + 1}. ${loc.name}`,
          heading: HeadingLevel.HEADING_3
        })
      );
      if (loc.address) {
        children.push(new Paragraph({ text: `Address: ${loc.address}` }));
      }
      if (loc.description) {
        children.push(new Paragraph({ text: `Description: ${loc.description}` }));
      }
      if (loc.lat && loc.lng) {
        children.push(new Paragraph({ text: `WGS-84: ${loc.lat}, ${loc.lng}` }));
      }
      if (loc.gcj02_lat && loc.gcj02_lng) {
        children.push(new Paragraph({ text: `GCJ-02: ${loc.gcj02_lat}, ${loc.gcj02_lng}` }));
      }
      if (loc.bd09_lat && loc.bd09_lng) {
        children.push(new Paragraph({ text: `BD-09: ${loc.bd09_lat}, ${loc.bd09_lng}` }));
      }
      if (baiduUrl) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: 'Baidu Map: ' }),
              new ExternalHyperlink({
                link: baiduUrl,
                children: [new TextRun({ text: 'Open in Baidu Map', style: 'Hyperlink' })]
              })
            ]
          })
        );
      }
      if (baiduPlaceUrl) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: 'Baidu Search: ' }),
              new ExternalHyperlink({
                link: baiduPlaceUrl,
                children: [new TextRun({ text: 'Search in Baidu Map', style: 'Hyperlink' })]
              })
            ]
          })
        );
      }
    });
  });

  const doc = new Document({
    sections: [{ children }]
  });

  return Packer.toBlob(doc);
}

export async function downloadTripReport(trip, locations = [], format = 'html') {
  const tripTitle = trip?.title || 'Travel Planner Trip';
  const tripDesc = trip?.description || '';
  const baseName = sanitizeFilename(tripTitle);

  if (format === 'md') {
    const md = generateMarkdown(tripTitle, tripDesc, locations);
    triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
  } else if (format === 'docx') {
    const blob = await generateDocx(tripTitle, tripDesc, locations);
    triggerDownload(blob, `${baseName}.docx`);
  } else {
    const html = generateHtml(tripTitle, tripDesc, locations);
    triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
  }
}
