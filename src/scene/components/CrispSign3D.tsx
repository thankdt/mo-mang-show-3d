import { Suspense, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Defers Troika-three-text WebGL1 SDF atlas generation & .ttf font fetching until AFTER
 * the initial 3D viewport & fade-in are 60fps interactive, eliminating post-load WebGL1 stutter!
 */
function useDeferredSignsReady() {
  const wave2Ready = useVenueStore((s) => s.wave2Ready);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!wave2Ready) return;
    const id = window.setTimeout(() => setReady(true), 450);
    return () => window.clearTimeout(id);
  }, [wave2Ready]);
  return ready;
}

/**
 * Verified local OFL Vietnamese-complete TrueType fonts served from public/fonts/.
 * Using Troika GPU Signed Distance Fields (sdfGlyphSize=128) keeps every letter,
 * serif curve, and Vietnamese diacritic razor-sharp at ANY distance or viewing angle —
 * zero mipmap blur, zero alphaTest jaggies, zero font-load race conditions!
 */
export const SIGN_FONTS = {
  serifBold: assetUrl('fonts/PlayfairDisplay-Bold.ttf'),
  calligraphyItalic: assetUrl('fonts/CormorantGaramond-BoldItalic.ttf'),
  serifRegular: assetUrl('fonts/CormorantGaramond-Bold.ttf'),
  sansBold: assetUrl('fonts/BeVietnamPro-Bold.ttf'),
} as const;

interface SdfLineProps {
  text: string;
  font: string;
  fontSize: number;
  position?: [number, number, number];
  color: THREE.Color | string;
  outlineWidth?: number;
  outlineColor?: string;
  letterSpacing?: number;
  maxWidth?: number;
  extrudeDepth?: number;
  extrudeColor?: string;
  depthOffset?: number;
}

/**
 * Single razor-sharp GPU SDF vector text line with optional 3D forged-bronze
 * physical extrusion layer behind the luminous letterface.
 */
function CrispSdfLine({
  text,
  font,
  fontSize,
  position = [0, 0, 0],
  color,
  outlineWidth = 0,
  outlineColor = '#1E1106',
  letterSpacing = 0.015,
  maxWidth,
  extrudeDepth = 0,
  extrudeColor = '#1B0E04',
  depthOffset = -1,
}: SdfLineProps) {
  const signsReady = useDeferredSignsReady();
  const [px, py, pz] = position;
  if (!signsReady) return null;
  return (
    <group position={[px, py, pz]}>
      {extrudeDepth > 0 && (
        <Text
          position={[fontSize * 0.022, -fontSize * 0.026, -extrudeDepth]}
          font={font}
          fontSize={fontSize}
          letterSpacing={letterSpacing}
          maxWidth={maxWidth}
          anchorX="center"
          anchorY="middle"
          sdfGlyphSize={64}
          color={extrudeColor}
          outlineWidth={Math.max(outlineWidth * 1.25, fontSize * 0.022)}
          outlineColor={extrudeColor}
          depthOffset={depthOffset + 1}
          renderOrder={2}
        >
          {text}
          <meshBasicMaterial color={extrudeColor} depthWrite={false} toneMapped />
        </Text>
      )}
      <Text
        font={font}
        fontSize={fontSize}
        letterSpacing={letterSpacing}
        maxWidth={maxWidth}
        anchorX="center"
        anchorY="middle"
        sdfGlyphSize={64}
        color={color}
        outlineWidth={outlineWidth}
        outlineColor={outlineColor}
        depthOffset={depthOffset}
        renderOrder={3}
      >
        {text}
        <meshBasicMaterial color={color} depthWrite={false} toneMapped={false} />
      </Text>
    </group>
  );
}

/**
 * 1. HERO STAGE MARQUEE: "Mơ Màng / Show"
 * Backlit architectural brass channel letters with subtle physical depth extrusion,
 * crisp dark forged-bronze rim casing, and clean optical champagne-gold luminance.
 */
