import { describe, it, expect } from 'vitest';
import { generateHtml } from '../utils/tripReport';

describe('tripReport generateHtml (Sidebar Dashboard)', () => {
  const sampleLocations = [
    {
      id: 1,
      name: '昆明长水国际机场',
      address: '中国云南省昆明市官渡区',
      description: '云南核心国际航空枢纽',
      region_name: '昆明市',
      category_name: '交通',
      visit_date: '2026-12-28',
      sort_order: 1,
      bd09_lat: '25.104850',
      bd09_lng: '102.937093'
    },
    {
      id: 2,
      name: '远庐·山沁',
      address: '大理古城人民路14号',
      region_name: '大理白族自治州',
      category_name: '住宿',
      visit_date: '2026-12-28',
      sort_order: 2,
      bd09_lat: '25.698000',
      bd09_lng: '100.168000'
    },
    {
      id: 3,
      name: '喜洲古镇',
      address: '大理市喜洲镇',
      region_name: '大理白族自治州',
      category_name: '景点',
      visit_date: '2026-12-29',
      sort_order: 1,
      bd09_lat: '25.856600',
      bd09_lng: '100.130000'
    }
  ];

  it('renders sidebar links and all 6 dashboard sections', () => {
    const html = generateHtml('Yunnan Trip 2026', '7-day itinerary', sampleLocations);

    expect(html).toContain('href="#sec-overview"');
    expect(html).toContain('href="#sec-schedule"');
    expect(html).toContain('href="#sec-itinerary"');
    expect(html).toContain('href="#sec-transport"');
    expect(html).toContain('href="#sec-accommodation"');
    expect(html).toContain('href="#sec-destinations"');

    expect(html).toContain('id="sec-overview"');
    expect(html).toContain('id="sec-schedule"');
    expect(html).toContain('id="sec-itinerary"');
    expect(html).toContain('id="sec-transport"');
    expect(html).toContain('id="sec-accommodation"');
    expect(html).toContain('id="sec-destinations"');
  });

  it('renders summary cards and chronological route progression', () => {
    const html = generateHtml('Yunnan Trip 2026', '7-day itinerary', sampleLocations);

    expect(html).toContain('2026-12-28 – 2026-12-29');
    expect(html).toContain('昆明市 → 大理白族自治州');
    expect(html).toContain('<div class="stat-label">Total Destinations</div>');
    expect(html).toContain('<div class="stat-value">3</div>');
    expect(html).toContain('<div class="stat-label">Total Days</div>');
    expect(html).toContain('<div class="stat-value">2</div>');
    expect(html).toContain('云南核心国际航空枢纽');
  });

  it('flags dates without accommodation as missing/gap in section 05', () => {
    const html = generateHtml('Yunnan Trip 2026', '', sampleLocations);

    expect(html).toContain('Missing accommodation');
    expect(html).toContain('badge-warn">Gap</span>');
    expect(html).toContain('badge-ok">Assigned</span>');
  });

  it('renders Baidu Map and Baidu Search links and interactive controls', () => {
    const html = generateHtml('Yunnan Trip 2026', '', sampleLocations);

    expect(html).toContain('Baidu Map');
    expect(html).toContain('Baidu Search');
    expect(html).toContain('25.104850,102.937093');
    expect(html).toContain('id="searchInput"');
    expect(html).toContain('id="expandAllBtn"');
    expect(html).toContain('id="collapseAllBtn"');
    expect(html).toContain('@media print');
  });

  it('renders section 07 Bookings with colour-coded status badges and total cost', () => {
    const sampleBookings = [
      {
        id: 10,
        title: 'KMG -> Dali Train',
        booking_type: 'train',
        booking_date: '2026-12-28',
        location_name: '昆明长水国际机场',
        provider: '12306',
        reference_no: 'E123456',
        cost_cny: '145.00',
        status: 'confirmed',
        notes: 'Window seat'
      },
      {
        id: 11,
        title: 'Jade Dragon Snow Ticket',
        booking_type: 'attraction',
        booking_date: '2026-12-29',
        provider: 'WeChat',
        reference_no: null,
        cost_cny: '300.00',
        status: 'pending',
        notes: null
      }
    ];

    const html = generateHtml('Yunnan Trip 2026', '', sampleLocations, sampleBookings);

    expect(html).toContain('href="#sec-bookings"');
    expect(html).toContain('id="sec-bookings"');
    expect(html).toContain('<div class="stat-label">Confirmed Bookings</div>');
    expect(html).toContain('<div class="stat-value">1 / 2</div>');
    expect(html).toContain('KMG -&gt; Dali Train');
    expect(html).toContain('12306');
    expect(html).toContain('E123456');
    expect(html).toContain('badge badge-ok">Confirmed</span>');
    expect(html).toContain('badge badge-warn">Pending</span>');
    expect(html).toContain('CNY 445.00');
  });

  it('renders start_time, end_time, priority, and booking_status badges in Daily Itinerary', () => {
    const locsWithExec = [
      {
        ...sampleLocations[0],
        start_time: '14:30',
        end_time: '16:00',
        priority: 'P1',
        booking_status: 'confirmed'
      },
      {
        ...sampleLocations[2],
        priority: 'P3',
        booking_status: 'optional'
      }
    ];

    const html = generateHtml('Yunnan Trip 2026', '', locsWithExec);

    expect(html).toContain('badge-time">14:30–16:00</span>');
    expect(html).toContain('badge-danger">P1</span>');
    expect(html).toContain('badge-ok">Confirmed</span>');
    expect(html).toContain('badge-muted">P3</span>');
    expect(html).toContain('badge-info">Optional</span>');
  });

  it('orders bookings in section 07 by booking_date then sort_order then id', () => {
    const unsortedBookings = [
      { id: 1, title: 'Undated Booking', booking_date: null, sort_order: 1, status: 'pending' },
      { id: 2, title: 'Day 2 Booking', booking_date: '2026-12-29', sort_order: 1, status: 'pending' },
      { id: 3, title: 'Day 1 Second', booking_date: '2026-12-28', sort_order: 2, status: 'confirmed' },
      { id: 4, title: 'Day 1 First', booking_date: '2026-12-28', sort_order: 1, status: 'confirmed' }
    ];

    const html = generateHtml('Yunnan Trip 2026', '', sampleLocations, unsortedBookings);
    const idx1 = html.indexOf('Day 1 First');
    const idx2 = html.indexOf('Day 1 Second');
    const idx3 = html.indexOf('Day 2 Booking');
    const idx4 = html.indexOf('Undated Booking');

    expect(idx1).toBeGreaterThan(-1);
    expect(idx1).toBeLessThan(idx2);
    expect(idx2).toBeLessThan(idx3);
    expect(idx3).toBeLessThan(idx4);
  });

  it('formats multi-night hotel bookings and covers gaps in sections 02 and 05', () => {
    const hotelBookings = [
      {
        id: 20,
        title: '丽江古城都泊林·浮光集',
        booking_type: 'hotel',
        booking_date: '2026-12-28',
        end_date: '2026-12-30',
        status: 'confirmed',
        cost_cny: '1200.00'
      }
    ];

    const html = generateHtml('Yunnan Trip 2026', '', sampleLocations, hotelBookings);
    const scheduleSection = html.slice(
      html.indexOf('id="sec-schedule"'),
      html.indexOf('id="sec-itinerary"')
    );
    const accommodationSection = html.slice(
      html.indexOf('id="sec-accommodation"'),
      html.indexOf('id="sec-destinations"')
    );

    expect(html).toContain('2026-12-28 → 2026-12-30 (2 nights)');
    expect(scheduleSection).toContain('丽江古城都泊林·浮光集');
    expect(scheduleSection).not.toContain('badge-warn">Missing</span>');
    expect(accommodationSection).not.toContain('Missing accommodation');
    expect(accommodationSection).not.toContain('badge-warn">Missing</span>');
  });
});
