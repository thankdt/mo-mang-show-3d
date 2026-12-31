import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEAT_GROUPS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { getOfficialPresetDisplayName, resolveOfficialTamDaoTier } from '@/utils/seatPricing';
import type { TicketTier } from '@/types/venue';

describe('Mơ Màng Show Digital Twin — 869-Seat & 44-Group Data Integrity', () => {
  it('contains exactly 869 unique simulated seats with zero duplicate IDs (A1-36 & E0-29..32 removed, 12 A2 front chairs + 18 A5)', () => {
    expect(ALL_SEATS.length).toBe(869);
    const idSet = new Set(ALL_SEATS.map((s) => s.id));
    expect(idSet.size).toBe(869);
    const a5Seats = ALL_SEATS.filter((s) => s.groupCode === 'A5');
    expect(a5Seats.length).toBe(18);
    expect(a5Seats[0].id).toBe('A5-01');
    expect(a5Seats[17].id).toBe('A5-18');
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
    expect(SEAT_GROUPS).not.toContain('LV');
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

  it('keeps Khu A1 (2 front rows / 35 seats without A1-36) and places Khu A2 (A2-01..A2-12) directly behind A1 above LƯỚI VÕNG', () => {
    const a1Seats = ALL_SEATS.filter((s) => s.groupCode === 'A1');
    const a2Seats = ALL_SEATS.filter((s) => s.groupCode === 'A2');
    const lvSeats = ALL_SEATS.filter((s) => s.groupCode === 'LV');
    expect(a1Seats.length).toBe(35);
    expect(SEATS_BY_ID['A1-36']).toBeUndefined();
    expect(a2Seats.length).toBe(12);
    expect(lvSeats.length).toBe(0);
    expect(a2Seats[0].id).toBe('A2-01');
    expect(a2Seats[11].id).toBe('A2-12');
    expect(new Set(a1Seats.map((s) => s.zoneLabel))).toEqual(new Set(['A1']));
    expect(new Set(a2Seats.map((s) => s.zoneLabel))).toEqual(new Set(['A2']));
    expect(new Set(a2Seats.map((s) => s.seatType))).toEqual(new Set(['hammock-beanbag']));
    expect(new Set(a2Seats.map((s) => s.tier))).toEqual(new Set(['VVIP']));
    expect(a2Seats[0].position.z).toBeCloseTo(4.12, 2);
    expect(a2Seats[0].map2D.y).toBeCloseTo(260.5, 1);
    expect(new Set(a1Seats.map((s) => s.rowIndex))).toEqual(new Set([0, 1]));
  });

  it('gives E0 (28 VIP seats without E0-29..32) and E1 (32 seats with 13,14,27,28,29 Standard) exact official tiers', () => {
    const e0Seats = ALL_SEATS.filter((s) => s.groupCode === 'E0');
    const e1Seats = ALL_SEATS.filter((s) => s.groupCode === 'E1');
    expect(e0Seats.length).toBe(28);
    expect(SEATS_BY_ID['E0-28']).toBeDefined();
    expect(SEATS_BY_ID['E0-29']).toBeUndefined();
    expect(SEATS_BY_ID['E0-30']).toBeUndefined();
    expect(SEATS_BY_ID['E0-31']).toBeUndefined();
    expect(SEATS_BY_ID['E0-32']).toBeUndefined();
    expect(e1Seats.length).toBe(32);
    expect(new Set(e0Seats.map((s) => s.seatType))).toEqual(new Set(['orange-shell']));
    expect(new Set(e1Seats.map((s) => s.seatType))).toEqual(new Set(['orange-shell']));
    expect(new Set(e0Seats.map((s) => s.tier))).toEqual(new Set(['VIP']));
    const e1StandardIds = e1Seats.filter((s) => s.tier === 'Standard').map((s) => s.seatNumber);
    expect(e1StandardIds).toEqual([13, 14, 27, 28, 29]);
  });

  it('matches all 3 official NEW Tam Đảo 2D seating plan tier presets (MƠ MÀNG / MỘNG MƠ / VƯƠNG VẤN)', () => {
    const countPreset = (activeTiers: TicketTier[]) => {
      const counts: Record<TicketTier, number> = { VVIP: 0, VIP: 0, Standard: 0, Economy: 0 };
      for (const s of ALL_SEATS) {
        counts[resolveOfficialTamDaoTier(s, activeTiers)] += 1;
      }
      return counts;
    };

    const twoTier: TicketTier[] = ['VIP', 'Standard'];
    const threeTier: TicketTier[] = ['VIP', 'Standard', 'Economy'];
    const fourTier: TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'];

    expect(getOfficialPresetDisplayName(twoTier)).toBe('MƠ MÀNG');
    expect(getOfficialPresetDisplayName(threeTier)).toBe('MỘNG MƠ');
    expect(getOfficialPresetDisplayName(fourTier)).toBe('VƯƠNG VẤN');

    expect(countPreset(twoTier)).toEqual({ VVIP: 0, VIP: 472, Standard: 397, Economy: 0 });
    expect(countPreset(threeTier)).toEqual({ VVIP: 0, VIP: 472, Standard: 325, Economy: 72 });
    expect(countPreset(fourTier)).toEqual({ VVIP: 47, VIP: 425, Standard: 339, Economy: 58 });

    // Key edge-seat spot checks verified directly from official NEW PNGs
    expect(SEATS_BY_ID['A3-01'].tier).toBe('Standard');
    expect(SEATS_BY_ID['A3-10'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B4-26'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B4-27'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B4-36'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B4-37'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B4-25'].tier).toBe('VIP');
    expect(SEATS_BY_ID['B7-05'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B7-06'].tier).toBe('VIP');
    expect(SEATS_BY_ID['B8-05'].tier).toBe('Standard');
    expect(SEATS_BY_ID['B8-06'].tier).toBe('VIP');
    expect(SEATS_BY_ID['D3-11'].tier).toBe('VIP');
    expect(SEATS_BY_ID['D3-12'].tier).toBe('VIP');
    expect(SEATS_BY_ID['D4-11'].tier).toBe('Standard');
    expect(SEATS_BY_ID['D8-12'].tier).toBe('Standard');
    expect(SEATS_BY_ID['E7-01'].tier).toBe('VIP');
    expect(SEATS_BY_ID['E10-01'].tier).toBe('VIP');
    expect(SEATS_BY_ID['E11-01'].tier).toBe('Standard');
    expect(resolveOfficialTamDaoTier(SEATS_BY_ID['E12-01'], threeTier)).toBe('Economy');
    expect(resolveOfficialTamDaoTier(SEATS_BY_ID['E12-01'], fourTier)).toBe('Standard');
  });

  it('has showcase reference seats A1-10 & A2-06 available initially across all official upcoming shows', () => {
    expect(SEATS_BY_ID['A1-10']).toBeDefined();
    expect(SEATS_BY_ID['A2-06']).toBeDefined();
    expect(SEATS_BY_ID['LV-04']).toBeUndefined();
    expect(DEMO_SHOWS.length).toBeGreaterThanOrEqual(5);
    for (const show of DEMO_SHOWS) {
      expect(show.posterImage).toBeTruthy();
      const statuses = buildInitialShowStatuses(show.soldSeedOffset);
      expect(statuses['A1-10']).toBe('available');
      expect(statuses['A2-06']).toBe('available');
    }
  });

  it('exposes all 10 bottom camera presets (including zone-a1 & zone-a2) and places hero stage pine clearly on stage left', () => {
    expect(CAMERA_PRESETS.length).toBe(10);
    expect(CAMERA_PRESETS.some((p) => p.id === 'zone-a1')).toBe(true);
    expect(CAMERA_PRESETS.some((p) => p.id === 'zone-a2')).toBe(true);
    expect(VENUE_CONFIG.heroPines.length).toBeGreaterThanOrEqual(4);
    const stagePine = VENUE_CONFIG.heroPines.find((p) => p.id === 'pine-stage-hero');
    expect(stagePine).toBeDefined();
    expect(stagePine!.x).toBeLessThan(-2.0);
  });

  it('prioritizes 2D seat map on mobile after show selection and switches smoothly to 3D on demand', () => {
    const store = useVenueStore.getState();
    expect(store.mobileViewMode).toBe('2d');
    store.setMobileViewMode('3d');
    expect(useVenueStore.getState().mobileViewMode).toBe('3d');
    store.selectShow(DEMO_SHOWS[1].id);
    expect(useVenueStore.getState().mobileViewMode).toBe('2d');
    expect(useVenueStore.getState().sidebarTab).toBe('map');
    store.enterSeatView('A1-10');
    expect(useVenueStore.getState().mobileViewMode).toBe('3d');
    expect(useVenueStore.getState().cameraMode).toBe('seat-view');
    store.setMobileViewMode('2d');
    expect(useVenueStore.getState().mobileViewMode).toBe('2d');
    expect(useVenueStore.getState().cameraMode).toBe('overview');
  });
});