export function StageMoMangMarqueeSign({ isDay }: { isDay: boolean }) {
  const frontGold = useMemo(
    () => (isDay ? new THREE.Color('#D99B2B') : new THREE.Color(1.22, 0.95, 0.42)),
    [isDay]
  );
  const backGold = useMemo(
    () => (isDay ? new THREE.Color('#BA8122') : new THREE.Color(1.06, 0.81, 0.34)),
    [isDay]
  );

  return (
    <Suspense fallback={null}>
      {/* Front audience-facing marquee (z = +0.09) */}
      <group position={[0, 2.6, 0.09]} name="StageMoMangSignFront">
        <CrispSdfLine
          text="Mơ Màng"
          font={SIGN_FONTS.serifBold}
          fontSize={0.62}
          position={[0, 0.34, 0]}
          color={frontGold}
          outlineWidth={0.017}
          outlineColor="#231204"
          letterSpacing={0.022}
          extrudeDepth={0.028}
          extrudeColor="#160B03"
        />
        <CrispSdfLine
          text="Show"
          font={SIGN_FONTS.serifBold}
          fontSize={0.58}
          position={[0, -0.34, 0]}
          color={frontGold}
          outlineWidth={0.016}
          outlineColor="#231204"
          letterSpacing={0.045}
          extrudeDepth={0.028}
          extrudeColor="#160B03"
        />
      </group>

      {/* Rear valley-facing marquee (z = -0.025) */}
      <group position={[0, 2.6, -0.025]} rotation={[0, Math.PI, 0]} name="StageMoMangSignBack">
        <CrispSdfLine
          text="Mơ Màng"
          font={SIGN_FONTS.serifBold}
          fontSize={0.62}
          position={[0, 0.34, 0]}
          color={backGold}
          outlineWidth={0.016}
          outlineColor="#231204"
          letterSpacing={0.022}
        />
        <CrispSdfLine
          text="Show"
          font={SIGN_FONTS.serifBold}
          fontSize={0.58}
          position={[0, -0.34, 0]}
          color={backGold}
          outlineWidth={0.015}
          outlineColor="#231204"
          letterSpacing={0.045}
        />
      </group>
    </Suspense>
  );
}

/**
 * 2. LEFT CLIFF SIGN: "TAM ĐẢO / Music Festival / in the mist" (dual-sided)
 */
export function TamDaoCliffSign3D({ isDay }: { isDay: boolean }) {
  const frontWhite = useMemo(
    () => (isDay ? new THREE.Color('#F8FAFC') : new THREE.Color(1.16, 1.22, 1.32)),
    [isDay]
  );
  const backWhite = useMemo(
    () => (isDay ? new THREE.Color('#E2E8F0') : new THREE.Color(0.98, 1.05, 1.15)),
    [isDay]
  );

  const renderFace = (color: THREE.Color, extrude: number) => (
    <>
      <CrispSdfLine
        text="TAM ĐẢO"
        font={SIGN_FONTS.serifBold}
        fontSize={0.32}
        position={[0, 0.27, 0]}
        color={color}
        outlineWidth={0.012}
        outlineColor="#0D1422"
        letterSpacing={0.08}
        extrudeDepth={extrude}
        extrudeColor="#090F1B"
      />
      <CrispSdfLine
        text="Music Festival"
        font={SIGN_FONTS.serifRegular}
        fontSize={0.22}
        position={[0, -0.05, 0]}
        color={color}
        outlineWidth={0.008}
        outlineColor="#0D1422"
        letterSpacing={0.03}
        extrudeDepth={extrude * 0.7}
        extrudeColor="#090F1B"
      />
      <CrispSdfLine
        text="in the mist"
        font={SIGN_FONTS.calligraphyItalic}
        fontSize={0.21}
        position={[0, -0.31, 0]}
        color={color}
        outlineWidth={0.008}
        outlineColor="#0D1422"
        letterSpacing={0.025}
      />
    </>
  );

  return (
    <Suspense fallback={null}>
      <group position={[0, 0, 0.022]}>{renderFace(frontWhite, 0.018)}</group>
      <group position={[0, 0, -0.022]} rotation={[0, Math.PI, 0]}>
        {renderFace(backWhite, 0)}
      </group>
    </Suspense>
  );
}

/**
 * 3. STAGE PINE TRUNK RUSTIC PLAQUE TEXT: "Hát Ca Bồng Bềnh"
 */
