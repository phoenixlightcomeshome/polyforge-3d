import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMLESS_HEAD_CALLOUTS, EngineViewMode } from '../../data/sbc350Data';
import { buildEngineAssembly, BuiltEngineAssembly } from './engineAssemblyBuilder';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import { ProjectedCalloutPoint } from './EngineBenchViewport';
import { detectSoftwareWebGL } from './webglUtils';
import {
  configureShowroomLighting,
  initShowroomBundle,
} from './showroomPbrRenderer';

interface RealisticEngineViewportProps {
  engineId: string | ParametricEngineSpec;
  viewMode?: EngineViewMode;
  studioBg?: 'dark' | 'white';
  heightClass?: string;
  cameraPosition?: [number, number, number];
  cameraTarget?: [number, number, number];
  showCallouts?: boolean;
  onSelectPart?: (partId: string | null) => void;
  onCalloutsProjected?: (pts: ProjectedCalloutPoint[]) => void;
}

const _proj = new THREE.Vector3();

export function RealisticEngineViewport({
  engineId,
  viewMode = 'PBR',
  studioBg = 'dark',
  heightClass = 'h-[260px]',
  cameraPosition = [4.35, 3.05, 4.55],
  cameraTarget = [0, 1.32, 0.25],
  showCallouts = false,
  onSelectPart,
  onCalloutsProjected,
}: RealisticEngineViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineIdRef = useRef<string | ParametricEngineSpec>(engineId);
  const viewModeRef = useRef<EngineViewMode>(viewMode);
  const studioBgRef = useRef<'dark' | 'white'>(studioBg);
  const showCalloutsRef = useRef<boolean>(showCallouts);
  const onSelectPartRef = useRef(onSelectPart);
  const onCalloutsProjectedRef = useRef(onCalloutsProjected);

  const rebuildEngineRef = useRef<((id: string | ParametricEngineSpec) => void) | null>(null);
  const applyBgRef = useRef<(() => void) | null>(null);
  const applyModeRef = useRef<(() => void) | null>(null);
  const projectFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    onCalloutsProjectedRef.current = onCalloutsProjected;
  }, [onCalloutsProjected]);

  useEffect(() => {
    engineIdRef.current = engineId;
    rebuildEngineRef.current?.(engineId);
  }, [engineId]);

  useEffect(() => {
    viewModeRef.current = viewMode;
    applyModeRef.current?.();
  }, [viewMode]);

  useEffect(() => {
    studioBgRef.current = studioBg;
    applyBgRef.current?.();
  }, [studioBg]);

  useEffect(() => {
    showCalloutsRef.current = showCallouts;
    if (showCallouts) projectFnRef.current?.();
  }, [showCallouts]);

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
    const h = Math.max(container.clientHeight, 220);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const bundle = initShowroomBundle(renderer);
    const scene = new THREE.Scene();
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 70);
    camera.position.set(...cameraPosition);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.5;
    controls.maxDistance = 12;
    controls.target.set(...cameraTarget);

    const floorGeo = new THREE.PlaneGeometry(18, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const contactGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const contactMat = new THREE.MeshBasicMaterial({
      map: bundle.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const contactPlane = new THREE.Mesh(contactGeo, contactMat);
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.set(0, 0.014, 0.2);
    scene.add(contactPlane);

    let assembly: BuiltEngineAssembly | null = null;
    let frameId = 0;
    let disposed = false;

    function projectCallouts() {
      if (!showCalloutsRef.current || !onCalloutsProjectedRef.current || !container) return;
      camera.updateMatrixWorld();
      const cw = container.clientWidth || w;
      const ch = container.clientHeight || h;
      const scale = assembly?.profile.scaleFactor ?? 1;
      const pts: ProjectedCalloutPoint[] = CAMLESS_HEAD_CALLOUTS.map((co) => {
        _proj.set(co.worldPos[0] * scale, co.worldPos[1] * scale, co.worldPos[2] * scale);
        _proj.project(camera);
        return {
          id: co.id,
          itemNo: co.itemNo,
          label: co.label,
          partId: co.partId,
          specNote: co.specNote,
          material: co.material,
          sx: (_proj.x * 0.5 + 0.5) * cw,
          sy: (-_proj.y * 0.5 + 0.5) * ch,
          visible: _proj.z >= -1 && _proj.z <= 1,
        };
      });
      onCalloutsProjectedRef.current(pts);
    }
    projectFnRef.current = projectCallouts;

    function renderSync() {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
      if (showCalloutsRef.current) {
        projectCallouts();
      }
    }

    function requestRender() {
      if (disposed) return;
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(renderSync);
    }

    function applyBackdrop() {
      const isWhite = studioBgRef.current === 'white';
      const bgHex = isWhite ? 0xf5f7fa : 0x0b1017;
      scene.background = new THREE.Color(bgHex);
      floorMat.map = isWhite ? bundle.whiteStudio : bundle.darkBench;
      floorMat.needsUpdate = true;
      contactMat.opacity = isWhite ? 0.45 : 0.78;
      renderSync();
    }
    applyBgRef.current = applyBackdrop;

    function mountEngine(id: string | ParametricEngineSpec) {
      if (assembly) {
        assembly.dispose();
        assembly = null;
      }
      assembly = buildEngineAssembly(scene, bundle, id, isSoftwareGl);
      assembly.applyViewMode(viewModeRef.current, null);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      renderSync();
    }
    rebuildEngineRef.current = mountEngine;

    applyModeRef.current = () => {
      assembly?.applyViewMode(viewModeRef.current, null);
      renderSync();
    };

    applyBackdrop();
    mountEngine(engineIdRef.current);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (!onSelectPartRef.current || !assembly) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(assembly.clickableMeshes, false);
      if (hits.length > 0) {
        onSelectPartRef.current((hits[0].object.userData.partId as string) ?? null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    controls.addEventListener('change', requestRender);
    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(container.clientWidth, 260);
      const nh = Math.max(container.clientHeight, 220);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      renderSync();
    });
    resizeObs.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObs.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      assembly?.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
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
      data-testid={`realistic-engine-preview-${typeof engineId === 'string' ? engineId : engineId.id}`}
      className={`w-full ${heightClass} rounded-sm overflow-hidden border border-[#243244] bg-[#0b1017]`}
    />
  );
}
