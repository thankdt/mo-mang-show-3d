import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CINEMATIC_TOUR_STOPS } from '@/config/cameraPresets';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Approximate venue walkable ground elevation at world (x, z) for First-Person & Free-Explore collision clamping
 * Calibrated to V3.0 3-wing U-shaped courtyard (Stage North -Z, Center B/E South +Z, Right D/C East +X, Left A3/B7/E7 West -X).
 */
function estimateFloorElevation(x: number, z: number): number {
  const S = VENUE_CONFIG.stageCenter;
  const distStage = Math.hypot(x - S.x, z - S.z);
  if (distStage < 4.2) return 0.82; // True-scale Ø7.20m stage deck
  if (x > 8.0 && x < 12.7 && z > -13.75 && z < -5.85) {
    // Ground-floor indoor Khu C stepped room behind A9 (under D3-D10 deck)
    return 1.02 + Math.max(0, Math.min(0.95, (x - 8.65) * 0.28));
  }
  if (x > 7.9 && z > -13.8 && z < 4.0) {
    // Right Wing D3-D10 upper bleachers
    return 3.98 + Math.max(0, Math.min(4.0, (x - 8.6) * 0.48));
  }
  if (x < -13.4 && z > -2.8 && z < 9.5) {
    // Left Wing B7-B12 cliff gallery
    return 3.18 + Math.max(0, Math.min(1.45, (-14.0 - x) * 0.25));
  }
  if (z > 5.3 && x > -9.5 && x < 10.5) {
    // Center Gallery B1-B4 lower ground floor
    return 1.3 + Math.max(0, Math.min(1.35, (z - 5.8) * 0.23));
  }
  if (z > -0.3 && z <= 5.3 && x > -5.5 && x < 7.2) {
    // A1-A2 & Center Hammock stepped deck
    return 0.22 + Math.max(0, (z + 0.2) * 0.2);
  }
  return 0.08; // Main horizontal concrete promenade
}

/**
 * 5-Mode Interactive 360° Camera System:
 * 1. Overview (Full 360° Orbit, Tilt, Zoom, Pan, Eased Presets)
 * 2. Free Explore (WASD / Arrow + Mouse Look + Spatial & Floor Collision Bounds)
 * 3. First Person (Walkways at eye height 1.65m + 360° look)
 * 4. Seat View (Locked to seat eyePosition, 360° head rotation, gentle FOV zoom)
 * 5. Cinematic Tour (Smooth Catmull-Rom spline showcase across all tiers)
 */
/**
 * Widens vertical FOV gracefully on narrow portrait phones (aspect < 1.1) so the horizontal field of view
 * frames the full round stage & glowing seat rows instead of zoomed-in tunnel vision!
 */
function computeResponsiveFov(baseFov: number, aspect: number): number {
  if (aspect >= 1.1) return baseFov;
  const boost = (1.1 - Math.max(0.42, aspect)) * 28;
  return THREE.MathUtils.clamp(baseFov + boost, baseFov, 76);
}

/**
 * Portrait-optimized framing mirroring the beloved PC cinematic diagonal `Toàn cảnh` axis so narrow phones
 * (390×844) see BOTH the glowing circular stage + sunset sky + starry pine AND the grand 3-tier amphitheater!
 */
const PORTRAIT_OVERVIEW_POS: [number, number, number] = [-19.9, 7.15, -12.6];
const PORTRAIT_OVERVIEW_TARGET: [number, number, number] = [-1.6, 2.35, -6.2];

