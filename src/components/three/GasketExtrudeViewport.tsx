import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { detectSoftwareWebGL } from './webglUtils';
import {
  configureShowroomLighting,
  createPbrMaterial,
  initShowroomBundle,
} from './showroomPbrRenderer';

interface GasketExtrudeViewportProps {
  widthIn: number;
  heightIn: number;
  filletIn: number;
  holeDiaIn: number;
  thicknessIn: number;
  holeCount: number;
  threadedHoles?: boolean;
  threadPitchTpi?: number;
  pocketDepthIn?: number;
  countersinkEnabled?: boolean;
  flangePreviewEnabled?: boolean;
  flangeBoltCircleIn?: number;
  flangeBoltCount?: number;
}

export function GasketExtrudeViewport({
  widthIn,
  heightIn,
  filletIn,
  holeDiaIn,
  thicknessIn,
  holeCount,
  threadedHoles = true,
  threadPitchTpi = 16,
  pocketDepthIn = 0,
  countersinkEnabled = false,
  flangePreviewEnabled = false,
  flangeBoltCircleIn = 3.25,
  flangeBoltCount = 6,
}: GasketExtrudeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rebuildFnRef = useRef<((p: GasketExtrudeViewportProps) => void) | null>(null);

  useEffect(() => {
    rebuildFnRef.current?.({
      widthIn,
      heightIn,
      filletIn,
      holeDiaIn,
      thicknessIn,
      holeCount,
      threadedHoles,
      threadPitchTpi,
      pocketDepthIn,
      countersinkEnabled,
      flangePreviewEnabled,
      flangeBoltCircleIn,
      flangeBoltCount,
    });
  }, [
    widthIn,
    heightIn,
    filletIn,
    holeDiaIn,
    thicknessIn,
    holeCount,
    threadedHoles,
    threadPitchTpi,
    pocketDepthIn,
    countersinkEnabled,
    flangePreviewEnabled,
    flangeBoltCircleIn,
    flangeBoltCount,
  ]);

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

    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight, 240);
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
    scene.background = new THREE.Color(0x0a1018);
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 100);
    camera.position.set(2.35, 3.0, 4.45);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);

    const floorGeo = new THREE.PlaneGeometry(10, 10);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.85,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.35;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const shadowDiscGeo = new THREE.CircleGeometry(1.5, 32);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x020407,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -0.34;
    scene.add(shadowDisc);

    const gasketGroup = new THREE.Group();
    scene.add(gasketGroup);

    const plateMat = createPbrMaterial('stainlessHeader', bundle);
    const vitonMat = createPbrMaterial('rubberMatte', bundle);
    const flangeMat = createPbrMaterial('polishedAluminum', bundle);
    const boltMat = createPbrMaterial('warmBrass', bundle);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 });

    let dynamicGeos: THREE.BufferGeometry[] = [];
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

    function clearDynamic() {
      gasketGroup.clear();
      dynamicGeos.forEach((g) => g.dispose());
      dynamicGeos = [];
    }

    function buildPlate(p: GasketExtrudeViewportProps) {
      clearDynamic();

      const scale = 0.1;
      const bw = Math.max(4, p.widthIn) * scale;
      const bh = Math.max(3, p.heightIn) * scale;
      const r = Math.min(p.filletIn * scale, Math.min(bw, bh) * 0.42);
      const depth = Math.max(0.05, p.thicknessIn) * scale * 4;

      const hw = bw / 2;
      const hh = bh / 2;
      const shape = new THREE.Shape();
      shape.moveTo(-hw + r, -hh);
      shape.lineTo(hw - r, -hh);
      shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
      shape.lineTo(hw, hh - r);
      shape.quadraticCurveTo(hw, hh, hw - r, hh);
      shape.lineTo(-hw + r, hh);
      shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
      shape.lineTo(-hw, -hh + r);
      shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

      const holeR = Math.max(0.1, p.holeDiaIn) * 0.5 * scale;
      for (let i = 0; i < p.holeCount; i++) {
        const hx = p.holeCount === 1 ? 0 : -hw * 0.65 + (i / (p.holeCount - 1)) * (hw * 1.3);
        const holePath = new THREE.Path();
        holePath.absarc(hx, 0, holeR, 0, Math.PI * 2, true);
        shape.holes.push(holePath);
      }

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      geo.rotateX(-Math.PI / 2);
      geo.center();

      const mesh = new THREE.Mesh(geo, plateMat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      const edges = new THREE.EdgesGeometry(geo, 24);
      mesh.add(new THREE.LineSegments(edges, edgeMat));
      gasketGroup.add(mesh);
      dynamicGeos.push(geo, edges);

      // Matte Viton elastomeric sealing beads around each bore hole on top face
      const beadGeo = new THREE.TorusGeometry(holeR + 0.018, 0.01, 10, 24);
      beadGeo.rotateX(Math.PI / 2);
      dynamicGeos.push(beadGeo);

      // Tapped internal helical threads & optional countersink collar inside each bore hole
      let threadGeo: THREE.TubeGeometry | null = null;
      if (p.threadedHoles) {
        const turns = Math.max(2.5, Math.min(6, (p.threadPitchTpi ?? 16) * 0.22));
        const pts: THREE.Vector3[] = [];
        const steps = 36;
        const threadH = depth * 0.85;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const ang = t * Math.PI * 2 * turns;
          pts.push(
            new THREE.Vector3(
              Math.cos(ang) * (holeR - 0.004),
              -threadH * 0.5 + t * threadH,
              Math.sin(ang) * (holeR - 0.004),
            ),
          );
        }
        threadGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, 0.0045, 6, false);
        dynamicGeos.push(threadGeo);
      }

      let cskGeo: THREE.CylinderGeometry | null = null;
      if (p.countersinkEnabled) {
        cskGeo = new THREE.CylinderGeometry(holeR + 0.025, holeR, 0.024, 24, 1, true);
        dynamicGeos.push(cskGeo);
      }

      for (let i = 0; i < p.holeCount; i++) {
        const hx = p.holeCount === 1 ? 0 : -hw * 0.65 + (i / (p.holeCount - 1)) * (hw * 1.3);
        const bead = new THREE.Mesh(beadGeo, vitonMat);
        bead.position.set(hx, depth / 2 + 0.012, 0);
        gasketGroup.add(bead);

        if (threadGeo) {
          const threadMesh = new THREE.Mesh(threadGeo, flangeMat);
          threadMesh.position.set(hx, 0, 0);
          gasketGroup.add(threadMesh);
        }
        if (cskGeo) {
          const cskMesh = new THREE.Mesh(cskGeo, flangeMat);
          cskMesh.position.set(hx, depth / 2 + 0.002, 0);
          gasketGroup.add(cskMesh);
        }
      }

      // Milled CNC Pocket Reliefs on Plate Top Face (offset ±Z clear of z=0 bore centerline)
      const pocketD = p.pocketDepthIn ?? 0;
      if (pocketD > 0.001) {
        const pDepthScaled = Math.min(depth * 0.85, pocketD * scale * 4);
        const pW = bw * 0.34;
        const pH = bh * 0.24;
        const pocketOffsetZ = Math.max(holeR + pH * 0.5 + 0.04, bh * 0.29);
        const pocketMat = vitonMat;
        [-pocketOffsetZ, pocketOffsetZ].forEach((pz) => {
          const pGeo = new THREE.BoxGeometry(pW, pDepthScaled, pH);
          const pMesh = new THREE.Mesh(pGeo, pocketMat);
          pMesh.position.set(0, depth / 2 - pDepthScaled * 0.42 + 0.012, pz);
          const pEdge = new THREE.EdgesGeometry(pGeo, 20);
          pMesh.add(new THREE.LineSegments(pEdge, edgeMat));
          gasketGroup.add(pMesh);
          dynamicGeos.push(pGeo, pEdge);
        });
      }

      // Optional Circular Flange Bolt-Circle Preview (circular flanges ONLY)
      if (p.flangePreviewEnabled) {
        const bcR = Math.max(0.15, (p.flangeBoltCircleIn ?? 3.25) * 0.5 * scale);
        const flangeOuterR = bcR + 0.14;
        const flangeGeo = new THREE.CylinderGeometry(flangeOuterR, flangeOuterR, 0.07, 28);
        const flangeMesh = new THREE.Mesh(flangeGeo, flangeMat);
        flangeMesh.position.set(0, depth / 2 + 0.22, 0);
        gasketGroup.add(flangeMesh);
        dynamicGeos.push(flangeGeo);

        const count = Math.max(3, Math.min(12, p.flangeBoltCount ?? 6));
        const boltGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.11, 10);
        dynamicGeos.push(boltGeo);
        for (let b = 0; b < count; b++) {
          const ang = (b * Math.PI * 2) / count;
          const bolt = new THREE.Mesh(boltGeo, boltMat);
          bolt.position.set(Math.cos(ang) * bcR, depth / 2 + 0.23, Math.sin(ang) * bcR);
          gasketGroup.add(bolt);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      requestRender();
    }

    rebuildFnRef.current = buildPlate;
    buildPlate({
      widthIn,
      heightIn,
      filletIn,
      holeDiaIn,
      thicknessIn,
      holeCount,
      threadedHoles,
      threadPitchTpi,
      pocketDepthIn,
      countersinkEnabled,
      flangePreviewEnabled,
      flangeBoltCircleIn,
      flangeBoltCount,
    });

    controls.addEventListener('change', requestRender);
    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(container.clientWidth, 280);
      const nh = Math.max(container.clientHeight, 240);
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
      clearDynamic();
      floorGeo.dispose();
      floorMat.dispose();
      shadowDiscGeo.dispose();
      shadowDiscMat.dispose();
      plateMat.dispose();
      vitonMat.dispose();
      flangeMat.dispose();
      boltMat.dispose();
      edgeMat.dispose();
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
      data-testid="gasket-3d-extrude"
      className="h-full w-full min-h-[260px]"
    />
  );
}
