import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MapView from '../Map';

describe('MapView Search on Map', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders search input on map', () => {
    render(<MapView locations={[]} />);
    expect(screen.getByPlaceholderText(/Search map/i)).toBeInTheDocument();
  });

  it('fetches and displays search results for Chinese locations like 喜洲古镇', async () => {
    const mockResults = [
      {
        place_id: 12345,
        lat: '25.8565',
        lon: '100.1300',
        name: '喜洲古镇',
        display_name: '喜洲古镇, 大理市, 云南省, 中国'
      }
    ];

    window.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResults
    });

    const handleSearchResultSelect = vi.fn();
    render(<MapView locations={[]} onSearchResultSelect={handleSearchResultSelect} />);

    const searchInput = screen.getByPlaceholderText(/Search map/i);
    fireEvent.change(searchInput, { target: { value: '喜洲古镇' } });

    const searchButton = screen.getByTitle('Search destination');
    fireEvent.click(searchButton);

    await waitFor(() => {
      expect(screen.getByText('喜洲古镇, 大理市, 云南省, 中国')).toBeInTheDocument();
    });

    // Clicking the result item selects it
    fireEvent.click(screen.getByText('喜洲古镇, 大理市, 云南省, 中国'));

    expect(handleSearchResultSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '喜洲古镇',
        address: '喜洲古镇, 大理市, 云南省, 中国',
        lat: 25.8565,
        lng: 100.1300
      })
    );
  });

  it('falls back to base name when query with 古镇 suffix yields no direct results (e.g. 双廊古镇 -> 双廊)', async () => {
    window.fetch = vi.fn().mockImplementation((url) => {
      if (url.includes(encodeURIComponent('双廊古镇'))) {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url.includes(encodeURIComponent('双廊'))) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              place_id: 99999,
              lat: '25.9183',
              lon: '100.1914',
              name: '双廊',
              display_name: '双廊, 大理市, 大理白族自治州, 云南省, 671009, 中国'
            }
          ]
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });

    const handleSearchResultSelect = vi.fn();
    render(<MapView locations={[]} onSearchResultSelect={handleSearchResultSelect} />);

    const searchInput = screen.getByPlaceholderText(/Search map/i);
    fireEvent.change(searchInput, { target: { value: '双廊古镇' } });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText('双廊, 大理市, 大理白族自治州, 云南省, 671009, 中国')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('双廊, 大理市, 大理白族自治州, 云南省, 671009, 中国'));

    expect(handleSearchResultSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '双廊',
        address: '双廊, 大理市, 大理白族自治州, 云南省, 671009, 中国',
        lat: 25.9183,
        lng: 100.1914
      })
    );
  });

  it('handles search not found gracefully', async () => {
    window.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => []
    });

    render(<MapView locations={[]} />);

    const searchInput = screen.getByPlaceholderText(/Search map/i);
    fireEvent.change(searchInput, { target: { value: 'UnknownPlaceXYZ' } });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText(/No locations found/i)).toBeInTheDocument();
    });
  });

  it('switches to Gemini + Google Search provider and shows error when API key is missing', async () => {
    vi.stubEnv('VITE_GEMINI_API_KEY', '');
    render(<MapView locations={[]} />);

    const providerSelect = screen.getByLabelText('Search provider');
    fireEvent.change(providerSelect, { target: { value: 'gemini' } });

    expect(screen.getByLabelText(/Convert GCJ-02/i)).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search map/i);
    fireEvent.change(searchInput, { target: { value: '双廊古镇' } });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText(/Missing VITE_GEMINI_API_KEY/i)).toBeInTheDocument();
    });

    vi.unstubAllEnvs();
  });

  it('fetches and selects results from Gemini + Google Search Grounding', async () => {
    vi.stubEnv('VITE_GEMINI_API_KEY', 'test-key');

    window.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    {
                      name: '双廊古镇',
                      display_name: '双廊古镇, 大理市, 云南省, 中国',
                      lat: 25.915,
                      lon: 100.1927
                    }
                  ])
                }
              ]
            }
          }
        ]
      })
    });

    const handleSearchResultSelect = vi.fn();
    render(<MapView locations={[]} onSearchResultSelect={handleSearchResultSelect} />);

    fireEvent.change(screen.getByLabelText('Search provider'), { target: { value: 'gemini' } });
    fireEvent.change(screen.getByPlaceholderText(/Search map/i), { target: { value: '双廊古镇' } });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText('双廊古镇, 大理市, 云南省, 中国')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('双廊古镇, 大理市, 云南省, 中国'));

    expect(handleSearchResultSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        name: '双廊古镇',
        address: '双廊古镇, 大理市, 云南省, 中国',
        lat: 25.915,
        lng: 100.1927
      })
    );

    vi.unstubAllEnvs();
  });

  it('fetches and converts GCJ-02 results from Amap (Apify) provider', async () => {
    window.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 'apify-0-25.7072-100.2808',
          name: '理想邦',
          display_name: '理想邦, 大理市海东镇',
          lat: 25.7072,
          lon: 100.2808
        }
      ]
    });

    const handleSearchResultSelect = vi.fn();
    render(<MapView locations={[]} onSearchResultSelect={handleSearchResultSelect} />);

    fireEvent.change(screen.getByLabelText('Search provider'), { target: { value: 'apify' } });
    fireEvent.change(screen.getByPlaceholderText(/Search map/i), { target: { value: '理想邦' } });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText('理想邦, 大理市海东镇')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('理想邦, 大理市海东镇'));

    expect(handleSearchResultSelect).toHaveBeenCalledTimes(1);
    const selected = handleSearchResultSelect.mock.calls[0][0];
    expect(selected.name).toBe('理想邦');
    // Converted from GCJ-02 to WGS-84
    expect(selected.lat).not.toBe(25.7072);
    expect(selected.lng).not.toBe(100.2808);
  });

  it('fetches and converts grounded results from Smart (AI + Grounded) provider', async () => {
    window.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        provider: 'amap',
        needsGcj02: true,
        extracted: { raw_mention: '理想邦', city: '大理', is_china: true },
        results: [
          {
            place_id: 'apify-0-25.7072-100.2808',
            name: '理想邦',
            display_name: '理想邦, 大理市海东镇',
            lat: 25.7072,
            lon: 100.2808
          }
        ]
      })
    });

    const handleSearchResultSelect = vi.fn();
    render(<MapView locations={[]} onSearchResultSelect={handleSearchResultSelect} />);

    fireEvent.change(screen.getByLabelText('Search provider'), { target: { value: 'smart' } });
    fireEvent.change(screen.getByPlaceholderText(/Search map/i), {
      target: { value: 'Building 9, Lixiangbang, Haidong, Dali' }
    });
    fireEvent.click(screen.getByTitle('Search destination'));

    await waitFor(() => {
      expect(screen.getByText('理想邦, 大理市海东镇')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('理想邦, 大理市海东镇'));

    expect(handleSearchResultSelect).toHaveBeenCalledTimes(1);
    const selected = handleSearchResultSelect.mock.calls[0][0];
    expect(selected.name).toBe('理想邦');
    expect(selected.lat).not.toBe(25.7072);
  });
});
