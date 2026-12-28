import { useId, useMemo } from 'react';
import { ALL_SEATS } from '@/data/seatsData';
import type { ShowEvent, TicketTier } from '@/types/venue';
import { assetUrl } from '@/utils/assetUrl';
import {
  getEffectiveSeatPricing,
  getOfficialPresetDisplayName,
  getShowActiveTiers,
  getShowTierColor,
} from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW } from '@/utils/showLifecycle';

export interface MomangOfficial2DMapSvgProps {
  /** Reference show used to resolve accurate tier colors (Special vs Regular) */
  referenceShow?: ShowEvent | null;
  /** Optional hovered/locked tier to spotlight on the official 2D floorplan */
  activeTier?: TicketTier | null;
  /** Optional CSS className for outer SVG */
  className?: string;
  /** Optional inline style (e.g. zoom width in Lightbox) */
  style?: React.CSSProperties;
  onClick?: () => void;
}

const STAR_PARTICLES: Array<{ x: number; y: number; r: number; o: number }> = [
  { x: 24, y: 26, r: 1.1, o: 0.7 },
  { x: 76, y: 42, r: 0.9, o: 0.55 },
  { x: 132, y: 22, r: 1.3, o: 0.8 },
  { x: 186, y: 54, r: 0.8, o: 0.5 },
  { x: 238, y: 32, r: 1.2, o: 0.75 },
  { x: 282, y: 48, r: 1.0, o: 0.65 },
  { x: 408, y: 28, r: 1.2, o: 0.75 },
  { x: 452, y: 52, r: 0.9, o: 0.6 },
  { x: 504, y: 22, r: 1.1, o: 0.7 },
  { x: 618, y: 32, r: 1.0, o: 0.65 },
  { x: 46, y: 92, r: 1.0, o: 0.5 },
  { x: 148, y: 98, r: 1.1, o: 0.6 },
  { x: 242, y: 88, r: 0.9, o: 0.55 },
  { x: 440, y: 74, r: 1.0, o: 0.55 },
  { x: 30, y: 342, r: 1.1, o: 0.55 },
  { x: 66, y: 386, r: 0.9, o: 0.45 },
  { x: 28, y: 432, r: 1.2, o: 0.6 },
  { x: 172, y: 332, r: 0.9, o: 0.45 },
  { x: 608, y: 332, r: 1.1, o: 0.55 },
  { x: 586, y: 422, r: 1.0, o: 0.5 },
];

/**
 * Pure Infinite-Resolution Vector SVG of the Official Mơ Màng Show 2D Floorplan.
 * 1:1 synchronized with InteractiveSeatMap2D (same 869 coordinates, crisp vector seat numbers,
 * cloud stage photo, TẦNG 1 C, LƯỚI VÕNG, KHU LƯỚI) — stays razor-sharp even at 350%+ zoom!
 */
