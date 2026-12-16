import { describe, it, expect } from 'vitest';
import { gcj02ToWgs84 } from '../utils/coordTransform';

describe('gcj02ToWgs84', () => {
  it('returns coordinates outside China unchanged', () => {
    const sg = { lat: 1.3521, lng: 103.8198 };
    const result = gcj02ToWgs84(sg.lat, sg.lng);
    expect(result).toEqual(sg);
  });

  it('converts GCJ-02 coordinates inside China to WGS-84', () => {
    // Shuanglang, Dali (GCJ-02 approx)
    const gcj = { lat: 25.915, lng: 100.193 };
    const wgs = gcj02ToWgs84(gcj.lat, gcj.lng);

    expect(wgs.lat).not.toBe(gcj.lat);
    expect(wgs.lng).not.toBe(gcj.lng);
    expect(Math.abs(wgs.lat - gcj.lat)).toBeLessThan(0.01);
    expect(Math.abs(wgs.lng - gcj.lng)).toBeLessThan(0.01);
  });
});
