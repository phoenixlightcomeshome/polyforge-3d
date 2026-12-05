import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SpacePartTemplateId } from '../../types/polyforgeStudio';
import { EvaluatedSolidSpecs } from '../../utils/studioEngine';
import { detectSoftwareWebGL } from './webglUtils';
import {
  configureShowroomLighting,
  initShowroomBundle,
} from './showroomPbrRenderer';

export type PhoenixCameraView = 'EXTERIOR_ISO' | 'CABIN_INTERIOR' | 'FRONT' | 'TOP';

interface PhoenixHoverViewportProps {
  cameraView: PhoenixCameraView;
  viewTrigger: number;
  hoverActive: boolean;
  canopyOpen: boolean;
  cutawayMode: boolean;
  emptyRoom: boolean;
  activeSpacePartId: SpacePartTemplateId;
  solidSpecs: EvaluatedSolidSpecs;
  heightClass?: string;
}

function createPhoenixEmblemTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d141d';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 236);

  const grad = ctx.createLinearGradient(0, 24, 256, 232);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;

  // Stylised Gold Phoenix Wing Silhouette
  ctx.beginPath();
  ctx.moveTo(128, 72);
  ctx.bezierCurveTo(96, 40, 40, 44, 24, 76);
  ctx.bezierCurveTo(56, 86, 74, 102, 88, 124);
  ctx.bezierCurveTo(58, 110, 42, 118, 34, 142);
  ctx.bezierCurveTo(68, 142, 92, 152, 112, 166);
  ctx.lineTo(128, 214);
  ctx.lineTo(144, 166);
  ctx.bezierCurveTo(164, 152, 188, 142, 222, 142);
  ctx.bezierCurveTo(214, 118, 198, 110, 168, 124);
  ctx.bezierCurveTo(182, 102, 200, 86, 232, 76);
  ctx.bezierCurveTo(216, 44, 160, 40, 128, 72);
  ctx.closePath();
  ctx.fill();

  // Phoenix crest
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(128, 28);
  ctx.lineTo(146, 66);
  ctx.lineTo(128, 86);
  ctx.lineTo(110, 66);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAvionicsScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#060c14';
  ctx.fillRect(0, 0, 512, 192);

  // Attitude horizon left MFD
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(16, 16, 145, 80);
  ctx.fillStyle = '#451a03';
  ctx.fillRect(16, 96, 145, 80);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 145, 160);
  ctx.beginPath();
  ctx.moveTo(28, 96);
  ctx.lineTo(148, 96);
  ctx.stroke();

  // Center Flight / Hover Thrust Bars
  ctx.strokeStyle = '#f59e0b';
  ctx.strokeRect(182, 16, 148, 160);
  ctx.fillStyle = '#10b981';
  [0, 1, 2, 3].forEach((i) => {
    ctx.fillRect(198 + i * 32, 54, 20, 102);
  });
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('DUCT 1-4 CONCEPT', 192, 38);

  // Right Cabin Systems Display
  ctx.strokeStyle = '#38bdf8';
  ctx.strokeRect(352, 16, 144, 160);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('CREW CABIN', 366, 42);
  ctx.fillText('PRESSURE: CONCEPT', 362, 72);
  ctx.fillText('ALT: CONCEPT', 362, 98);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('PHOENIX MK-I', 362, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PHOENIX_VIEWS: Record<PhoenixCameraView, { pos: [number, number, number]; target: [number, number, number] }> = {
  EXTERIOR_ISO: { pos: [5.4, 2.85, 5.8], target: [0, 0.95, 0] },
  CABIN_INTERIOR: { pos: [0.0, 1.72, -0.35], target: [0, 1.08, 1.45] },
  FRONT: { pos: [0, 1.55, 6.8], target: [0, 0.95, 0] },
  TOP: { pos: [0, 7.8, 0.25], target: [0, 0.85, 0] },
};

export function PhoenixHoverViewport({
  cameraView,
  viewTrigger,
  hoverActive,
  canopyOpen,
  cutawayMode,
  emptyRoom,
  activeSpacePartId,
  solidSpecs,
  heightClass = 'h-[490px]',
}: PhoenixHoverViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef(cameraView);
  const hoverRef = useRef(hoverActive);
  const canopyRef = useRef(canopyOpen);
  const cutawayRef = useRef(cutawayMode);
  const emptyRef = useRef(emptyRoom);
  const specsRef = useRef(solidSpecs);
  const partIdRef = useRef(activeSpacePartId);

  const camGoalRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(...PHOENIX_VIEWS.EXTERIOR_ISO.pos),
    target: new THREE.Vector3(...PHOENIX_VIEWS.EXTERIOR_ISO.target),
  });
  const syncFnRef = useRef<(() => void) | null>(null);
  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const kickLoopFnRef = useRef<(() => void) | null>(null);

  viewRef.current = cameraView;
  hoverRef.current = hoverActive;
  canopyRef.current = canopyOpen;
  cutawayRef.current = cutawayMode;
  emptyRef.current = emptyRoom;
  specsRef.current = solidSpecs;
  partIdRef.current = activeSpacePartId;

  useEffect(() => {
    const pv = PHOENIX_VIEWS[cameraView];
    camGoalRef.current.pos.set(...pv.pos);
    camGoalRef.current.target.set(...pv.target);
    camGoalRef.current.active = true;
    requestRenderFnRef.current?.();
  }, [cameraView, viewTrigger]);

  useEffect(() => {
    syncFnRef.current?.();
    if (hoverActive) {
      kickLoopFnRef.current?.();
    } else {
      requestRenderFnRef.current?.();
    }
  }, [hoverActive, canopyOpen, cutawayMode, emptyRoom, activeSpacePartId, solidSpecs.widthIn, solidSpecs.heightIn, solidSpecs.depthIn]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 300);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const bundle = initShowroomBundle(renderer);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090e14);
    scene.fog = new THREE.FogExp2(0x090e14, 0.02);
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    camera.position.set(...PHOENIX_VIEWS.EXTERIOR_ISO.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...PHOENIX_VIEWS.EXTERIOR_ISO.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 16;
    controls.addEventListener('start', () => {
      camGoalRef.current.active = false;
    });

    // Design Room Hangar Floor
    const floorGeo = new THREE.PlaneGeometry(36, 36);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.72,
      metalness: 0.16,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const gridHelper = new THREE.GridHelper(24, 24, 0x38bdf8, 0x1e293b);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    const disposables: Array<{ dispose: () => void }> = [floorGeo, floorMat];

    // Crewed Phoenix Craft Group
    const craftGroup = new THREE.Group();
    scene.add(craftGroup);

    // Materials
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9e2ec,
      metalness: 0.68,
      roughness: 0.24,
      clearcoat: 0.72,
    });
    const frameDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1c2430,
      metalness: 0.75,
      roughness: 0.38,
    });
    const orangeAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0xe34a10,
      metalness: 0.18,
      roughness: 0.24,
      clearcoat: 0.85,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x9aa5b4,
      metalness: 0.92,
      roughness: 0.22,
    });
    const seatFabricMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.88,
      metalness: 0.05,
    });
    const harnessAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.55,
      metalness: 0.2,
    });
    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      metalness: 0.05,
      roughness: 0.06,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      clearcoat: 1.0,
    });
    const thrustGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
    });
    const emblemTex = createPhoenixEmblemTexture();
    const avionicsTex = createAvionicsScreenTexture();
    const emblemMat = new THREE.MeshStandardMaterial({
      map: emblemTex,
      roughness: 0.28,
      metalness: 0.45,
    });
    const avionicsMat = new THREE.MeshBasicMaterial({ map: avionicsTex });

    disposables.push(
      hullMat, frameDarkMat, orangeAccentMat, titaniumMat, seatFabricMat,
      harnessAmberMat, canopyGlassMat, thrustGlowMat, emblemTex, avionicsTex,
      emblemMat, avionicsMat,
    );

    const addBox = (
      parent: THREE.Object3D,
      size: [number, number, number],
      pos: [number, number, number],
      mat: THREE.Material,
      rot: [number, number, number] = [0, 0, 0],
    ) => {
      const g = new THREE.BoxGeometry(...size);
      disposables.push(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(...pos);
      m.rotation.set(...rot);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      parent.add(m);
      return m;
    };

    // Lower Fuselage Belly & Deck Floor
    addBox(craftGroup, [1.85, 0.28, 4.4], [0, 0.58, 0.1], frameDarkMat);
    // Forward Tapered Nose Fairing
    addBox(craftGroup, [1.45, 0.34, 1.35], [0, 0.72, 2.35], hullMat, [0.16, 0, 0]);
    // Outer Cabin Side Sponsons (low enough to reveal interior crew cabin)
    addBox(craftGroup, [0.18, 0.56, 2.75], [-0.88, 0.92, 0.15], hullMat);
    addBox(craftGroup, [0.18, 0.56, 2.75], [0.88, 0.92, 0.15], hullMat);
    // Orange Sport Striping along Chines
    addBox(craftGroup, [0.04, 0.14, 3.2], [-0.98, 0.88, 0.35], orangeAccentMat);
    addBox(craftGroup, [0.04, 0.14, 3.2], [0.98, 0.88, 0.35], orangeAccentMat);
    // Aft Bulkhead & Dual Vertical Stabilizer Fins
    addBox(craftGroup, [1.72, 0.78, 0.25], [0, 1.08, -1.22], frameDarkMat);
    addBox(craftGroup, [1.55, 0.42, 1.1], [0, 0.95, -1.85], hullMat, [-0.08, 0, 0]);
    addBox(craftGroup, [0.09, 0.82, 0.9], [-0.62, 1.48, -2.1], orangeAccentMat, [0, 0, 0.14]);
    addBox(craftGroup, [0.09, 0.82, 0.9], [0.62, 1.48, -2.1], orangeAccentMat, [0, 0, -0.14]);

    // Landing Skids (Dual Parallel Tubular Skids)
    [-0.95, 0.95].forEach((sx) => {
      addBox(craftGroup, [0.1, 0.08, 3.5], [sx, 0.06, 0.1], titaniumMat);
      addBox(craftGroup, [0.08, 0.52, 0.1], [sx, 0.32, 1.05], titaniumMat, [-0.15, 0, sx > 0 ? -0.15 : 0.15]);
      addBox(craftGroup, [0.08, 0.52, 0.1], [sx, 0.32, -0.95], titaniumMat, [0.15, 0, sx > 0 ? -0.15 : 0.15]);
    });

    // Gold Phoenix Emblem on Nose Cowl & Nacelle Flanks
    const emblemGeo = new THREE.PlaneGeometry(0.68, 0.68);
    disposables.push(emblemGeo);
    const noseEmblem = new THREE.Mesh(emblemGeo, emblemMat);
    noseEmblem.position.set(0, 0.92, 2.32);
    noseEmblem.rotation.x = -Math.PI * 0.42;
    craftGroup.add(noseEmblem);

    // Real Crew Cabin Interior (2 Seats, Dual Control Sticks, Illuminated Avionics Console)
    const cabinGroup = new THREE.Group();
    craftGroup.add(cabinGroup);
    // Interior floor liner
    addBox(cabinGroup, [1.56, 0.04, 2.4], [0, 0.74, 0.15], frameDarkMat);
    // Instrument Console + Avionics Screen
    addBox(cabinGroup, [1.48, 0.38, 0.48], [0, 1.02, 1.18], frameDarkMat, [0.22, 0, 0]);
    const screenGeo = new THREE.PlaneGeometry(1.24, 0.34);
    disposables.push(screenGeo);
    const screenMesh = new THREE.Mesh(screenGeo, avionicsMat);
    screenMesh.position.set(0, 1.12, 0.94);
    screenMesh.rotation.y = Math.PI;
    screenMesh.rotation.x = 0.25;
    cabinGroup.add(screenMesh);

    // Dual Side-by-Side Crew Seats + Harnesses + Flight Sticks
    [-0.4, 0.4].forEach((cx) => {
      // Seat cushion & angled backrest & headrest
      addBox(cabinGroup, [0.54, 0.14, 0.56], [cx, 0.84, -0.15], seatFabricMat);
      addBox(cabinGroup, [0.5, 0.72, 0.12], [cx, 1.18, -0.46], seatFabricMat, [-0.18, 0, 0]);
      addBox(cabinGroup, [0.28, 0.2, 0.11], [cx, 1.62, -0.56], orangeAccentMat, [-0.12, 0, 0]);
      // 4-point crew safety harness straps
      addBox(cabinGroup, [0.06, 0.52, 0.03], [cx - 0.11, 1.18, -0.39], harnessAmberMat, [-0.18, 0, 0]);
      addBox(cabinGroup, [0.06, 0.52, 0.03], [cx + 0.11, 1.18, -0.39], harnessAmberMat, [-0.18, 0, 0]);
      // Flight control cyclic stick & grip
      const stickGeo = new THREE.CylinderGeometry(0.02, 0.025, 0.38, 10);
      disposables.push(stickGeo);
      const stick = new THREE.Mesh(stickGeo, titaniumMat);
      stick.position.set(cx, 0.95, 0.42);
      stick.rotation.x = -0.25;
      cabinGroup.add(stick);
    });
    // Center Collective / Thrust Quadrant Lever
    addBox(cabinGroup, [0.16, 0.22, 0.55], [0, 0.86, 0.2], frameDarkMat);
    addBox(cabinGroup, [0.1, 0.12, 0.06], [0, 1.02, 0.28], orangeAccentMat);

    // Hinged Glass Cockpit Canopy
    const canopyPivot = new THREE.Group();
    canopyPivot.position.set(0, 1.18, -1.1);
    craftGroup.add(canopyPivot);
    const canopyGeo = new THREE.CylinderGeometry(0.84, 0.9, 2.35, 20, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
    disposables.push(canopyGeo);
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyGlassMat);
    canopyMesh.rotation.z = Math.PI / 2;
    canopyMesh.rotation.y = Math.PI / 2;
    canopyMesh.position.set(0, 0.15, 1.25);
    canopyPivot.add(canopyMesh);
    // Canopy spine arch
    addBox(canopyPivot, [0.07, 0.07, 2.35], [0, 0.58, 1.22], frameDarkMat);

    // 4 Corner Vectored Ducted Lift/Thrust Nacelles + Spinning Turbine Blades
    const fanRotors: THREE.Group[] = [];
    const thrustDishes: THREE.Mesh[] = [];
    const nacellePositions: Array<[number, number, number]> = [
      [-1.78, 0.72, 1.52],
      [1.78, 0.72, 1.52],
      [-1.88, 0.78, -1.35],
      [1.88, 0.78, -1.35],
    ];
    const shroudGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.36, 26, 1, true);
    const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.26, 14);
    const bladeGeo = new THREE.BoxGeometry(0.54, 0.025, 0.12);
    const dishGeo = new THREE.CircleGeometry(0.64, 24);
    disposables.push(shroudGeo, hubGeo, bladeGeo, dishGeo);

    nacellePositions.forEach(([nx, ny, nz], idx) => {
      // Outrigger strut arm connecting craft hull sponson (x=±0.88) flush to outer nacelle shroud wall (|nx|-0.70)
      const sign = nx < 0 ? -1 : 1;
      const innerAnchorX = sign * 0.88;
      const outerAnchorX = nx - sign * 0.7;
      const armLen = Math.max(0.18, Math.abs(outerAnchorX - innerAnchorX));
      const armCenterX = (innerAnchorX + outerAnchorX) * 0.5;
      addBox(craftGroup, [armLen, 0.16, 0.3], [armCenterX, ny, nz], titaniumMat);

      const nacGroup = new THREE.Group();
      nacGroup.position.set(nx, ny, nz);
      craftGroup.add(nacGroup);

      // Outer duct ring
      const shroud = new THREE.Mesh(shroudGeo, hullMat);
      shroud.material.side = THREE.DoubleSide;
      shroud.castShadow = !isSoftwareGl;
      nacGroup.add(shroud);

      // Inner rotor hub & 6 turbine blades
      const rotor = new THREE.Group();
      const hub = new THREE.Mesh(hubGeo, orangeAccentMat);
      rotor.add(hub);
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(bladeGeo, titaniumMat);
        const ang = (b / 6) * Math.PI * 2;
        blade.position.set(Math.cos(ang) * 0.32, 0, Math.sin(ang) * 0.32);
        blade.rotation.y = -ang;
        blade.rotation.x = 0.28;
        rotor.add(blade);
      }
      nacGroup.add(rotor);
      fanRotors.push(rotor);

      // Vectored thruster glow disc
      const dish = new THREE.Mesh(dishGeo, thrustGlowMat);
      dish.rotation.x = Math.PI / 2;
      dish.position.y = -0.16;
      nacGroup.add(dish);
      thrustDishes.push(dish);

      // Side Phoenix emblem badge on forward nacelles
      if (idx < 2) {
        const badgeGeo = new THREE.PlaneGeometry(0.32, 0.32);
        disposables.push(badgeGeo);
        const badge = new THREE.Mesh(badgeGeo, emblemMat);
        badge.position.set(nx < 0 ? -0.73 : 0.73, 0, 0);
        badge.rotation.y = nx < 0 ? -Math.PI / 2 : Math.PI / 2;
        nacGroup.add(badge);
      }
    });

    // Hardpoint Mounting Preview of Active Space Part on Starboard Structural Bay
    addBox(craftGroup, [0.16, 0.09, 0.18], [1.05, 1.02, 0.45], titaniumMat);
    const hardpointMeshGeo = new THREE.BoxGeometry(0.34, 0.22, 0.30);
    disposables.push(hardpointMeshGeo);
    const hardpointMesh = new THREE.Mesh(hardpointMeshGeo, orangeAccentMat);
    hardpointMesh.position.set(1.28, 1.02, 0.45);
    craftGroup.add(hardpointMesh);

    function syncCraftState() {
      craftGroup.visible = !emptyRef.current;
      canopyPivot.rotation.x = canopyRef.current ? -0.58 : 0;
      hullMat.transparent = cutawayRef.current;
      hullMat.opacity = cutawayRef.current ? 0.28 : 1.0;
      hullMat.needsUpdate = true;

      thrustGlowMat.opacity = hoverRef.current ? 0.65 : 0.14;
      thrustDishes.forEach((d) => {
        d.visible = hoverRef.current;
      });

      const s = specsRef.current;
      const sx = THREE.MathUtils.clamp(s.widthIn / 10, 0.18, 0.85);
      const sy = THREE.MathUtils.clamp(s.heightIn / 10, 0.18, 0.85);
      const sz = THREE.MathUtils.clamp(s.depthIn / 4, 0.12, 0.6);
      hardpointMesh.scale.set(sx, sy, sz);
      hardpointMesh.position.x = 1.13 + 0.17 * sx + 0.004;
    }
    syncFnRef.current = syncCraftState;
    syncCraftState();

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let loopActive = false;
    let lastTime = performance.now();
    let hoverPhase = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 70);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 70);
      }
    }

    function advanceMotion(dt: number) {
      if (camGoalRef.current.active) {
        const g = camGoalRef.current;
        camera.position.lerp(g.pos, Math.min(1, dt * 6.5));
        controls.target.lerp(g.target, Math.min(1, dt * 6.5));
        if (camera.position.distanceTo(g.pos) < 0.02) {
          camera.position.copy(g.pos);
          controls.target.copy(g.target);
          g.active = false;
        }
      }

      if (hoverRef.current && !emptyRef.current) {
        hoverPhase += dt * 4.5;
        craftGroup.position.y = 0.18 + Math.sin(hoverPhase * 0.85) * 0.08;
        fanRotors.forEach((rot, idx) => {
          rot.rotation.y += dt * (idx % 2 === 0 ? 18 : -18);
        });
      } else {
        craftGroup.position.y = 0;
      }
    }

    function requestRender() {
      if (disposed || loopActive) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        advanceMotion(dt);
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (camGoalRef.current.active || renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }
    requestRenderFnRef.current = requestRender;

    function tick() {
      if (disposed) return;
      if (!hoverRef.current) {
        loopActive = false;
        requestRender();
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      advanceMotion(dt);
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function kickLoop() {
      if (disposed || loopActive) return;
      loopActive = true;
      lastTime = performance.now();
      if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
      else frameId = requestAnimationFrame(tick);
    }
    kickLoopFnRef.current = kickLoop;

    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container || disposed) return;
      const nw = Math.max(container.clientWidth, 320);
      const nh = Math.max(container.clientHeight, 300);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    const obs = new ResizeObserver(onResize);
    obs.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      obs.disconnect();
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      bundle.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className={`relative w-full overflow-hidden rounded-sm border border-[#243244] bg-[#090d12] ${heightClass}`}>
      <div ref={mountRef} data-testid="phoenix-hover-canvas" className="w-full h-full" />
      {emptyRoom && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="px-4 py-2.5 bg-[#0b1017]/90 border border-[#243244] rounded-sm font-mono text-xs text-slate-300 text-center">
            EMPTY DESIGN ROOM — Ready. Click &ldquo;Load Phoenix Hover Craft (First Product)&rdquo; to place the crewed craft.
          </div>
        </div>
      )}
    </div>
  );
}