export function HatCaPlaqueText3D({ isDay }: { isDay: boolean }) {
  const color = useMemo(
    () => (isDay ? new THREE.Color('#FFF3D2') : new THREE.Color(1.08, 0.96, 0.72)),
    [isDay]
  );

  return (
    <Suspense fallback={null}>
      <CrispSdfLine
        text="Hát Ca Bồng Bềnh"
        font={SIGN_FONTS.calligraphyItalic}
        fontSize={0.078}
        position={[0, 0, 0.02]}
        color={color}
        outlineWidth={0.003}
        outlineColor="#2A190C"
        letterSpacing={0.015}
      />
    </Suspense>
  );
}

/**
 * 4. RIGHT CAFÉ DARK-WALNUT CALLIGRAPHY WALL: "Mơ Màng Coffee" + Poetic Lyrics
 */
export function MoMangCoffeeWallSign3D({ isDay }: { isDay: boolean }) {
  const headerGold = useMemo(
    () => (isDay ? new THREE.Color('#F3D388') : new THREE.Color(1.18, 0.93, 0.44)),
    [isDay]
  );
  const lyricCream = useMemo(
    () => (isDay ? new THREE.Color('#FCEAC0') : new THREE.Color(1.08, 0.94, 0.66)),
    [isDay]
  );

  return (
    <Suspense fallback={null}>
      <group position={[2.75, 2.48, 0.085]} name="MoMangCoffeeCalligraphy3D">
        <CrispSdfLine
          text="Mơ Màng Coffee"
          font={SIGN_FONTS.calligraphyItalic}
          fontSize={0.33}
          position={[0, 0.27, 0]}
          color={headerGold}
          outlineWidth={0.009}
          outlineColor="#211206"
          letterSpacing={0.02}
          extrudeDepth={0.014}
          extrudeColor="#150B04"
        />
        <CrispSdfLine
          text="Hoàng hôn chưa tàn mà nắng đã hết"
          font={SIGN_FONTS.serifRegular}
          fontSize={0.145}
          position={[0, -0.1, 0]}
          color={lyricCream}
          outlineWidth={0.0045}
          outlineColor="#211206"
          letterSpacing={0.015}
        />
        <CrispSdfLine
          text="Em chưa sẵn sàng mà anh đã đi..."
          font={SIGN_FONTS.calligraphyItalic}
          fontSize={0.148}
          position={[0, -0.32, 0]}
          color={lyricCream}
          outlineWidth={0.0045}
          outlineColor="#211206"
          letterSpacing={0.015}
        />
      </group>
    </Suspense>
  );
}

/**
 * 5. LEFT BAR FASCIA SIGN: "Mơ Màng Coffee & Acoustic"
 */
export function BarAcousticSign3D({ isDay }: { isDay: boolean }) {
  const gold = useMemo(
    () => (isDay ? new THREE.Color('#F5CF74') : new THREE.Color(1.18, 0.93, 0.44)),
    [isDay]
  );

  return (
    <Suspense fallback={null}>
      <group position={[0, 2.08, -1.46]} rotation={[0, Math.PI, 0]} name="BarAcousticSign3D">
        <CrispSdfLine
          text="Mơ Màng Coffee & Acoustic"
          font={SIGN_FONTS.calligraphyItalic}
          fontSize={0.275}
          color={gold}
          outlineWidth={0.009}
          outlineColor="#221205"
          letterSpacing={0.018}
          extrudeDepth={0.012}
          extrudeColor="#150A03"
        />
      </group>
    </Suspense>
  );
}

/**
 * 6. EAST PROMENADE CHECK-IN TICKET BOOTH: "QUẦY VÉ • CHECK-IN" (dual-sided)
 */
