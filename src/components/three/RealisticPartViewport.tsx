import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AutoPart3dArchetype,
  AutoPartKnowledgeItem,
} from '../../data/autoPartsKnowledge';
import { detectSoftwareWebGL } from './webglUtils';
import {
  configureShowroomLighting,
  createPbrMaterial,
  initShowroomBundle,
} from './showroomPbrRenderer';

export type PreviewPartModel =
  | 'gasket-mls'
  | 'intake-gasket'
  | 'cylinder-bore'
  | 'blower-manifold'
  | 'camless-head'
  | 'orange-block'
  | 'header-flange'
  | 'gearbox-unit';

interface RealisticPartViewportProps {
  model?: PreviewPartModel;
  variantId?: string;
  autoPart?: AutoPartKnowledgeItem | null;
  title?: string;
  heightClass?: string;
}

export function RealisticPartViewport({
  model = 'orange-block',
  variantId,
  autoPart = null,
  heightClass = 'h-[240px]',
}: RealisticPartViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rebuildRef = useRef<
    ((kind: PreviewPartModel, variant?: string, part?: AutoPartKnowledgeItem | null) => void) | null
  >(null);

  useEffect(() => {
    rebuildRef.current?.(model, variantId, autoPart);
  }, [model, variantId, autoPart]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const w = Math.max(container.clientWidth, 260);
    const h = Math.max(container.clientHeight, 200);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const bundle = initShowroomBundle(renderer);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c121a);
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 60);
    camera.position.set(2.3, 1.85, 2.75);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.42, 0);

    // Bench ground plane
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.85,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const shadowDiscGeo = new THREE.CircleGeometry(1.4, 32);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x020407,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    scene.add(shadowDisc);

    const partGroup = new THREE.Group();
    scene.add(partGroup);

    const disposables: Array<{ dispose: () => void }> = [floorGeo, floorMat, shadowDiscGeo, shadowDiscMat];
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const s = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (s === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
          else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    let partGeos: THREE.BufferGeometry[] = [];
    let partMats: THREE.Material[] = [];

    function clearPart() {
      partGroup.clear();
      partGroup.scale.set(1, 1, 1);
      partGeos.forEach((g) => g.dispose());
      partMats.forEach((m) => m.dispose());
      partGeos = [];
      partMats = [];
    }

    function addMesh(
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
    ) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.rotation.set(...rot);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      partGroup.add(m);
      partGeos.push(geo);
      partMats.push(mat);
      return m;
    }

    function buildAutoPartArchetype(part: AutoPartKnowledgeItem) {
      const arch: AutoPart3dArchetype = part.part3dArchetype;
      const steel = createPbrMaterial('machinedSteel', bundle);
      const polished = createPbrMaterial('polishedAluminum', bundle);
      const brushed = createPbrMaterial('brushedAluminum', bundle);
      const iron = createPbrMaterial('castIron', bundle);
      const brass = createPbrMaterial('warmBrass', bundle);
      const blueCap = createPbrMaterial('blueAnodizedCap', bundle);
      const orange = createPbrMaterial('chevyOrangeBlock', bundle);
      const headerSs = createPbrMaterial('stainlessHeader', bundle);
      const rubber = createPbrMaterial('rubberMatte', bundle);
      const darkAnod = createPbrMaterial('blackAnodized', bundle);
      const copper = createPbrMaterial('copperWinding', bundle);
      const springMat = createPbrMaterial('chromeSpring', bundle);

      // Compute normalized aspect ratio from verified SOURCED dimensions (preserve shape proportions!)
      const l = part.dimensionsIn.lengthIn ?? 12;
      const w = part.dimensionsIn.widthIn ?? 8;
      const h = part.dimensionsIn.heightIn ?? 6;
      const maxDim = Math.max(l, w, h, 1);
      const scaleX = THREE.MathUtils.clamp((l / maxDim) * 1.9, 0.4, 2.0);
      const scaleY = THREE.MathUtils.clamp((h / maxDim) * 1.4, 0.35, 1.5);
      const scaleZ = THREE.MathUtils.clamp((w / maxDim) * 1.5, 0.35, 1.6);

      if (arch === 'crankshaft') {
        addMesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 20), steel, [0, 0.52, 0], [0, 0, Math.PI / 2]);
        for (let i = 0; i < 4; i++) {
          const x = -0.72 + i * 0.48;
          const throwDir = i % 2 === 0 ? 1 : -1;
          addMesh(new THREE.BoxGeometry(0.11, 0.36, 0.24), iron, [x, 0.52 + throwDir * 0.08, 0]);
          addMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.18, 16), polished, [x + 0.14, 0.52 + throwDir * 0.14, 0], [0, 0, Math.PI / 2]);
        }
        addMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 28), darkAnod, [-1.14, 0.52, 0], [0, 0, Math.PI / 2]);
      } else if (arch === 'piston') {
        const crownR = THREE.MathUtils.clamp(((part.dimensionsIn.boreOrDiaIn ?? 4.0) / 4.0) * 0.42, 0.28, 0.65);
        addMesh(new THREE.CylinderGeometry(crownR, crownR, 0.44, 32), polished, [0, 0.58, 0]);
        for (const ry of [0.73, 0.68, 0.63]) {
          addMesh(new THREE.TorusGeometry(crownR + 0.01, 0.014, 8, 32), steel, [0, ry, 0], [Math.PI / 2, 0, 0]);
        }
        addMesh(new THREE.CylinderGeometry(0.12, 0.12, crownR * 2.1, 20), steel, [0, 0.5, 0], [0, 0, Math.PI / 2]);
      } else if (arch === 'conrod') {
        addMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 24), steel, [-0.65, 0.42, 0], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.BoxGeometry(1.15, 0.12, 0.11), steel, [-0.05, 0.42, 0]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.15, 20), bronzeOrBrass(brass), [0.58, 0.42, 0], [Math.PI / 2, 0, 0]);
      } else if (arch === 'cylinder-head') {
        addMesh(new THREE.BoxGeometry(1.9, 0.42, 0.72), brushed, [0, 0.28, 0]);
        for (let i = 0; i < 8; i++) {
          const x = -0.78 + i * 0.22;
          addMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 16), springMat, [x, 0.64, 0]);
          addMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16), i % 2 === 0 ? blueCap : brass, [x, 0.82, 0]);
        }
      } else if (arch === 'transmission-bellhousing') {
        buildModel('gearbox-unit', part.name);
        return;
      } else if (arch === 'differential-axle') {
        addMesh(new THREE.SphereGeometry(0.36, 24, 20), iron, [0, 0.48, 0]);
        addMesh(new THREE.CylinderGeometry(0.09, 0.11, 2.0, 20), iron, [0, 0.48, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.09, 24), steel, [-1.02, 0.48, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.09, 24), steel, [1.02, 0.48, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 18), polished, [0, 0.48, 0.38], [Math.PI / 2, 0, 0]);
      } else if (arch === 'driveshaft-ujoint') {
        addMesh(new THREE.CylinderGeometry(0.11, 0.11, 1.9, 24), polished, [0, 0.45, 0], [0, 0, Math.PI / 2]);
        for (const x of [-0.98, 0.98]) {
          addMesh(new THREE.BoxGeometry(0.18, 0.26, 0.22), steel, [x, 0.45, 0]);
          addMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 12), brass, [x, 0.45, 0], [Math.PI / 2, 0, 0]);
        }
      } else if (arch === 'coilover-strut') {
        addMesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 20), darkAnod, [0, 0.72, 0]);
        addMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 16), steel, [0, 1.15, 0]);
        for (let i = 0; i < 7; i++) {
          addMesh(new THREE.TorusGeometry(0.14, 0.024, 10, 24), orange, [0, 0.48 + i * 0.12, 0], [Math.PI / 2, 0, 0]);
        }
        addMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 20), blueCap, [0, 1.44, 0]);
      } else if (arch === 'control-arm') {
        addMesh(new THREE.BoxGeometry(0.12, 0.09, 1.15), steel, [-0.45, 0.3, 0], [0, 0.42, 0]);
        addMesh(new THREE.BoxGeometry(0.12, 0.09, 1.15), steel, [0.45, 0.3, 0], [0, -0.42, 0]);
        addMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 18), brass, [0, 0.32, 0.48]);
        addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 14), rubber, [-0.68, 0.3, -0.46], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 14), rubber, [0.68, 0.3, -0.46], [0, 0, Math.PI / 2]);
      } else if (arch === 'sway-bar') {
        addMesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 18), blueCap, [0, 0.38, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.BoxGeometry(0.08, 0.08, 0.68), blueCap, [-0.92, 0.38, 0.32]);
        addMesh(new THREE.BoxGeometry(0.08, 0.08, 0.68), blueCap, [0.92, 0.38, 0.32]);
        addMesh(new THREE.BoxGeometry(0.14, 0.16, 0.16), rubber, [-0.55, 0.38, 0]);
        addMesh(new THREE.BoxGeometry(0.14, 0.16, 0.16), rubber, [0.55, 0.38, 0]);
      } else if (arch === 'steering-rack') {
        addMesh(new THREE.CylinderGeometry(0.09, 0.09, 1.85, 20), polished, [0, 0.36, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16), darkAnod, [-0.42, 0.48, 0.06], [0.4, 0, 0.2]);
        addMesh(new THREE.CylinderGeometry(0.075, 0.045, 0.35, 16), rubber, [-0.95, 0.36, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.075, 0.045, 0.35, 16), rubber, [0.95, 0.36, 0], [0, 0, -Math.PI / 2]);
      } else if (arch === 'steering-knuckle') {
        addMesh(new THREE.BoxGeometry(0.32, 0.88, 0.24), steel, [0, 0.56, 0]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 20), steel, [0.22, 0.56, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.BoxGeometry(0.45, 0.12, 0.14), iron, [-0.24, 0.34, 0.18]);
      } else if (arch === 'brake-rotor-caliper') {
        const rotorR = THREE.MathUtils.clamp(((part.dimensionsIn.boreOrDiaIn ?? 12.8) / 14) * 0.62, 0.44, 0.78);
        addMesh(new THREE.CylinderGeometry(rotorR, rotorR, 0.09, 36), steel, [0, 0.65, 0], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.CylinderGeometry(rotorR * 0.48, rotorR * 0.48, 0.18, 24), darkAnod, [0, 0.65, 0.04], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.BoxGeometry(0.34, 0.54, 0.26), orange, [rotorR * 0.78, 0.78, 0]);
      } else if (arch === 'brake-master-cylinder') {
        addMesh(new THREE.CylinderGeometry(0.14, 0.16, 0.96, 20), brushed, [0, 0.42, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.BoxGeometry(0.54, 0.32, 0.34), polished, [0.05, 0.66, 0]);
        addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), brass, [-0.15, 0.42, 0.18], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), brass, [0.15, 0.42, 0.18], [Math.PI / 2, 0, 0]);
      } else if (arch === 'alternator') {
        addMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.58, 24), brushed, [0, 0.52, 0], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.TorusGeometry(0.34, 0.05, 10, 24), copper, [0, 0.52, 0]);
        addMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 20), darkAnod, [0, 0.52, 0.38], [Math.PI / 2, 0, 0]);
      } else if (arch === 'starter-motor') {
        addMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.92, 20), iron, [0, 0.42, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.54, 16), brushed, [0.06, 0.68, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 16), polished, [-0.58, 0.42, 0], [0, 0, Math.PI / 2]);
      } else if (arch === 'ecu-harness') {
        addMesh(new THREE.BoxGeometry(1.1, 0.22, 0.85), darkAnod, [0, 0.32, 0]);
        for (const x of [-0.36, 0, 0.36]) {
          addMesh(new THREE.BoxGeometry(0.24, 0.16, 0.18), blueCap, [x, 0.34, 0.48]);
          addMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 10), rubber, [x, 0.34, 0.78], [Math.PI / 2, 0, 0]);
        }
      } else if (arch === 'fuel-rail-injectors') {
        addMesh(new THREE.BoxGeometry(1.75, 0.14, 0.14), blueCap, [0, 0.78, 0]);
        for (let i = 0; i < 4; i++) {
          const x = -0.58 + i * 0.38;
          addMesh(new THREE.CylinderGeometry(0.055, 0.045, 0.36, 16), darkAnod, [x, 0.54, 0]);
          addMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 16), orange, [x, 0.65, 0]);
        }
      } else if (arch === 'fuel-pump-regulator') {
        addMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 20), darkAnod, [-0.35, 0.52, 0]);
        addMesh(new THREE.BoxGeometry(0.42, 0.42, 0.38), blueCap, [0.38, 0.48, 0]);
        addMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), brass, [0.38, 0.75, 0]);
      } else if (arch === 'radiator-core') {
        addMesh(new THREE.BoxGeometry(1.75, 1.05, 0.18), polished, [0, 0.62, 0]);
        addMesh(new THREE.BoxGeometry(0.14, 1.08, 0.24), brushed, [-0.94, 0.62, 0]);
        addMesh(new THREE.BoxGeometry(0.14, 1.08, 0.24), brushed, [0.94, 0.62, 0]);
        addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 16), brass, [0.85, 1.18, 0]);
      } else if (arch === 'water-pump') {
        addMesh(new THREE.CylinderGeometry(0.32, 0.36, 0.28, 22), polished, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.CylinderGeometry(0.12, 0.14, 0.38, 18), polished, [0, 0.5, 0.28], [Math.PI / 2, 0, 0]);
        addMesh(new THREE.BoxGeometry(1.15, 0.26, 0.18), polished, [0, 0.48, -0.06]);
      } else if (arch === 'tubular-header') {
        addMesh(new THREE.BoxGeometry(1.65, 0.1, 0.28), headerSs, [0, 0.22, 0]);
        for (let i = 0; i < 4; i++) {
          const x = -0.56 + i * 0.38;
          addMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.62, 16), headerSs, [x, 0.54, 0.1], [0.28, 0, 0]);
        }
        addMesh(new THREE.CylinderGeometry(0.14, 0.16, 0.42, 18), headerSs, [0.05, 0.78, 0.26], [Math.PI / 2, 0, 0]);
      } else if (arch === 'muffler-cat') {
        addMesh(new THREE.BoxGeometry(1.25, 0.34, 0.68), headerSs, [0, 0.42, 0]);
        addMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 18), headerSs, [-0.82, 0.42, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 18), headerSs, [0.82, 0.42, 0], [0, 0, Math.PI / 2]);
      } else if (arch === 'chassis-crossmember') {
        addMesh(new THREE.BoxGeometry(1.9, 0.18, 0.28), darkAnod, [0, 0.32, 0]);
        addMesh(new THREE.BoxGeometry(0.32, 0.14, 0.36), darkAnod, [0, 0.24, 0]);
        addMesh(new THREE.BoxGeometry(0.24, 0.26, 0.38), steel, [-0.88, 0.34, 0]);
        addMesh(new THREE.BoxGeometry(0.24, 0.26, 0.38), steel, [0.88, 0.34, 0]);
      } else {
        // roll-cage-hoop
        addMesh(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 16), steel, [-0.72, 0.72, 0]);
        addMesh(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 16), steel, [0.72, 0.72, 0]);
        addMesh(new THREE.CylinderGeometry(0.055, 0.055, 1.46, 16), steel, [0, 1.38, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.045, 0.045, 1.52, 16), steel, [0, 0.88, 0], [0, 0, Math.PI / 2 + 0.56]);
      }

      // Scale subtly to reflect verified proportions
      partGroup.scale.set(
        THREE.MathUtils.clamp(scaleX * 0.78, 0.72, 1.3),
        THREE.MathUtils.clamp(scaleY * 0.95, 0.75, 1.25),
        THREE.MathUtils.clamp(scaleZ * 0.85, 0.75, 1.25),
      );
      requestRender();
    }

    function bronzeOrBrass(m: THREE.Material) {
      return m;
    }

    function buildModel(kind: PreviewPartModel, variant?: string, part?: AutoPartKnowledgeItem | null) {
      clearPart();
      if (part) {
        buildAutoPartArchetype(part);
        return;
      }
      if (kind === 'gasket-mls') {
        const steelMat = createPbrMaterial('stainlessHeader', bundle);
        const rubberBead = createPbrMaterial('rubberMatte', bundle);
        addMesh(new THREE.BoxGeometry(2.2, 0.08, 0.96), steelMat, [0, 0.25, 0]);
        for (const x of [-0.66, -0.22, 0.22, 0.66]) {
          addMesh(new THREE.TorusGeometry(0.16, 0.02, 12, 24), rubberBead, [x, 0.29, 0], [Math.PI / 2, 0, 0]);
        }
      } else if (kind === 'intake-gasket') {
        const aramid = createPbrMaterial('castIron', bundle);
        const brassRim = createPbrMaterial('warmBrass', bundle);
        addMesh(new THREE.BoxGeometry(2.1, 0.07, 0.56), aramid, [0, 0.24, 0]);
        for (const x of [-0.72, -0.32, 0.32, 0.72]) {
          addMesh(new THREE.BoxGeometry(0.22, 0.085, 0.32), brassRim, [x, 0.24, 0]);
        }
      } else if (kind === 'cylinder-bore') {
        const iron = createPbrMaterial('castIron', bundle);
        const steel = createPbrMaterial('machinedSteel', bundle);
        const brass = createPbrMaterial('warmBrass', bundle);
        addMesh(new THREE.CylinderGeometry(0.55, 0.55, 1.15, 28, 1, true), iron, [0, 0.62, 0]);
        addMesh(new THREE.CylinderGeometry(0.49, 0.49, 0.26, 28), steel, [0, 0.85, 0]);
        addMesh(new THREE.TorusGeometry(0.50, 0.025, 10, 28), brass, [0, 0.92, 0], [Math.PI / 2, 0, 0]);
      } else if (kind === 'blower-manifold') {
        const blowerAl = createPbrMaterial('polishedBlower', bundle);
        const polAl = createPbrMaterial('polishedAluminum', bundle);
        const brass = createPbrMaterial('warmBrass', bundle);
        addMesh(new THREE.BoxGeometry(1.5, 0.24, 1.75), polAl, [0, 0.2, 0]);
        addMesh(new THREE.BoxGeometry(0.95, 0.62, 1.45), blowerAl, [0, 0.62, 0]);
        for (const x of [-0.34, -0.17, 0, 0.17, 0.34]) {
          addMesh(new THREE.BoxGeometry(0.05, 0.07, 1.38), polAl, [x, 0.95, 0]);
        }
        addMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.2, 24), polAl, [-0.22, 1.06, -0.1]);
        addMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.2, 24), polAl, [0.22, 1.06, -0.1]);
        addMesh(new THREE.CylinderGeometry(0.28, 0.22, 0.45, 24), polAl, [0, 1.18, 0.38], [Math.PI / 2.2, 0, 0]);
        addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), brass, [0.52, 0.55, 0.68], [0, 0, Math.PI / 2]);
      } else if (kind === 'camless-head') {
        const brushed = createPbrMaterial('brushedAluminum', bundle);
        const polAl = createPbrMaterial('polishedAluminum', bundle);
        const blackRail = createPbrMaterial('blackAnodized', bundle);
        const blueCap = createPbrMaterial('blueAnodizedCap', bundle);
        const springMat = createPbrMaterial('chromeSpring', bundle);
        addMesh(new THREE.BoxGeometry(1.9, 0.34, 0.62), brushed, [0, 0.22, 0]);
        for (let i = 0; i < 8; i++) {
          const x = -0.78 + i * 0.22;
          addMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 16), polAl, [x, 0.62, 0]);
          addMesh(new THREE.TorusGeometry(0.068, 0.014, 8, 16), springMat, [x, 0.43, 0], [Math.PI / 2, 0, 0]);
          addMesh(new THREE.TorusGeometry(0.068, 0.014, 8, 16), springMat, [x, 0.48, 0], [Math.PI / 2, 0, 0]);
          const isIntake = i === 1 || i === 2 || i === 5 || i === 6;
          addMesh(
            new THREE.CylinderGeometry(0.06, 0.06, 0.06, 16),
            isIntake ? blueCap : blackRail,
            [x, 0.87, 0],
          );
        }
        addMesh(new THREE.BoxGeometry(1.75, 0.08, 0.14), blackRail, [0, 0.94, 0]);
      } else if (kind === 'orange-block') {
        const orange = createPbrMaterial('chevyOrangeBlock', bundle);
        const polAl = createPbrMaterial('polishedAluminum', bundle);
        const steel = createPbrMaterial('machinedSteel', bundle);
        addMesh(new THREE.BoxGeometry(1.05, 0.52, 1.8), orange, [0, 0.35, 0]);
        addMesh(new THREE.BoxGeometry(0.55, 0.55, 1.75), orange, [-0.5, 0.65, 0], [0, 0, Math.PI / 4]);
        addMesh(new THREE.BoxGeometry(0.55, 0.55, 1.75), orange, [0.5, 0.65, 0], [0, 0, -Math.PI / 4]);
        addMesh(new THREE.BoxGeometry(0.95, 0.65, 0.12), polAl, [0, 0.45, 0.94]);
        addMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 24), steel, [0, 0.35, 1.04], [Math.PI / 2, 0, 0]);
      } else if (kind === 'gearbox-unit') {
        const key = (variant ?? 'TH350').toLowerCase();
        const is9310 = key.includes('9310');
        const isZf = key.includes('zf');
        const isDct = key.includes('dual');
        const isTh400 = key.includes('th400');
        const mainMat = createPbrMaterial(
          isZf ? 'castIron' : is9310 ? 'blackAnodized' : isTh400 ? 'polishedAluminum' : 'brushedAluminum',
          bundle,
        );
        const accentMat = createPbrMaterial(
          isTh400 ? 'warmBrass' : isDct ? 'blueAnodizedCap' : is9310 ? 'blueAnodizedCap' : 'machinedSteel',
          bundle,
        );
        const steelMat = createPbrMaterial('machinedSteel', bundle);
        const lengthScale = isZf || isDct ? 1.15 : isTh400 ? 1.05 : 1.0;

        addMesh(new THREE.CylinderGeometry(0.32, 0.48, 0.48, 24), mainMat, [-0.72 * lengthScale, 0.52, 0], [0, 0, Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 16), steelMat, [-1.05 * lengthScale, 0.52, 0], [0, 0, Math.PI / 2]);
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2;
          addMesh(
            new THREE.CylinderGeometry(0.025, 0.025, 0.08, 10),
            accentMat,
            [-0.92 * lengthScale, 0.52 + Math.cos(ang) * 0.42, Math.sin(ang) * 0.42],
            [0, 0, Math.PI / 2],
          );
        }
        addMesh(new THREE.BoxGeometry(0.86 * lengthScale, 0.56, 0.58), mainMat, [-0.08, 0.52, 0]);
        addMesh(new THREE.BoxGeometry(0.72 * lengthScale, 0.10, 0.62), accentMat, [-0.08, 0.22, 0]);
        for (let r = -3; r <= 3; r++) {
          addMesh(new THREE.BoxGeometry(0.04, 0.58, 0.62), accentMat, [-0.08 + r * 0.11, 0.52, 0]);
        }
        addMesh(new THREE.BoxGeometry(0.38, 0.14, 0.26), accentMat, [0.18, 0.86, 0]);
        addMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 14), steelMat, [0.22, 1.02, 0], [0, 0, -0.2]);
        addMesh(new THREE.CylinderGeometry(0.24, 0.14, 0.58 * lengthScale, 20), mainMat, [0.58 * lengthScale, 0.52, 0], [0, 0, -Math.PI / 2]);
        addMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 18), steelMat, [0.96 * lengthScale, 0.52, 0], [0, 0, Math.PI / 2]);
      } else {
        const ss = createPbrMaterial('stainlessHeader', bundle);
        addMesh(new THREE.BoxGeometry(1.85, 0.12, 0.42), ss, [0, 0.25, 0]);
        for (const x of [-0.62, -0.2, 0.2, 0.62]) {
          addMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.45, 18), ss, [x, 0.48, 0], [0.2, 0, 0]);
        }
      }
      requestRender();
    }

    rebuildRef.current = buildModel;
    buildModel(model, variantId, autoPart);

    controls.addEventListener('change', requestRender);
    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(container.clientWidth, 260);
      const nh = Math.max(container.clientHeight, 200);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    resizeObs.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.dispose();
      clearPart();
      disposables.forEach((d) => d.dispose());
      bundle.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid={`realistic-part-preview-${autoPart ? autoPart.id : model}`}
      className={`w-full ${heightClass} rounded-sm overflow-hidden border border-[#243244] bg-[#0c121a]`}
    />
  );
}