export function MomangOfficial2DMapSvg({
  referenceShow,
  activeTier = null,
  className,
  style,
  onClick,
}: MomangOfficial2DMapSvgProps) {
  const uid = useId().replace(/:/g, '');
  const show = referenceShow ?? EMPTY_UPCOMING_SHOW;
  const stagePhotoUrl = assetUrl('images/official/gallery-05-twilight-wide.webp');
  const activeTiers = useMemo(() => getShowActiveTiers(show), [show]);
  const officialPresetLabel = getOfficialPresetDisplayName(activeTiers);
  const hasVVIP = activeTiers.includes('VVIP');

  const seatItems = useMemo(
    () =>
      ALL_SEATS.map((seat) => {
        const eff = getEffectiveSeatPricing(show, seat);
        return {
          id: seat.id,
          x: seat.map2D.x,
          y: seat.map2D.y,
          seatNumber: seat.seatNumber,
          tier: eff.tier,
          color: getShowTierColor(show, eff.tier),
        };
      }),
    [show],
  );

  const bgGradId = `mmv30MapBg-${uid}`;
  const beamId = `mmv30StageBeam-${uid}`;
  const overlayId = `mmv30StageOv-${uid}`;
  const stairsId = `mmv30WoodStairs-${uid}`;
  const cloudClipId = `mmv30CloudClip-${uid}`;

  return (
    <svg
      viewBox="2 0 624 454"
      className={className}
      style={style}
      role="img"
      aria-label="Sơ đồ 2D gốc 869 vị trí thật Mơ Màng Show Tam Đảo"
      onClick={onClick}
    >
      <defs>
        <linearGradient id={bgGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#061A5E" />
          <stop offset="52%" stopColor="#072074" />
          <stop offset="100%" stopColor="#04103B" />
        </linearGradient>
        <radialGradient id={beamId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.26" />
          <stop offset="52%" stopColor="#1D4ED8" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#072074" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={overlayId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F172A" stopOpacity="0.12" />
          <stop offset="65%" stopColor="#1E140B" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#0B0908" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id={stairsId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#855830" />
          <stop offset="100%" stopColor="#5C3B1E" />
        </linearGradient>
        <clipPath id={cloudClipId}>
          <path d="M292 174 C272 174 260 159 262 143 C264 128 276 118 290 118 C293 101 309 88 329 90 C340 78 364 78 376 92 C394 90 410 102 412 119 C426 121 436 134 434 148 C432 164 418 175 400 174 C389 182 371 183 358 177 C344 184 323 183 312 176 C305 178 298 176 292 174 Z" />
        </clipPath>
      </defs>

      {/* Starry Midnight-Blue Official Canvas */}
      <rect x="2" y="0" width="624" height="454" fill={`url(#${bgGradId})`} />
      <circle cx="348" cy="126" r="240" fill={`url(#${beamId})`} />
      {STAR_PARTICLES.map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r={p.r} fill="#DBEAFE" opacity={p.o} />
      ))}

      {/* Crisp Header Bar: Cloud Logo + Vector Title + Plan Badge */}
      <g opacity="0.96">
        <image
          href={assetUrl('images/brand/logo-momang.png')}
          x="12"
          y="6"
          width="68"
          height="41"
          preserveAspectRatio="xMidYMid meet"
        />
        <text
          x="314"
          y="31"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Montserrat, -apple-system, BlinkMacSystemFont, sans-serif"
          fontSize="17"
          fontWeight="800"
          letterSpacing="1.6"
        >
          SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW
        </text>
        <rect
          x="534"
          y="14"
          width="82"
          height="24"
          rx="6"
          fill="#071952"
          fillOpacity="0.82"
          stroke="#F9DE91"
          strokeOpacity="0.65"
          strokeWidth="0.95"
        />
        <text
          x="575"
          y="29.5"
          textAnchor="middle"
          fill="#F9DE91"
          fontFamily="Montserrat, -apple-system, BlinkMacSystemFont, sans-serif"
          fontSize="10"
          fontWeight="800"
          letterSpacing="0.8"
        >
          {officialPresetLabel}
        </text>
      </g>

      {/* Architectural Connecting Walkways */}
      <rect x="150" y="218" width="14" height="58" rx="2.5" fill="#6D4724" opacity="0.96" />
      <text
        x="157"
        y="247"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.4"
        fontWeight="800"
        letterSpacing="0.5"
        transform="rotate(-90 157 247)"
      >
        CỔNG CHÍNH
      </text>

      <rect x="74" y="280" width="84" height="12" rx="2" fill="#2A5BD0" opacity="0.92" />
      <text x="116" y="288.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
        LỐI ĐI
      </text>

      <rect x="166" y="321" width="398" height="10" rx="2" fill="#2A5BD0" opacity="0.92" />
      <text x="220" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
        LỐI ĐI
      </text>
      <text x="382" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
        LỐI ĐI
      </text>
      <text x="514" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
        LỐI ĐI
      </text>
      <rect x="548" y="321" width="18" height="44" rx="2" fill="#2A5BD0" opacity="0.92" />

      <rect x="524" y="46" width="9" height="170" rx="2" fill="#2A5BD0" opacity="0.92" />
      <text
        x="528.5"
        y="124"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.2"
        fontWeight="800"
        letterSpacing="0.4"
        transform="rotate(-90 528.5 124)"
      >
        SÂN CẦN MỘNG MƠ
      </text>

      {/* Stage Cloud with Real Photo + Wooden Stairs */}
      <rect
        x="326"
        y="176"
        width="44"
        height="44"
        rx="2"
        fill={`url(#${stairsId})`}
        stroke="#E8B951"
        strokeWidth="0.7"
      />
      {[183, 189, 195, 201, 207, 213].map((sy) => (
        <line key={sy} x1="327" y1={sy} x2="369" y2={sy} stroke="#3B2410" strokeWidth="0.8" opacity="0.7" />
      ))}

      <g clipPath={`url(#${cloudClipId})`}>
        <image
          href={stagePhotoUrl}
          x="258"
          y="76"
          width="180"
          height="112"
          preserveAspectRatio="xMidYMid slice"
        />
        <rect x="258" y="76" width="180" height="112" fill={`url(#${overlayId})`} />
      </g>
      <path
        d="M292 174 C272 174 260 159 262 143 C264 128 276 118 290 118 C293 101 309 88 329 90 C340 78 364 78 376 92 C394 90 410 102 412 119 C426 121 436 134 434 148 C432 164 418 175 400 174 C389 182 371 183 358 177 C344 184 323 183 312 176 C305 178 298 176 292 174 Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.4"
      />
      <text
        x="348"
        y="167"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13"
        fontWeight="900"
        letterSpacing="0.8"
        style={{ paintOrder: 'stroke', stroke: '#0F172A', strokeWidth: '2.5px' }}
      >
        SÂN KHẤU
      </text>

      {/* Main White Promenade */}
      <rect x="166" y="218" width="444" height="13" rx="2.5" fill="#F8FAFC" opacity="0.97" />
      <text x="272" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="900" letterSpacing="1.1">
        LỐI ĐI
      </text>
      <text x="488" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="900" letterSpacing="1.1">
        LỐI ĐI
      </text>

      {/* Left Zones: B12–B7 + BỒN HOA, A6, KHU LƯỚI A3, A4–A5 */}
      <rect x="6" y="143" width="62" height="140" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <rect x="8.5" y="251.5" width="28" height="14.5" rx="2" fill="#072276" stroke="#60A5FA" strokeWidth="0.7" />
      <text x="22.5" y="260.8" textAnchor="middle" fill="#FFFFFF" fontSize="4.9" fontWeight="800">
        BỒN HOA
      </text>
      {[
        { lbl: 'B12', x: 12 },
        { lbl: 'B11', x: 22 },
        { lbl: 'B10', x: 32 },
        { lbl: 'B9', x: 42 },
        { lbl: 'B8', x: 52 },
        { lbl: 'B7', x: 62 },
      ].map((col) => (
        <text key={col.lbl} x={col.x} y="276.5" textAnchor="middle" fill="#DBEAFE" fontSize="5.4" fontWeight="800">
          {col.lbl}
        </text>
      ))}

      <rect x="76" y="143" width="24" height="87" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <text x="88" y="226.5" textAnchor="middle" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
        A6
      </text>

      <rect x="104" y="143" width="134" height="30" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <text x="164" y="155" textAnchor="middle" fill="#FFFFFF" fontSize="8.4" fontWeight="900" letterSpacing="0.5">
        KHU LƯỚI
      </text>
      <text x="233" y="167.5" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
        A3
      </text>

      <rect x="103" y="179" width="166" height="34" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <text x="266" y="193" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
        A4
      </text>
      <text x="266" y="207.5" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
        A5
      </text>

      {/* Bar + Stairs + B5–B6 + B1–B3 Left */}
      <rect x="166" y="238" width="91" height="22" rx="3.5" fill="#FACC15" />
      <text x="211.5" y="252" textAnchor="middle" fill="#0F172A" fontSize="7.4" fontWeight="900">
        QUẦY VÉ • QUẦY BAR
      </text>

      <rect x="259" y="236" width="8.5" height="51" rx="2" fill="#6D4724" />
      <text
        x="263.3"
        y="261.5"
        textAnchor="middle"
        fill="#FDE68A"
        fontSize="4.8"
        fontWeight="800"
        transform="rotate(-90 263.3 261.5)"
      >
        BẬC THANG
      </text>

      <rect x="164" y="266" width="94" height="21.5" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.85" opacity="0.9" />
      <text x="166.5" y="274.5" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
        B5
      </text>
      <text x="166.5" y="283.5" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
        B6
      </text>

      <rect x="197" y="289" width="60" height="30" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.85" opacity="0.9" />
      <text x="200" y="296.5" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B1</text>
      <text x="200" y="306" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B2</text>
      <text x="200" y="315.5" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B3</text>

      {/* Center: A1–A2, Golden LƯỚI VÕNG, B1–B3, B4, E0–E5 */}
      <rect
        x="270"
        y="234"
        width="234"
        height="34"
        rx="4"
        fill="#071952"
        stroke={hasVVIP ? '#EC008C' : '#60A5FA'}
        strokeWidth="1.05"
      />
      <text x="273" y="248" fill={hasVVIP ? '#F9A8D4' : '#FFFFFF'} fontSize="6.8" fontWeight="900">A1</text>
      <text x="273" y="262.5" fill={hasVVIP ? '#F9A8D4' : '#FFFFFF'} fontSize="6.8" fontWeight="900">A2</text>

      <rect x="282" y="271.5" width="194" height="13" rx="2.5" fill="#FACC15" opacity="0.97" />
      <text x="379" y="280.5" textAnchor="middle" fill="#0F172A" fontSize="7.4" fontWeight="900" letterSpacing="0.8">
        LƯỚI VÕNG
      </text>

      <rect x="270" y="288" width="254" height="31" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <rect x="270" y="335" width="268" height="28" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
      <text x="273" y="351" fill="#FFFFFF" fontSize="7.4" fontWeight="800">B4</text>

      <rect x="180" y="371" width="363" height="73" rx="5" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
      {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
        <text key={lbl} x="183" y={381.5 + idx * 11.2} fill="#FFFFFF" fontSize="6.6" fontWeight="800">
          {lbl}
        </text>
      ))}

      <rect x="87" y="297" width="68" height="145" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
      {[
        { lbl: 'E12', x: 94 },
        { lbl: 'E11', x: 104.5 },
        { lbl: 'E10', x: 115 },
        { lbl: 'E9', x: 125.5 },
        { lbl: 'E8', x: 136 },
        { lbl: 'E7', x: 146.5 },
      ].map((col) => (
        <text key={col.lbl} x={col.x} y="438" textAnchor="middle" fill="#DBEAFE" fontSize="5.4" fontWeight="800">
          {col.lbl}
        </text>
      ))}

      {/* Right Wing: A7–A9, TẦNG 1 C, D1–D2, D3–D10, CẦU THANG */}
      <text x="431" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A7</text>
      <text x="442" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A8</text>
      <text x="453" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A9</text>

      <rect x="476" y="96" width="45" height="74" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="1" opacity="0.92" />
      <text x="498.5" y="84" textAnchor="middle" fill="#BFDBFE" fontSize="5.4" fontWeight="700">
        TẦNG 1
      </text>
      <text x="498.5" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="8.8" fontWeight="900">
        C
      </text>

      <rect x="477" y="189" width="46" height="24" rx="3.5" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.95" />
      <text x="474" y="198" textAnchor="end" fill="#FFFFFF" fontSize="6.4" fontWeight="800">D1</text>
      <text x="474" y="208" textAnchor="end" fill="#FFFFFF" fontSize="6.4" fontWeight="800">D2</text>

      <rect x="533" y="45" width="83" height="173" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
      <rect x="534" y="133.5" width="69" height="10" rx="1.5" fill="#2A5BD0" opacity="0.95" />
      <text x="568.5" y="140.8" textAnchor="middle" fill="#FFFFFF" fontSize="6.2" fontWeight="800">
        LỐI ĐI
      </text>
      <text x="574" y="227" textAnchor="middle" fill="#0F172A" fontSize="6.6" fontWeight="900">
        D3 – D10
      </text>

      <rect x="574" y="239" width="26" height="70" rx="3.5" fill="#6D4724" opacity="0.94" />
      <text
        x="587"
        y="274"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="7.4"
        fontWeight="900"
        letterSpacing="0.8"
        transform="rotate(-90 587 274)"
      >
        CẦU THANG
      </text>

      <rect x="554" y="366" width="66" height="22" rx="3.5" fill="#6D4724" opacity="0.94" />
      <text x="587" y="380" textAnchor="middle" fill="#FFFFFF" fontSize="7.6" fontWeight="900" letterSpacing="0.5">
        CẦU THANG
      </text>

      {/* Bottom-Left Crisp Tier Legend */}
      <g transform="translate(8, 306)">
        {activeTiers.map((tier, idx) => {
          const y = idx * 17;
          return (
            <g key={tier} transform={`translate(0, ${y})`}>
              <rect
                x="0"
                y="0"
                width="64"
                height="13.5"
                rx="3"
                fill={getShowTierColor(show, tier)}
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="0.45"
              />
              <text
                x="32"
                y="9.4"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.8"
                fontWeight="800"
                letterSpacing="0.4"
              >
                {tier === 'VVIP'
                  ? 'GHẾ VVIP'
                  : tier === 'VIP'
                    ? 'GHẾ VIP'
                    : tier === 'Standard'
                      ? 'STANDARD'
                      : 'ECONOMY'}
              </text>
            </g>
          );
        })}
      </g>

      {/* All 869 Infinite-Sharpness Vector Seats with Dynamic Tier Spotlight */}
      {seatItems.map((seat) => {
        const dimmed = activeTier !== null && seat.tier !== activeTier;
        const isTwoDigit = seat.seatNumber >= 10;
        return (
          <g key={seat.id} opacity={dimmed ? 0.16 : 1}>
            <rect
              x={seat.x - 3.3}
              y={seat.y - 2.9}
              width="6.6"
              height="5.8"
              rx="1.35"
              fill={seat.color}
              stroke={activeTier === seat.tier ? '#FFFFFF' : 'rgba(255,255,255,0.26)'}
              strokeWidth={activeTier === seat.tier ? 0.52 : 0.3}
            />
            <text
              x={seat.x}
              y={seat.y + 0.15}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#FFFFFF"
              fontSize={isTwoDigit ? '3.15' : '3.55'}
              fontWeight="700"
              letterSpacing={isTwoDigit ? '-0.18' : '0'}
            >
              {seat.seatNumber}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
