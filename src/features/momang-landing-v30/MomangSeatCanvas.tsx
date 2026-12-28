import { useEffect, useRef } from 'react';
import { ALL_SEATS } from '@/data/seatsData';
import type { TicketTier } from '@/types/venue';

export interface MomangSeatCanvasProps {
  activeTier: TicketTier | null;
  onSelectTier?: (tier: TicketTier | null) => void;
}

const TIER_COLORS: Record<TicketTier, string> = {
  VVIP: '#E03E6D',
  VIP: '#E8942A',
  Standard: '#3E7CE8',
  Economy: '#1FA696',
};

// Tight calibrated architectural crop around all 869 real Mơ Màng seats (eliminates top blank void!)
const CROP_MIN_X = 2;
const CROP_MAX_X = 626;
const CROP_MIN_Y = 38;
const CROP_MAX_Y = 456;
const CROP_W = CROP_MAX_X - CROP_MIN_X;
const CROP_H = CROP_MAX_Y - CROP_MIN_Y;

const CANVAS_W = 800;
const CANVAS_H = 548;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Tight, Crisp Architectural 869-Seat Interactive Map on Warm Ivory Paper (#F4EEE3).
 * Plots ALL 869 REAL Mơ Màng Show Tam Đảo seat coordinates with sleek architectural stage podium.
 */
export function MomangSeatCanvas({ activeTier, onSelectTier }: MomangSeatCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Morning mist lavender-ivory architectural paper plate (synced with Tam Đảo cover)
    ctx.fillStyle = '#F5F3FA';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const padX = 24;
    const padY = 20;
    const scale = Math.min((CANVAS_W - padX * 2) / CROP_W, (CANVAS_H - padY * 2) / CROP_H);
    const ox = (CANVAS_W - CROP_W * scale) / 2;
    const oy = (CANVAS_H - CROP_H * scale) / 2;

    const tx = (wx: number) => ox + (wx - CROP_MIN_X) * scale;
    const ty = (wy: number) => oy + (wy - CROP_MIN_Y) * scale;

    // Subtle architectural walkway bands
    ctx.fillStyle = '#E8E4F3';
    drawRoundedRect(ctx, tx(248), ty(212), 262 * scale, 15 * scale, 5);
    ctx.fill();
    drawRoundedRect(ctx, tx(192), ty(320), 336 * scale, 10 * scale, 4);
    ctx.fill();
    drawRoundedRect(ctx, tx(72), ty(278), 108 * scale, 11 * scale, 4);
    ctx.fill();

    // LƯỚI VÕNG architectural deck between A2 & B1-B4
    ctx.fillStyle = '#E2DCF0';
    ctx.strokeStyle = '#C2BBE0';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, tx(272), ty(268), 178 * scale, 16 * scale, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4F557A';
    ctx.font = `600 ${Math.max(8.5, 8.8 * scale)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LƯỚI VÕNG', tx(361), ty(276));

    // Sleek Minimalist Architectural Stage Podium (Deep Tam Đảo Twilight Indigo)
    ctx.save();
    const stageW = 148 * scale;
    const stageH = 66 * scale;
    const stageX = tx(344) - stageW / 2;
    const stageY = ty(102);

    ctx.shadowColor = 'rgba(13, 17, 40, 0.22)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#141A3B';
    drawRoundedRect(ctx, stageX, stageY, stageW, stageH, 16);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Hairline sunset-peach rim inside podium
    ctx.strokeStyle = 'rgba(248, 200, 168, 0.42)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, stageX + 3, stageY + 3, stageW - 6, stageH - 6, 13);
    ctx.stroke();

    // Subtle architectural fore-stage steps
    ctx.fillStyle = '#D2CDE4';
    for (let i = 0; i < 3; i++) {
      const stepW = (52 + i * 8) * scale;
      drawRoundedRect(ctx, tx(344) - stepW / 2, stageY + stageH + (4 + i * 7) * scale, stepW, 4.5 * scale, 2);
      ctx.fill();
    }

    // Crisp stage label
    ctx.fillStyle = '#FFFBF8';
    ctx.font = `700 ${Math.max(11, 12.2 * scale)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SÂN KHẤU', tx(344), stageY + stageH * 0.42);

    ctx.fillStyle = '#F8C8A8';
    ctx.font = `500 ${Math.max(8, 8.2 * scale)}px Montserrat, system-ui, sans-serif`;
    ctx.fillText('TAM ĐẢO · 360°', tx(344), stageY + stageH * 0.7);
    ctx.restore();

    // Crisp subtle zone labels
    const labels: Array<[string, number, number]> = [
      ['KHU LƯỚI', 170, 136],
      ['A1 · A2', 355, 220],
      ['A3–A5', 180, 219],
      ['A6', 88, 236],
      ['A7–A9', 446, 92],
      ['TẦNG 1 · C', 498, 86],
      ['D3–D10', 574, 42],
      ['B7–B12', 36, 134],
      ['E7–E12', 120, 449],
      ['E0–E5', 360, 450],
    ];
    ctx.fillStyle = '#5D648A';
    ctx.font = `600 ${Math.max(8, 8.2 * scale)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (const [text, wx, wy] of labels) {
      ctx.fillText(text, tx(wx), ty(wy));
    }

    // Plot ALL 869 REAL SEATS — crisp & structured!
    const seatSize = Math.max(4.0, 5.1 * scale);
    const half = seatSize / 2;

    for (const seat of ALL_SEATS) {
      const isMatch = !activeTier || seat.tier === activeTier;
      if (activeTier && isMatch) continue;
      const cx = tx(seat.map2D.x);
      const cy = ty(seat.map2D.y);
      // Keep structural silhouette gently visible (0.28) instead of disappearing into ghost dots
      ctx.globalAlpha = activeTier ? 0.26 : 0.96;
      ctx.fillStyle = TIER_COLORS[seat.tier];
      drawRoundedRect(ctx, cx - half, cy - half, seatSize, seatSize, 1.9);
      ctx.fill();
    }

    if (activeTier) {
      const hiSize = seatSize * 1.18;
      const hiHalf = hiSize / 2;
      ctx.globalAlpha = 1;
      ctx.fillStyle = TIER_COLORS[activeTier];
      ctx.shadowColor = `${TIER_COLORS[activeTier]}55`;
      ctx.shadowBlur = 6;
      for (const seat of ALL_SEATS) {
        if (seat.tier !== activeTier) continue;
        const cx = tx(seat.map2D.x);
        const cy = ty(seat.map2D.y);
        drawRoundedRect(ctx, cx - hiHalf, cy - hiHalf, hiSize, hiSize, 2.2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }, [activeTier]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectTier) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const py = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    const padX = 24;
    const padY = 20;
    const scale = Math.min((CANVAS_W - padX * 2) / CROP_W, (CANVAS_H - padY * 2) / CROP_H);
    const ox = (CANVAS_W - CROP_W * scale) / 2;
    const oy = (CANVAS_H - CROP_H * scale) / 2;

    let closestTier: TicketTier | null = null;
    let bestDist = 18;
    for (const seat of ALL_SEATS) {
      const sx = ox + (seat.map2D.x - CROP_MIN_X) * scale;
      const sy = oy + (seat.map2D.y - CROP_MIN_Y) * scale;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestDist) {
        bestDist = d;
        closestTier = seat.tier;
      }
    }
    if (closestTier) {
      onSelectTier(activeTier === closestTier ? null : closestTier);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className="mmv30-seat-canvas"
      aria-label="Sơ đồ 869 ghế thật Mơ Màng Show Tam Đảo"
    />
  );
}