export function CameraRig() {
  const { camera, gl, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const cameraRequest = useVenueStore((s) => s.cameraRequest);
  const zoomStepRequest = useVenueStore((s) => s.zoomStepRequest);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const setTourStopIndex = useVenueStore((s) => s.setTourStopIndex);

  // Smooth transition animation state
  const animRef = useRef({
    active: false,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 46,
    toFov: 46,
    progress: 1,
    duration: 1.05,
  });

  // Keyboard & mouse-look state for Free Explore, First Person & Seat View head-look
  const keysRef = useRef<Set<string>>(new Set());
  const dragLookRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
  });

  const tourClockRef = useRef(0);
  const lastTourIdxRef = useRef(-1);

  // Initialize camera on first mount ONLY (skip on Vite HMR re-mounts so user's manual orbit is NEVER reset!)
  useEffect(() => {
    const win = window as unknown as { __MOMANG_CAM_MOUNTED__?: boolean };
    if (win.__MOMANG_CAM_MOUNTED__) return;
    win.__MOMANG_CAM_MOUNTED__ = true;
    const aspect = size.width / Math.max(1, size.height);
    const isPortraitOverview = aspect < 0.85 && activePresetId === 'overview' && cameraMode !== 'seat-view';
    const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
    const initPos: [number, number, number] =
      cameraMode === 'seat-view'
        ? (cameraRequest.position ??
          (activeSeat
            ? [activeSeat.eyePosition.x, activeSeat.eyePosition.y, activeSeat.eyePosition.z]
            : cameraRequest.position))
        : isPortraitOverview
          ? PORTRAIT_OVERVIEW_POS
          : cameraRequest.position;
    const initTarget: [number, number, number] =
      cameraMode === 'seat-view'
        ? (cameraRequest.target ??
          (activeSeat
            ? [activeSeat.lookTarget.x, activeSeat.lookTarget.y, activeSeat.lookTarget.z]
            : cameraRequest.target))
        : isPortraitOverview
          ? PORTRAIT_OVERVIEW_TARGET
          : cameraRequest.target;

    camera.position.set(...initPos);
    camera.lookAt(...initTarget);
    const initEuler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    dragLookRef.current.yaw = initEuler.y;
    dragLookRef.current.pitch = initEuler.x;

    if (controlsRef.current) {
      controlsRef.current.target.set(...initTarget);
      controlsRef.current.update();
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov =
        cameraMode === 'seat-view'
          ? THREE.MathUtils.clamp((cameraRequest.fov ?? 52) + (aspect < 0.85 ? 14 : 0), 48, 72)
          : computeResponsiveFov(cameraRequest.fov ?? 56, aspect);
      camera.updateProjectionMatrix();
    }
    return () => {
      win.__MOMANG_CAM_MOUNTED__ = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-adapt FOV smoothly when rotating phone or resizing viewport between portrait & landscape
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || cameraMode === 'seat-view') return;
    const aspect = size.width / Math.max(1, size.height);
    const targetFov = computeResponsiveFov(cameraRequest.fov ?? 56, aspect);
    if (Math.abs(camera.fov - targetFov) > 0.5) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }, [size.width, size.height, camera, cameraMode, cameraRequest.fov]);

  // Trigger eased transition whenever cameraRequest increments
  const lastSeqRef = useRef(cameraRequest.seq);
  useEffect(() => {
    if (cameraRequest.seq === lastSeqRef.current) return;
    lastSeqRef.current = cameraRequest.seq;

    const aspect = size.width / Math.max(1, size.height);
    const isPortraitOverview = aspect < 0.85 && activePresetId === 'overview';
    const destPos = isPortraitOverview ? PORTRAIT_OVERVIEW_POS : cameraRequest.position;
    const destTarget = isPortraitOverview ? PORTRAIT_OVERVIEW_TARGET : cameraRequest.target;

    const anim = animRef.current;
    anim.fromPos.copy(camera.position);
    anim.toPos.set(...destPos);

    const curTarget = controlsRef.current
      ? controlsRef.current.target.clone()
      : new THREE.Vector3(0, 1.5, 0);
    anim.fromTarget.copy(curTarget);
    anim.toTarget.set(...destTarget);

    if (camera instanceof THREE.PerspectiveCamera) {
      anim.fromFov = camera.fov;
      anim.toFov =
        cameraMode === 'seat-view'
          ? THREE.MathUtils.clamp((cameraRequest.fov ?? 52) + (aspect < 0.85 ? 14 : 0), 48, 72)
          : computeResponsiveFov(cameraRequest.fov ?? 56, aspect);
    }

    // Sync yaw/pitch for head-look modes
    const dir = anim.toTarget.clone().sub(anim.toPos).normalize();
    dragLookRef.current.yaw = Math.atan2(-dir.x, -dir.z);
    dragLookRef.current.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.92, 0.92));

    if (cameraRequest.instant) {
      camera.position.copy(anim.toPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(anim.toTarget);
        controlsRef.current.update();
      }
      anim.active = false;
      anim.progress = 1;
    } else {
      anim.active = true;
      anim.progress = 0;
      anim.duration = cameraMode === 'seat-view' ? 1.15 : 0.95;
    }
  }, [cameraRequest, camera, cameraMode, activePresetId, size.width, size.height]);

  // Handle toolbar Zoom In (+) / Zoom Out (-) button pulses
  const lastZoomSeqRef = useRef(0);
  useEffect(() => {
    if (zoomStepRequest.seq === lastZoomSeqRef.current) return;
    lastZoomSeqRef.current = zoomStepRequest.seq;

    if (cameraMode === 'seat-view' && camera instanceof THREE.PerspectiveCamera) {
      // Gentle head-zoom in Seat View without leaving seat coordinates!
      camera.fov = THREE.MathUtils.clamp(camera.fov + zoomStepRequest.delta * 6, 32, 68);
      camera.updateProjectionMatrix();
      return;
    }

    if (controlsRef.current) {
      const target = controlsRef.current.target;
      const offset = camera.position.clone().sub(target);
      const dist = offset.length();
      const nextDist = THREE.MathUtils.clamp(dist * (1 + zoomStepRequest.delta * 0.22), 3.5, 58);
      offset.setLength(nextDist);
      camera.position.copy(target).add(offset);
      controlsRef.current.update();
    }
  }, [zoomStepRequest, camera, cameraMode]);

  // Cancel preset easing if user starts interacting manually in Overview
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const onStart = () => {
      if (cameraMode === 'overview') {
        animRef.current.active = false;
      }
    };
    ctrl.addEventListener('start', onStart);
    return () => ctrl.removeEventListener('start', onStart);
  }, [cameraMode]);

  // Keyboard & Pointer listeners for Free Explore, First Person & Seat View 360° Look
  useEffect(() => {
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        document.activeElement instanceof HTMLSelectElement
      ) {
        return;
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (cameraMode === 'overview' || cameraMode === 'cinematic-tour') return;
      // Sync current look angles from camera before drag
      const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      dragLookRef.current.yaw = euler.y;
      dragLookRef.current.pitch = euler.x;
      dragLookRef.current.dragging = true;
      dragLookRef.current.lastX = e.clientX;
      dragLookRef.current.lastY = e.clientY;
      animRef.current.active = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragLookRef.current.dragging) return;
      if (cameraMode === 'overview' || cameraMode === 'cinematic-tour') return;
      const dx = e.clientX - dragLookRef.current.lastX;
      const dy = e.clientY - dragLookRef.current.lastY;
      dragLookRef.current.lastX = e.clientX;
      dragLookRef.current.lastY = e.clientY;

      dragLookRef.current.yaw += dx * 0.0042;
      dragLookRef.current.pitch = THREE.MathUtils.clamp(
        dragLookRef.current.pitch + dy * 0.0036,
        -Math.PI * 0.42,
        Math.PI * 0.45
      );
    };

    const onPointerUp = () => {
      dragLookRef.current.dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (cameraMode === 'seat-view' && camera instanceof THREE.PerspectiveCamera) {
        e.preventDefault();
        camera.fov = THREE.MathUtils.clamp(camera.fov + Math.sign(e.deltaY) * 2.5, 32, 68);
        camera.updateProjectionMatrix();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [camera, cameraMode, gl.domElement]);

  // Reset tour clock when entering cinematic-tour
  useEffect(() => {
    if (cameraMode === 'cinematic-tour') {
      tourClockRef.current = 0;
      lastTourIdxRef.current = -1;
      animRef.current.active = false;
    }
  }, [cameraMode]);

  // Smooth Cubic In-Out Easing + Per-Frame Mode Execution
  useFrame((_, delta) => {
    // Expose live read-only camera & OrbitControls target for instant inspection without touching scene state
    const win = window as unknown as {
      __MOMANG_LIVE_CAM__?: { position: [number, number, number]; target: [number, number, number]; fov: number };
    };
    const tgt = controlsRef.current?.target;
    win.__MOMANG_LIVE_CAM__ = {
      position: [
        Math.round(camera.position.x * 100) / 100,
        Math.round(camera.position.y * 100) / 100,
        Math.round(camera.position.z * 100) / 100,
      ],
      target: tgt
        ? [Math.round(tgt.x * 100) / 100, Math.round(tgt.y * 100) / 100, Math.round(tgt.z * 100) / 100]
        : [0, 1.5, 0],
      fov: camera instanceof THREE.PerspectiveCamera ? Math.round(camera.fov * 10) / 10 : 56,
    };

    const dt = Math.min(delta, 0.05);
    const anim = animRef.current;

    // 1. Eased Transition (used by Preset clicks, Focus Seat, and Seat View Entry!)
    if (anim.active) {
      anim.progress = Math.min(1, anim.progress + dt / anim.duration);
      const t = anim.progress;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      camera.position.lerpVectors(anim.fromPos, anim.toPos, eased);
      const lookPt = new THREE.Vector3().lerpVectors(anim.fromTarget, anim.toTarget, eased);

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(anim.fromFov, anim.toFov, eased);
        camera.updateProjectionMatrix();
      }

      if (cameraMode === 'overview' && controlsRef.current) {
        controlsRef.current.target.copy(lookPt);
        controlsRef.current.update();
      } else {
        camera.lookAt(lookPt);
        const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
        dragLookRef.current.yaw = euler.y;
        dragLookRef.current.pitch = euler.x;
      }

      if (anim.progress >= 1) {
        anim.active = false;
      }
      return;
    }

    // 2. Seat View — Strictly anchored to seat eyePosition with full 360° head look!
    if (cameraMode === 'seat-view') {
      const seat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
      if (seat) {
        camera.position.set(seat.eyePosition.x, seat.eyePosition.y, seat.eyePosition.z);
      }
      const euler = new THREE.Euler(dragLookRef.current.pitch, dragLookRef.current.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      return;
    }

    // 3. Free Explore & First Person (WASD + Mouse Look + Collision Clamping)
    if (cameraMode === 'free-explore' || cameraMode === 'first-person') {
      const euler = new THREE.Euler(dragLookRef.current.pitch, dragLookRef.current.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);

      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      if (cameraMode === 'first-person') {
        forward.y = 0;
        forward.normalize();
      }
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      right.y = 0;
      right.normalize();

      const speed = cameraMode === 'first-person' ? 4.4 : 7.5;
      const keys = keysRef.current;
      if (keys.has('KeyW') || keys.has('ArrowUp')) camera.position.addScaledVector(forward, speed * dt);
      if (keys.has('KeyS') || keys.has('ArrowDown')) camera.position.addScaledVector(forward, -speed * dt);
      if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right, speed * dt);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) camera.position.addScaledVector(right, -speed * dt);
      if (cameraMode === 'free-explore') {
        if (keys.has('KeyE') || keys.has('Space')) camera.position.y += speed * 0.65 * dt;
        if (keys.has('KeyQ') || keys.has('ShiftLeft')) camera.position.y -= speed * 0.65 * dt;
      }

      // Spatial & Floor Collision Bounds (prevents clipping through floor, stage or cliff!)
      const b = VENUE_CONFIG.navigationBounds;
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, b.minX, b.maxX);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, b.minZ, b.maxZ);
      const floorY = estimateFloorElevation(camera.position.x, camera.position.z);

      if (cameraMode === 'first-person') {
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, floorY + 1.65, dt * 8);
      } else {
        camera.position.y = THREE.MathUtils.clamp(camera.position.y, floorY + 0.95, b.maxY);
      }
      return;
    }

    // 4. Cinematic Tour (Continuous Smooth Multi-Stop Glide)
    if (cameraMode === 'cinematic-tour') {
      const stopDuration = 6.2;
      const totalStops = CINEMATIC_TOUR_STOPS.length;
      tourClockRef.current = (tourClockRef.current + dt) % (stopDuration * totalStops);
      const rawIdx = tourClockRef.current / stopDuration;
      const idx = Math.floor(rawIdx);
      const nextIdx = (idx + 1) % totalStops;
      const frac = rawIdx - idx;
      const smooth = frac * frac * (3 - 2 * frac);

      if (idx !== lastTourIdxRef.current) {
        lastTourIdxRef.current = idx;
        setTourStopIndex(idx);
      }

      const cur = CINEMATIC_TOUR_STOPS[idx];
      const nxt = CINEMATIC_TOUR_STOPS[nextIdx];

      const pA = new THREE.Vector3(...cur.position);
      const pB = new THREE.Vector3(...nxt.position);
      const tA = new THREE.Vector3(...cur.target);
      const tB = new THREE.Vector3(...nxt.target);

      camera.position.lerpVectors(pA, pB, smooth);
      const lookAtPt = new THREE.Vector3().lerpVectors(tA, tB, smooth);
      camera.lookAt(lookAtPt);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookAtPt);
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={cameraMode === 'overview'}
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.68}
      zoomSpeed={0.85}
      panSpeed={0.75}
      minDistance={3.8}
      maxDistance={56}
      minPolarAngle={0.14}
      maxPolarAngle={Math.PI * 0.485}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
    />
  );
}
