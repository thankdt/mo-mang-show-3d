import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEAT_GROUPS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';

describe('Mơ Màng Show Digital Twin — 868-Seat & 44-Group Data Integrity', () => {
  it('contains exactly 868 unique simulated seats with zero duplicate IDs', () => {
    expect(ALL_SEATS.length).toBe(868);
    const idSet = new Set(ALL_SEATS.map((s) => s.id));
    expect(idSet.size).toBe(868);
  });

  it('covers all 44 specified seat groups (A1-A9, B1-B12, C, D1-D10, E0-E5, E7-E12)', () => {
    const expectedGroups = [
      'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9',
      'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12',
      'C',
      'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10',
      'E0', 'E1', 'E2', 'E3', 'E4', 'E5',
      'E7', 'E8', 'E9', 'E10', 'E11', 'E12',
    ];
    expect(SEAT_GROUPS.length).toBe(44);
    for (const g of expectedGroups) {
      expect(SEAT_GROUPS).toContain(g);
    }
  });

  it('places seats across genuine multi-level elevations rather than a single flat plane', () => {
    const elevations = new Set(ALL_SEATS.map((s) => s.elevation));
    expect(elevations.size).toBeGreaterThan(20);
    const minY = Math.min(...ALL_SEATS.map((s) => s.elevation));
    const maxY = Math.max(...ALL_SEATS.map((s) => s.elevation));
    expect(maxY - minY).toBeGreaterThan(6.0);
  });

  it('assigns valid eye-level camera coordinates above each seat looking toward stage', () => {
    for (const seat of ALL_SEATS) {
      expect(seat.eyePosition.y).toBeGreaterThan(seat.position.y + 0.6);
      expect(seat.distanceToStage).toBeGreaterThan(4.5);
      expect(seat.map2D.x).toBeGreaterThan(5);
      expect(seat.map2D.x).toBeLessThan(635);
      expect(seat.map2D.y).toBeGreaterThan(30);
      expect(seat.map2D.y).toBeLessThan(455);
    }
  });

  it('uses distinct chair asset types across venue zones (not one single chair model)', () => {
    const types = new Set(ALL_SEATS.map((s) => s.seatType));
    expect(types.has('orange-shell')).toBe(true);
    expect(types.has('white-ornate')).toBe(true);
    expect(types.has('director-fold')).toBe(true);
    expect(types.has('hammock-beanbag')).toBe(true);
    expect(types.has('bench-cushion')).toBe(true);
  });

  it('has showcase reference seat A1-10 available initially across all official upcoming shows', () => {
    expect(SEATS_BY_ID['A1-10']).toBeDefined();
    expect(DEMO_SHOWS.length).toBeGreaterThanOrEqual(5);
    for (const show of DEMO_SHOWS) {
      expect(show.posterImage).toBeTruthy();
      const statuses = buildInitialShowStatuses(show.soldSeedOffset);
      expect(statuses['A1-10']).toBe('available');
    }
  });

  it('exposes all 9 bottom camera presets and valid stage configuration', () => {
    expect(CAMERA_PRESETS.length).toBe(9);
    expect(VENUE_CONFIG.heroPines.length).toBeGreaterThanOrEqual(4);
  });
});
