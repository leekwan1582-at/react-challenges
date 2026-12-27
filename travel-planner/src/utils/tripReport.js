import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ExternalHyperlink
} from 'docx';

function getReportProtocol() {
  const raw = import.meta.env.VITE_REPORT_OPTIONS || 'baidumap';
  return String(raw).trim().replace(/:\/\/$/, '') || 'baidumap';
}

export function buildBaiduMapUrl(loc, protocol = 'https') {
  if (!loc.bd09_lat || !loc.bd09_lng) return null;
  const title = encodeURIComponent(loc.name || 'Location');
  const content = encodeURIComponent(loc.address || loc.name || '');
  if (protocol === 'baidumap') {
    return `baidumap://map/marker?location=${loc.bd09_lat},${loc.bd09_lng}&title=${title}&content=${content}&coord_type=bd09ll&src=ios.webapp.travel-planner`;
  }
  return `${protocol}://api.map.baidu.com/marker?location=${loc.bd09_lat},${loc.bd09_lng}&title=${title}&content=${content}&output=html&src=webapp.travel-planner`;
}

export function buildBaiduPlaceUrl(query, region = '', protocol = 'https') {
  if (!query) return null;
  if (protocol === 'baidumap') {
    const params = new URLSearchParams({
      query,
      region: region || '',
      src: 'ios.webapp.travel-planner'
    });
    return `baidumap://map/place/search?${params.toString()}`;
  }
  const base = `${protocol}://api.map.baidu.com/place/search`;
  const params = new URLSearchParams({
    query,
    region: region || '',
    output: 'html',
    src: 'webapp.baidu.openAPIdemo'
  });
  console.log(`Baidu Place URL: ${base}?${params.toString()}`);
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

const BOOKING_STATUS_INFO = {
  confirmed: { label: 'Confirmed', cls: 'badge-ok' },
  pending: { label: 'Pending', cls: 'badge-warn' },
  not_booked: { label: 'Not Booked', cls: 'badge-danger' },
  optional: { label: 'Optional', cls: 'badge-info' },
  cancelled: { label: 'Cancelled', cls: 'badge-muted' }
};

const PRIORITY_BADGE_CLASS = {
  P1: 'badge-danger',
  P2: 'badge-info',
  P3: 'badge-muted',
  P4: 'badge-muted'
};

function formatTimeRange(startTime, endTime) {
  const start = startTime ? String(startTime).slice(0, 5) : '';
  const end = endTime ? String(endTime).slice(0, 5) : '';
  if (start && end) return `${start}–${end}`;
  return start || end || '';
}

function getBookingStatusBadge(status) {
  const info = BOOKING_STATUS_INFO[status] || { label: status || 'Pending', cls: 'badge-muted' };
  return `<span class="badge ${info.cls}">${escapeHtml(info.label)}</span>`;
}

export function formatBookingDateRange(startDate, endDate) {
  if (startDate && endDate && endDate > startDate) {
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      const nights = Math.round((endMs - startMs) / 86400000);
      return `${startDate} → ${endDate} (${nights} ${nights === 1 ? 'night' : 'nights'})`;
    }
  }
  return startDate || '-';
}

function sortBookings(bookings = []) {
  return [...bookings].sort((a, b) => {
    const dateA = a.booking_date || '';
    const dateB = b.booking_date || '';
    if (dateA && !dateB) return -1;
    if (!dateA && dateB) return 1;
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const orderA = Number(a.sort_order ?? 0);
    const orderB = Number(b.sort_order ?? 0);
    if (orderA !== orderB) return orderA - orderB;
    return Number(a.id ?? 0) - Number(b.id ?? 0);
  });
}