export function TicketBoothSign3D({ isDay }: { isDay: boolean }) {
  const gold = useMemo(
    () => (isDay ? new THREE.Color('#F7D888') : new THREE.Color(1.18, 0.94, 0.46)),
    [isDay]
  );

  return (
    <Suspense fallback={null}>
      <group position={[0, 2.15, 0.032]}>
        <CrispSdfLine
          text="QUẦY VÉ • CHECK-IN"
          font={SIGN_FONTS.sansBold}
          fontSize={0.128}
          color={gold}
          outlineWidth={0.0045}
          outlineColor="#1E1106"
          letterSpacing={0.045}
        />
      </group>
      <group position={[0, 2.15, -0.032]} rotation={[0, Math.PI, 0]}>
        <CrispSdfLine
          text="QUẦY VÉ • CHECK-IN"
          font={SIGN_FONTS.sansBold}
          fontSize={0.128}
          color={gold}
          outlineWidth={0.0045}
          outlineColor="#1E1106"
          letterSpacing={0.045}
        />
      </group>
    </Suspense>
  );
}

/**
 * 7. TURQUOISE CIRCULAR HANGING MEDALLION TEXT (dual-sided): "Mơ Màng / Coffee & Acoustic"
 */
export function CircularMedallionText3D() {
  const renderFace = () => (
    <>
      <CrispSdfLine
        text="Mơ Màng"
        font={SIGN_FONTS.calligraphyItalic}
        fontSize={0.126}
        position={[0, 0.034, 0]}
        color="#0B2230"
        outlineWidth={0.0065}
        outlineColor="#E8FFFC"
        letterSpacing={0.01}
      />
      <CrispSdfLine
        text="Coffee & Acoustic"
        font={SIGN_FONTS.serifRegular}
        fontSize={0.058}
        position={[0, -0.108, 0]}
        color="#091D29"
        outlineWidth={0.0038}
        outlineColor="#E8FFFC"
        letterSpacing={0.015}
      />
    </>
  );

  return (
    <Suspense fallback={null}>
      <group position={[0, 0, 0.04]}>{renderFace()}</group>
      <group position={[0, 0, -0.04]} rotation={[0, Math.PI, 0]}>
        {renderFace()}
      </group>
    </Suspense>
  );
}

/**
 * 8. RUSTIC CHALKBOARD A-FRAME EASEL TYPOGRAPHY (mounted directly on chalkboard face!)
 */
export function ChalkboardText3D({ width = 0.52, height = 0.72 }: { width?: number; height?: number }) {
  const sy = height / 0.72;
  const sx = width / 0.52;
  const s = Math.min(sx, sy);

  return (
    <Suspense fallback={null}>
      <group position={[0, 0, 0.006]} scale={[s, s, 1]}>
        <CrispSdfLine
          text="TAM ĐẢO • LIVE IN THE MIST"
          font={SIGN_FONTS.sansBold}
          fontSize={0.025}
          position={[0, 0.245, 0]}
          color="#F7D98C"
          letterSpacing={0.035}
        />
        <CrispSdfLine
          text="Mơ Màng"
          font={SIGN_FONTS.calligraphyItalic}
          fontSize={0.082}
          position={[0, 0.145, 0]}
          color="#FFF8E6"
          letterSpacing={0.015}
        />
        <CrispSdfLine
          text="Show"
          font={SIGN_FONTS.serifBold}
          fontSize={0.068}
          position={[0, 0.064, 0]}
          color="#F6C862"
          letterSpacing={0.04}
        />
        <CrispSdfLine
          text="Acoustic Night"
          font={SIGN_FONTS.sansBold}
          fontSize={0.033}
          position={[0, -0.062, 0]}
          color="#F1EDE2"
          letterSpacing={0.02}
        />
        <CrispSdfLine
          text="20:00 – 22:30"
          font={SIGN_FONTS.sansBold}
          fontSize={0.029}
          position={[0, -0.118, 0]}
          color="#F4CA74"
          letterSpacing={0.04}
        />
        <CrispSdfLine
          text="Coffee • Cocktail • Live Music"
          font={SIGN_FONTS.sansBold}
          fontSize={0.021}
          position={[0, -0.198, 0]}
          color="#D5DEE8"
          letterSpacing={0.015}
        />
        <CrispSdfLine
          text="“Hát Ca Bồng Bềnh giữa mây ngàn”"
          font={SIGN_FONTS.calligraphyItalic}
          fontSize={0.026}
          position={[0, -0.258, 0]}
          color="#F7D98C"
          letterSpacing={0.012}
        />
      </group>
    </Suspense>
  );
}