function generateMarkdown(tripTitle, tripDesc, locations, bookings = []) {
  const protocol = getReportProtocol();
  const groups = groupLocationsByDate(locations);
  const sortedBookings = sortBookings(bookings);
  const lines = [`# ${tripTitle}`, ''];
  if (tripDesc) {
    lines.push(tripDesc, '');
  }
  lines.push(`**Total Destinations:** ${locations.length}`, '');

  groups.forEach((group) => {
    lines.push(`## ${group.date}`, '');
    lines.push('| # | Category | Destination | Baidu Map | Baidu Search |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    group.items.forEach((loc, idx) => {
      const baiduUrl = buildBaiduMapUrl(loc, protocol);
      const baiduPlaceUrl = buildBaiduPlaceUrl(
        loc.name || loc.address,
        loc.region_name || loc.region,
        protocol
      );
      const timeRange = formatTimeRange(loc.start_time, loc.end_time);
      const metaParts = [];
      if (timeRange) metaParts.push(timeRange);
      if (loc.priority) metaParts.push(loc.priority);
      if (loc.booking_status && loc.booking_status !== 'not_booked') {
        metaParts.push((BOOKING_STATUS_INFO[loc.booking_status]?.label) || loc.booking_status);
      }
      const metaSuffix = metaParts.length > 0 ? ` (${metaParts.join(' · ')})` : '';
      const dest = loc.address
        ? `**${loc.name}**${metaSuffix}<br/>${loc.address}`
        : `**${loc.name}**${metaSuffix}`;
      const mapLink = baiduUrl ? `[Baidu Map](${baiduUrl})` : '-';
      const searchLink = baiduPlaceUrl ? `[Baidu Search](${baiduPlaceUrl})` : '-';
      lines.push(`| ${idx + 1} | ${loc.category_name || '-'} | ${dest} | ${mapLink} | ${searchLink} |`);
      if (loc.description) {
        lines.push(`| | | ${loc.description.replace(/\r?\n/g, ' ')} | | |`);
      }
    });
    lines.push('');
  });

  if (sortedBookings.length > 0) {
    lines.push('## Bookings', '');
    lines.push('| # | Item | Date | Linked Location | Provider | Ref No. | Cost (CNY) | Status |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | ---: | :--- |');
    sortedBookings.forEach((b, idx) => {
      const statusLabel = BOOKING_STATUS_INFO[b.status]?.label || b.status || '-';
      const cost = b.cost_cny !== null && b.cost_cny !== undefined ? Number(b.cost_cny).toFixed(2) : '-';
      const dateLabel = formatBookingDateRange(b.booking_date, b.end_date);
      lines.push(
        `| ${idx + 1} | ${b.title || '-'} | ${dateLabel} | ${b.location_name || '-'} | ${b.provider || '-'} | ${b.reference_no || '-'} | ${cost} | ${statusLabel} |`
      );
    });
    lines.push('');
  }

  return lines.join('\n');
}

export function generateHtml(tripTitle, tripDesc, locations = [], bookings = []) {
  const protocol = getReportProtocol();
  const groups = groupLocationsByDate(locations);
  const sortedBookings = sortBookings(bookings);
  const datedGroups = groups.filter((g) => g.date !== 'Unscheduled');
  const dateRange =
    datedGroups.length > 0
      ? datedGroups.length === 1
        ? datedGroups[0].date
        : `${datedGroups[0].date} – ${datedGroups[datedGroups.length - 1].date}`
      : 'Dates TBD';

  const getRegion = (loc) => (loc.region_name || loc.region || '').trim();
  const getCategory = (loc) => (loc.category_name || '').trim();

  // Distinct regions in chronological order of appearance
  const regionList = [];
  const regionSet = new Set();
  groups.forEach((group) => {
    group.items.forEach((loc) => {
      const r = getRegion(loc);
      if (r && !regionSet.has(r)) {
        regionSet.add(r);
        regionList.push(r);
      }
    });
  });
  const routeText = regionList.length > 0 ? regionList.join(' → ') : 'Route TBD';

  // Distinct categories present in locations
  const distinctCategories = [];
  const categorySet = new Set();
  groups.forEach((group) => {
    group.items.forEach((loc) => {
      const c = getCategory(loc);
      if (c && !categorySet.has(c)) {
        categorySet.add(c);
        distinctCategories.push(c);
      }
    });
  });

  const standardOrder = ['景点', '餐饮', '住宿', '交通', '其他'];
  const filterCategories = [
    ...standardOrder,
    ...distinctCategories.filter((c) => !standardOrder.includes(c))
  ];

  const locationsById = new Map(locations.map((loc) => [String(loc.id), loc]));

  const getCoveringHotelBookings = (dateStr) => {
    if (!dateStr || dateStr === 'Unscheduled') return [];
    return sortedBookings.filter((b) => {
      if (b.status === 'cancelled' || !b.booking_date) return false;
      const linkedLoc = b.location_id ? locationsById.get(String(b.location_id)) : null;
      const isHotelBooking =
        b.booking_type === 'hotel' || (linkedLoc && getCategory(linkedLoc) === '住宿');
      if (!isHotelBooking) return false;
      if (b.end_date && b.end_date > b.booking_date) {
        return b.booking_date <= dateStr && dateStr < b.end_date;
      }
      return b.booking_date === dateStr;
    });
  };

  // 02 Master Schedule rows
  const scheduleRows =
    groups.length > 0
      ? groups
          .map((group) => {
            const gRegions = [...new Set(group.items.map(getRegion).filter(Boolean))];
            const regionCell = gRegions.length > 0 ? gRegions.join(' → ') : '-';

            const activities = group.items
              .filter((loc) => !['住宿', '交通'].includes(getCategory(loc)))
              .map((loc) => loc.name);
            const locationHotels = group.items
              .filter((loc) => getCategory(loc) === '住宿')
              .map((loc) => loc.name);
            const bookingHotels = getCoveringHotelBookings(group.date)
              .map((b) => b.title || (b.location_id ? locationsById.get(String(b.location_id))?.name : ''))
              .filter(Boolean);
            const accommodations = [...new Set([...locationHotels, ...bookingHotels])];
            const transports = group.items
              .filter((loc) => getCategory(loc) === '交通')
              .map((loc) => loc.name);

            return `
        <tr>
          <td class="nowrap"><strong>${escapeHtml(group.date)}</strong></td>
          <td>${escapeHtml(regionCell)}</td>
          <td>${activities.length > 0 ? escapeHtml(activities.join(', ')) : '-'}</td>
          <td>${
            accommodations.length > 0
              ? escapeHtml(accommodations.join(', '))
              : group.date !== 'Unscheduled'
                ? '<span class="badge badge-warn">Missing</span>'
                : '-'
          }</td>
          <td>${transports.length > 0 ? escapeHtml(transports.join(', ')) : '-'}</td>
        </tr>`;
          })
          .join('\n')
      : '<tr><td colspan="5" class="empty">No scheduled locations.</td></tr>';

  // 03 Daily Itinerary panels
  const filterButtons = [
    '<button type="button" class="filter-btn active" data-filter="ALL">All</button>',
    ...filterCategories.map(
      (cat) =>
        `<button type="button" class="filter-btn" data-filter="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
    )
  ].join('');

  const itineraryPanels =
    groups.length > 0
      ? groups
          .map((group) => {
            const rows = group.items
              .map((loc, idx) => {
                const cat = getCategory(loc) || 'Uncategorized';
                const region = getRegion(loc);
                const baiduUrl = buildBaiduMapUrl(loc, protocol);
                const baiduPlaceUrl = buildBaiduPlaceUrl(
                  loc.name || loc.address,
                  region,
                  protocol
                );
                const searchText = [loc.name, loc.address, loc.description, region, cat]
                  .filter(Boolean)
                  .join(' ')
                  .toLowerCase();

                const timeRange = formatTimeRange(loc.start_time, loc.end_time);
                const execBadges = [];
                if (timeRange) {
                  execBadges.push(`<span class="badge badge-time">${escapeHtml(timeRange)}</span>`);
                }
                if (loc.priority && PRIORITY_BADGE_CLASS[loc.priority]) {
                  execBadges.push(
                    `<span class="badge ${PRIORITY_BADGE_CLASS[loc.priority]}">${escapeHtml(loc.priority)}</span>`
                  );
                }
                if (loc.booking_status && loc.booking_status !== 'not_booked') {
                  execBadges.push(getBookingStatusBadge(loc.booking_status));
                }
                const badgesHtml =
                  execBadges.length > 0 ? ` <span class="exec-badges">${execBadges.join(' ')}</span>` : '';

                return `
        <tr class="loc-row" data-category="${escapeHtml(cat)}" data-search="${escapeHtml(searchText)}">
          <td class="num">${idx + 1}</td>
          <td class="nowrap"><span class="badge badge-cat">${escapeHtml(loc.category_name || '-')}</span></td>
          <td><strong>${escapeHtml(loc.name)}</strong>${badgesHtml}${
            loc.address ? `<br/><small class="muted">${escapeHtml(loc.address)}</small>` : ''
          }</td>
          <td class="nowrap">${
            baiduUrl
              ? `<a class="map-link" href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>`
              : '-'
          }</td>
          <td class="nowrap">${
            baiduPlaceUrl
              ? `<a class="map-link" href="${escapeHtml(baiduPlaceUrl)}" target="_blank" rel="noopener">Baidu Search</a>`
              : '-'
          }</td>
        </tr>${
          loc.description
            ? `\n        <tr class="loc-desc-row" data-category="${escapeHtml(cat)}" data-search="${escapeHtml(searchText)}"><td></td><td colspan="4" class="desc-cell">${escapeHtml(loc.description)}</td></tr>`
            : ''
        }`;
              })
              .join('\n');

            const stopLabel = group.items.length === 1 ? 'stop' : 'stops';
            return `
    <details class="day-panel" open>
      <summary>
        <span class="day-title">${escapeHtml(group.date)}</span>
        <span class="day-count">${group.items.length} ${stopLabel}</span>
      </summary>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Category</th>
              <th>Destination</th>
              <th>Baidu Map</th>
              <th>Baidu Search</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </details>`;
          })
          .join('\n')
      : '<p class="empty">No destinations recorded for this trip.</p>';

  // 04 Transportation rows
  const transportItems = [];
  groups.forEach((group) => {
    group.items.forEach((loc) => {
      if (getCategory(loc) === '交通') {
        transportItems.push({ date: group.date, loc });
      }
    });
  });

  const transportRows =
    transportItems.length > 0
      ? transportItems
          .map(({ date, loc }) => {
            const region = getRegion(loc);
            const baiduUrl = buildBaiduMapUrl(loc, protocol);
            const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address, region, protocol);
            return `
        <tr>
          <td class="nowrap">${escapeHtml(date)}</td>
          <td>${escapeHtml(region || '-')}</td>
          <td><strong>${escapeHtml(loc.name)}</strong>${
            loc.address ? `<br/><small class="muted">${escapeHtml(loc.address)}</small>` : ''
          }${loc.description ? `<br/><small>${escapeHtml(loc.description)}</small>` : ''}</td>
          <td class="nowrap">${
            baiduUrl
              ? `<a class="map-link" href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>`
              : '-'
          }</td>
          <td class="nowrap">${
            baiduPlaceUrl
              ? `<a class="map-link" href="${escapeHtml(baiduPlaceUrl)}" target="_blank" rel="noopener">Baidu Search</a>`
              : '-'
          }</td>
        </tr>`;
          })
          .join('\n')
      : '<tr><td colspan="5" class="empty">No transportation items recorded.</td></tr>';

  // 05 Accommodation rows (dated groups + any unscheduled 住宿 items, plus hotel booking coverage)
  const accommodationEntries = [];
  datedGroups.forEach((group) => {
    const hotels = group.items.filter((loc) => getCategory(loc) === '住宿');
    const gRegions = [...new Set(group.items.map(getRegion).filter(Boolean))];
    if (hotels.length === 0) {
      const coveringBookings = getCoveringHotelBookings(group.date);
      if (coveringBookings.length > 0) {
        coveringBookings.forEach((b) => {
          const linkedLoc = b.location_id ? locationsById.get(String(b.location_id)) || null : null;
          accommodationEntries.push({
            date: group.date,
            region: (linkedLoc && getRegion(linkedLoc)) || gRegions.join(', ') || '-',
            loc: linkedLoc,
            booking: b
          });
        });
      } else {
        accommodationEntries.push({
          date: group.date,
          region: gRegions.join(', ') || '-',
          loc: null,
          booking: null
        });
      }
    } else {
      hotels.forEach((loc) => {
        accommodationEntries.push({
          date: group.date,
          region: getRegion(loc) || gRegions.join(', ') || '-',
          loc,
          booking: null
        });
      });
    }
  });
  groups
    .filter((g) => g.date === 'Unscheduled')
    .forEach((group) => {
      group.items
        .filter((loc) => getCategory(loc) === '住宿')
        .forEach((loc) => {
          accommodationEntries.push({
            date: 'Unscheduled',
            region: getRegion(loc) || '-',
            loc,
            booking: null
          });
        });
    });

  const accommodationRows =
    accommodationEntries.length > 0
      ? accommodationEntries
          .map(({ date, region, loc, booking }) => {
            if (!loc && !booking) {
              return `
        <tr class="gap-row">
          <td class="nowrap">${escapeHtml(date)}</td>
          <td>${escapeHtml(region)}</td>
          <td><span class="badge badge-warn">Gap</span> Missing accommodation</td>
          <td>-</td>
          <td><span class="badge badge-warn">Missing</span></td>
        </tr>`;
            }
            if (booking) {
              const baiduUrl = loc ? buildBaiduMapUrl(loc, protocol) : null;
              const stayRange = formatBookingDateRange(booking.booking_date, booking.end_date);
              return `
        <tr>
          <td class="nowrap">${escapeHtml(date)}</td>
          <td>${escapeHtml(region)}</td>
          <td><strong>${escapeHtml(booking.title || loc?.name || '-')}</strong>${
            stayRange !== '-' ? `<br/><small class="muted">${escapeHtml(stayRange)}</small>` : ''
          }</td>
          <td class="nowrap">${
            baiduUrl
              ? `<a class="map-link" href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>`
              : '-'
          }</td>
          <td class="nowrap">${getBookingStatusBadge(booking.status)}</td>
        </tr>`;
            }
            const baiduUrl = buildBaiduMapUrl(loc, protocol);
            return `
        <tr>
          <td class="nowrap">${escapeHtml(date)}</td>
          <td>${escapeHtml(region)}</td>
          <td><strong>${escapeHtml(loc.name)}</strong>${
            loc.address ? `<br/><small class="muted">${escapeHtml(loc.address)}</small>` : ''
          }</td>
          <td class="nowrap">${
            baiduUrl
              ? `<a class="map-link" href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>`
              : '-'
          }</td>
          <td><span class="badge badge-ok">Assigned</span></td>
        </tr>`;
          })
          .join('\n')
      : '<tr><td colspan="5" class="empty">No dates or accommodation records yet.</td></tr>';

  // 06 Destinations directory grouped by category
  const byCategory = new Map();
  groups.forEach((group) => {
    group.items.forEach((loc) => {
      const cat = getCategory(loc) || 'Uncategorized';
      if (!byCategory.has(cat)) byCategory.set(cat, []);
      byCategory.get(cat).push({ date: group.date, loc });
    });
  });

  const orderedCatKeys = [
    ...standardOrder.filter((c) => byCategory.has(c)),
    ...[...byCategory.keys()].filter((c) => !standardOrder.includes(c))
  ];

  const destinationSections =
    orderedCatKeys.length > 0
      ? orderedCatKeys
          .map((cat) => {
            const entries = byCategory.get(cat);
            const rows = entries
              .map(({ date, loc }, idx) => {
                const region = getRegion(loc);
                const baiduUrl = buildBaiduMapUrl(loc, protocol);
                const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address, region, protocol);
                return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td class="nowrap">${escapeHtml(date)}</td>
          <td>${escapeHtml(region || '-')}</td>
          <td><strong>${escapeHtml(loc.name)}</strong>${
            loc.address ? `<br/><small class="muted">${escapeHtml(loc.address)}</small>` : ''
          }${loc.description ? `<br/><small>${escapeHtml(loc.description)}</small>` : ''}</td>
          <td class="nowrap">${
            baiduUrl
              ? `<a class="map-link" href="${escapeHtml(baiduUrl)}" target="_blank" rel="noopener">Baidu Map</a>`
              : '-'
          }</td>
          <td class="nowrap">${
            baiduPlaceUrl
              ? `<a class="map-link" href="${escapeHtml(baiduPlaceUrl)}" target="_blank" rel="noopener">Baidu Search</a>`
              : '-'
          }</td>
        </tr>`;
              })
              .join('\n');

            return `
    <div class="cat-group">
      <h3>${escapeHtml(cat)} <span class="day-count">${entries.length}</span></h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Region</th>
              <th>Destination</th>
              <th>Baidu Map</th>
              <th>Baidu Search</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </div>`;
          })
          .join('\n')
      : '<p class="empty">No destinations recorded.</p>';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(tripTitle)} - Trip Report</title>
  <style>
    :root {
      --bg: #f4f6f9;
      --surface: #ffffff;
      --sidebar-bg: #1e293b;
      --sidebar-text: #e2e8f0;
      --sidebar-muted: #94a3b8;
      --text: #1e293b;
      --muted: #64748b;
      --border: #e2e8f0;
      --primary: #2563eb;
      --primary-soft: #eff6ff;
      --ok-bg: #dcfce7;
      --ok-text: #166534;
      --warn-bg: #fef3c7;
      --warn-text: #92400e;
      --gap-bg: #fffbeb;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .layout { display: flex; min-height: 100vh; }
    .sidebar {
      width: 240px;
      flex-shrink: 0;
      background: var(--sidebar-bg);
      color: var(--sidebar-text);
      padding: 1.25rem 1rem;
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }
    .sidebar-brand {
      font-size: 1rem;
      font-weight: 700;
      margin: 0 0 0.25rem;
      color: #fff;
    }
    .sidebar-sub {
      font-size: 0.78rem;
      color: var(--sidebar-muted);
      margin: 0 0 1.25rem;
    }
    .sidebar nav { display: flex; flex-direction: column; gap: 0.25rem; flex: 1; }
    .sidebar nav a {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.55rem 0.7rem;
      border-radius: 6px;
      color: var(--sidebar-text);
      text-decoration: none;
      font-size: 0.88rem;
      transition: background 0.15s;
    }
    .sidebar nav a:hover { background: rgba(255, 255, 255, 0.1); }
    .nav-num {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--sidebar-muted);
      min-width: 1.25rem;
    }
    .print-btn {
      margin-top: 1rem;
      width: 100%;
      padding: 0.55rem 0.75rem;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      border-radius: 6px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
    }
    .print-btn:hover { background: rgba(255, 255, 255, 0.16); }
    .main {
      flex: 1;
      min-width: 0;
      padding: 1.75rem 2rem 3rem;
      max-width: 1200px;
    }
    .report-section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.5rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    h1 { margin: 0 0 0.35rem; font-size: 1.6rem; }
    h2 {
      margin: 0 0 1rem;
      font-size: 1.2rem;
      padding-bottom: 0.5rem;
      border-bottom: 2px solid var(--border);
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    h2 .sec-num {
      font-size: 0.8rem;
      background: var(--primary-soft);
      color: var(--primary);
      padding: 0.15rem 0.45rem;
      border-radius: 4px;
    }
    h3 {
      margin: 1.25rem 0 0.5rem;
      font-size: 1rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .overview-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.25rem;
      color: var(--muted);
      font-size: 0.9rem;
      margin-bottom: 0.5rem;
    }
    .desc { color: var(--muted); margin: 0.25rem 0 1rem; }
    .route-pill {
      display: inline-block;
      margin-top: 0.25rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: var(--primary-soft);
      color: var(--primary);
      font-size: 0.85rem;
      font-weight: 600;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
      margin-top: 1.25rem;
    }
    .stat-card {
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.85rem 1rem;
    }
    .stat-label { font-size: 0.78rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.03em; }
    .stat-value { font-size: 1.5rem; font-weight: 700; color: var(--text); margin-top: 0.15rem; }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
      margin-bottom: 1rem;
      padding: 0.75rem;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .search-input {
      flex: 1 1 220px;
      padding: 0.45rem 0.7rem;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 0.88rem;
    }
    .filter-group { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .filter-btn, .toggle-btn {
      padding: 0.38rem 0.65rem;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: var(--text);
      border-radius: 6px;
      font-size: 0.8rem;
      cursor: pointer;
    }
    .filter-btn.active {
      background: var(--primary);
      border-color: var(--primary);
      color: #fff;
    }
    .toggle-group { display: flex; gap: 0.35rem; margin-left: auto; }
    details.day-panel {
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 0.85rem;
      overflow: hidden;
    }
    details.day-panel summary {
      list-style: none;
      cursor: pointer;
      padding: 0.7rem 1rem;
      background: #f8fafc;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: center;
      user-select: none;
    }
    details.day-panel summary::-webkit-details-marker { display: none; }
    details.day-panel summary::before {
      content: '▸';
      margin-right: 0.5rem;
      color: var(--muted);
      transition: transform 0.15s;
    }
    details.day-panel[open] summary::before { content: '▾'; }
    .day-title { flex: 1; }
    .day-count {
      font-size: 0.75rem;
      font-weight: 600;
      background: #e2e8f0;
      color: #334155;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
    }
    .table-wrap { width: 100%; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td {
      border-top: 1px solid var(--border);
      padding: 0.6rem 0.75rem;
      text-align: left;
      vertical-align: top;
    }
    thead th {
      background: #f1f5f9;
      font-weight: 600;
      font-size: 0.8rem;
      color: #334155;
      border-top: none;
    }
    .num { width: 2.25rem; color: var(--muted); }
    .nowrap { white-space: nowrap; }
    .muted { color: var(--muted); }
    .desc-cell { background: #fcfcfd; color: #475569; font-size: 0.84rem; }
    .gap-row td { background: var(--gap-bg); }
    .empty { text-align: center; color: var(--muted); padding: 1.25rem; font-style: italic; }
    .badge {
      display: inline-block;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .badge-cat { background: #e0f2fe; color: #075985; }
    .badge-ok { background: var(--ok-bg); color: var(--ok-text); }
    .badge-warn { background: var(--warn-bg); color: var(--warn-text); }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    .badge-info { background: #dbeafe; color: #1e40af; }
    .badge-muted { background: #e2e8f0; color: #334155; }
    .badge-time { background: #f3e8ff; color: #6b21a8; }
    .exec-badges { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; margin-left: 0.35rem; vertical-align: middle; }
    .text-right { text-align: right; }
    .bookings-summary { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; align-items: center; }
    a.map-link { color: var(--primary); text-decoration: none; font-weight: 500; }
    a.map-link:hover { text-decoration: underline; }
    .is-hidden { display: none !important; }
    @media (max-width: 900px) {
      .layout { flex-direction: column; }
      .sidebar {
        width: 100%;
        height: auto;
        position: static;
      }
      .sidebar nav { flex-direction: row; flex-wrap: wrap; }
      .main { padding: 1rem; }
      .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .toggle-group { margin-left: 0; }
    }
    @media print {
      body { background: #fff; }
      .sidebar, .controls { display: none !important; }
      .main { max-width: none; padding: 0; }
      .report-section {
        border: none;
        box-shadow: none;
        padding: 0.5rem 0;
        margin-bottom: 1rem;
        break-inside: avoid;
      }
      details.day-panel { border-color: #cbd5e1; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="sidebar-brand">${escapeHtml(tripTitle)}</div>
      <div class="sidebar-sub">${escapeHtml(dateRange)}</div>
      <nav aria-label="Report sections">
        <a href="#sec-overview"><span class="nav-num">01</span>Overview</a>
        <a href="#sec-schedule"><span class="nav-num">02</span>Master Schedule</a>
        <a href="#sec-itinerary"><span class="nav-num">03</span>Daily Itinerary</a>
        <a href="#sec-transport"><span class="nav-num">04</span>Transportation</a>
        <a href="#sec-accommodation"><span class="nav-num">05</span>Accommodation</a>
        <a href="#sec-destinations"><span class="nav-num">06</span>Destinations</a>
        <a href="#sec-bookings"><span class="nav-num">07</span>Bookings</a>
      </nav>
      <button type="button" class="print-btn" id="printReportBtn">Print Full Report</button>
    </aside>

    <main class="main">
      <section id="sec-overview" class="report-section">
        <h1>${escapeHtml(tripTitle)}</h1>
        <div class="overview-meta">
          <span><strong>Period:</strong> ${escapeHtml(dateRange)}</span>
          <span class="route-pill">Route: ${escapeHtml(routeText)}</span>
        </div>
        ${tripDesc ? `<p class="desc">${escapeHtml(tripDesc)}</p>` : ''}
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Total Destinations</div>
            <div class="stat-value">${locations.length}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Total Days</div>
            <div class="stat-value">${datedGroups.length}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Regions</div>
            <div class="stat-value">${regionList.length}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Confirmed Bookings</div>
            <div class="stat-value">${bookings.filter((b) => b.status === 'confirmed').length} / ${bookings.length}</div>
          </div>
        </div>
      </section>

      <section id="sec-schedule" class="report-section">
        <h2><span class="sec-num">02</span>Master Schedule</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Region / City</th>
                <th>Key Activities</th>
                <th>Accommodation</th>
                <th>Transport</th>
              </tr>
            </thead>
            <tbody>
              ${scheduleRows}
            </tbody>
          </table>
        </div>
      </section>

      <section id="sec-itinerary" class="report-section">
        <h2><span class="sec-num">03</span>Daily Itinerary</h2>
        <div class="controls">
          <input type="search" id="searchInput" class="search-input" placeholder="Search destinations..." aria-label="Search destinations" />
          <div class="filter-group" role="group" aria-label="Filter by category">
            ${filterButtons}
          </div>
          <div class="toggle-group">
            <button type="button" class="toggle-btn" id="expandAllBtn">Expand All</button>
            <button type="button" class="toggle-btn" id="collapseAllBtn">Collapse All</button>
          </div>
        </div>
        ${itineraryPanels}
      </section>

      <section id="sec-transport" class="report-section">
        <h2><span class="sec-num">04</span>Transportation</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Region</th>
                <th>Destination</th>
                <th>Baidu Map</th>
                <th>Baidu Search</th>
              </tr>
            </thead>
            <tbody>
              ${transportRows}
            </tbody>
          </table>
        </div>
      </section>

      <section id="sec-accommodation" class="report-section">
        <h2><span class="sec-num">05</span>Accommodation</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Region</th>
                <th>Hotel</th>
                <th>Baidu Map</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${accommodationRows}
            </tbody>
          </table>
        </div>
      </section>

      <section id="sec-destinations" class="report-section">
        <h2><span class="sec-num">06</span>Destinations</h2>
        ${destinationSections}
      </section>

      <section id="sec-bookings" class="report-section">
        <h2><span class="sec-num">07</span>Bookings</h2>
        <div class="bookings-summary">
          <span class="badge badge-ok">Confirmed: ${bookings.filter((b) => b.status === 'confirmed').length}</span>
          <span class="badge badge-warn">Pending: ${bookings.filter((b) => b.status === 'pending').length}</span>
          <span class="badge badge-danger">Not Booked: ${bookings.filter((b) => b.status === 'not_booked').length}</span>
          <span class="badge badge-info">Optional: ${bookings.filter((b) => b.status === 'optional').length}</span>
          <span class="badge badge-muted">Cancelled: ${bookings.filter((b) => b.status === 'cancelled').length}</span>
          <span class="muted" style="margin-left: auto; font-size: 0.85rem;">Total Cost: <strong>CNY ${bookings
            .reduce((sum, b) => sum + (b.cost_cny !== null && b.cost_cny !== undefined ? Number(b.cost_cny) : 0), 0)
            .toFixed(2)}</strong></span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th>Date</th>
                <th>Linked Location</th>
                <th>Provider</th>
                <th>Ref No.</th>
                <th class="text-right">Cost (CNY)</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              ${
                sortedBookings.length > 0
                  ? sortedBookings
                      .map((b, idx) => {
                        const cost =
                          b.cost_cny !== null && b.cost_cny !== undefined
                            ? Number(b.cost_cny).toFixed(2)
                            : '-';
                        return `
              <tr>
                <td class="num">${idx + 1}</td>
                <td><strong>${escapeHtml(b.title || '-')}</strong>${
                  b.booking_type ? `<br/><small class="muted">${escapeHtml(b.booking_type)}</small>` : ''
                }</td>
                <td class="nowrap">${escapeHtml(formatBookingDateRange(b.booking_date, b.end_date))}</td>
                <td>${escapeHtml(b.location_name || '-')}</td>
                <td>${escapeHtml(b.provider || '-')}</td>
                <td class="nowrap">${escapeHtml(b.reference_no || '-')}</td>
                <td class="text-right nowrap">${escapeHtml(cost)}</td>
                <td class="nowrap">${getBookingStatusBadge(b.status)}</td>
                <td>${escapeHtml(b.notes || '-')}</td>
              </tr>`;
                      })
                      .join('\n')
                  : '<tr><td colspan="9" class="empty">No bookings recorded for this trip.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
    </main>
  </div>

  <script>
    (function () {
      var searchInput = document.getElementById('searchInput');
      var filterButtons = document.querySelectorAll('.filter-btn');
      var expandAllBtn = document.getElementById('expandAllBtn');
      var collapseAllBtn = document.getElementById('collapseAllBtn');
      var printBtn = document.getElementById('printReportBtn');
      var dayPanels = document.querySelectorAll('details.day-panel');
      var activeFilter = 'ALL';

      function applyFilters() {
        var query = (searchInput ? searchInput.value : '').trim().toLowerCase();
        dayPanels.forEach(function (panel) {
          var rows = panel.querySelectorAll('tbody tr.loc-row');
          var visibleCount = 0;
          rows.forEach(function (row) {
            var cat = row.getAttribute('data-category') || '';
            var text = row.getAttribute('data-search') || '';
            var matchCat = activeFilter === 'ALL' || cat === activeFilter;
            var matchText = !query || text.indexOf(query) !== -1;
            var show = matchCat && matchText;
            row.classList.toggle('is-hidden', !show);
            var next = row.nextElementSibling;
            if (next && next.classList.contains('loc-desc-row')) {
              next.classList.toggle('is-hidden', !show);
            }
            if (show) visibleCount++;
          });
          panel.classList.toggle('is-hidden', visibleCount === 0 && (query !== '' || activeFilter !== 'ALL'));
        });
      }

      if (searchInput) {
        searchInput.addEventListener('input', applyFilters);
      }

      filterButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeFilter = btn.getAttribute('data-filter') || 'ALL';
          filterButtons.forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
          applyFilters();
        });
      });

      if (expandAllBtn) {
        expandAllBtn.addEventListener('click', function () {
          dayPanels.forEach(function (p) { p.open = true; });
        });
      }

      if (collapseAllBtn) {
        collapseAllBtn.addEventListener('click', function () {
          dayPanels.forEach(function (p) { p.open = false; });
        });
      }

      if (printBtn) {
        printBtn.addEventListener('click', function () {
          dayPanels.forEach(function (p) { p.open = true; });
          window.print();
        });
      }

      window.addEventListener('beforeprint', function () {
        dayPanels.forEach(function (p) { p.open = true; });
      });
    })();
  </script>
</body>
</html>`;
}

async function generateDocx(tripTitle, tripDesc, locations, bookings = []) {
  const protocol = getReportProtocol();
  const groups = groupLocationsByDate(locations);
  const sortedBookings = sortBookings(bookings);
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
      const baiduUrl = buildBaiduMapUrl(loc, protocol);
      const baiduPlaceUrl = buildBaiduPlaceUrl(loc.name || loc.address,
                                              loc.region_name || loc.region || '',
                                              protocol);
      children.push(
        new Paragraph({
          text: `${idx + 1}. ${loc.name}`,
          heading: HeadingLevel.HEADING_3
        })
      );
      if (loc.category_name) {
        children.push(new Paragraph({ text: `Category: ${loc.category_name}` }));
      }
      const timeRange = formatTimeRange(loc.start_time, loc.end_time);
      const execParts = [];
      if (timeRange) execParts.push(`Time: ${timeRange}`);
      if (loc.priority) execParts.push(`Priority: ${loc.priority}`);
      if (loc.booking_status && loc.booking_status !== 'not_booked') {
        execParts.push(
          `Status: ${BOOKING_STATUS_INFO[loc.booking_status]?.label || loc.booking_status}`
        );
      }
      if (execParts.length > 0) {
        children.push(new Paragraph({ text: execParts.join(' | ') }));
      }
      if (loc.address) {
        children.push(new Paragraph({ text: `Address: ${loc.address}` }));
      }
      if (loc.description) {
        children.push(new Paragraph({ text: `Description: ${loc.description}` }));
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

  if (sortedBookings.length > 0) {
    children.push(
      new Paragraph({
        text: 'Bookings',
        heading: HeadingLevel.HEADING_2
      })
    );
    sortedBookings.forEach((b, idx) => {
      const statusLabel = BOOKING_STATUS_INFO[b.status]?.label || b.status || '-';
      const cost =
        b.cost_cny !== null && b.cost_cny !== undefined ? `CNY ${Number(b.cost_cny).toFixed(2)}` : '-';
      const dateLabel = formatBookingDateRange(b.booking_date, b.end_date);
      const parts = [
        `${idx + 1}. ${b.title || 'Booking'}`,
        dateLabel !== '-' ? `Date: ${dateLabel}` : null,
        b.provider ? `Provider: ${b.provider}` : null,
        b.reference_no ? `Ref: ${b.reference_no}` : null,
        cost !== '-' ? cost : null,
        `Status: ${statusLabel}`
      ].filter(Boolean);
      children.push(new Paragraph({ text: parts.join(' | ') }));
    });
  }

  const doc = new Document({
    sections: [{ children }]
  });

  return Packer.toBlob(doc);
}

export async function downloadTripReport(trip, locations = [], format = 'html', bookings = []) {
  const tripTitle = trip?.title || 'Travel Planner Trip';
  const tripDesc = trip?.description || '';
  const baseName = sanitizeFilename(tripTitle);

  if (format === 'md') {
    const md = generateMarkdown(tripTitle, tripDesc, locations, bookings);
    triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
  } else if (format === 'docx') {
    const blob = await generateDocx(tripTitle, tripDesc, locations, bookings);
    triggerDownload(blob, `${baseName}.docx`);
  } else {
    const html = generateHtml(tripTitle, tripDesc, locations, bookings);
    triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
  }
}
