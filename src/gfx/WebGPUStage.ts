// src/gfx/WebGPUStage.ts
import * as THREE from 'three/webgpu';
import {
  Fn,
  color,
  float,
  mix,
  normalView,
  positionLocal,
  positionViewDirection,
  sin,
  time,
  uniform,
  vec3,
} from 'three/tsl';
import { detectSoftwareWebGL } from '../components/three/webglUtils';

export interface LivingEngineVisualState {
  rpm: number;
  bearingTempC: number;
  coolantFlowGpm: number;
  throttlePct: number;
}

export class WebGPULivingStage {
  public readonly renderer: THREE.WebGPURenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly uRpm = uniform(2800);
  private readonly uBearingHeat = uniform(0.45); // 0..1 normalized
  private readonly uFlowSpeed = uniform(1.0);
  private readonly uFuelPulse = uniform(0.5);

  private crankGroup = new THREE.Group();
  private flowParticles!: THREE.Points;
  private rafId = 0;
  private timeoutId = 0;
  private disposed = false;
  private readonly isSoftwareGl: boolean;

  constructor(private container: HTMLElement) {
    this.isSoftwareGl = detectSoftwareWebGL();
    const w = Math.max(320, container.clientWidth || 800);
    const h = Math.max(240, container.clientHeight || 420);

    this.renderer = new THREE.WebGPURenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);

    this.camera = new THREE.PerspectiveCamera(42, w / Math.max(1, h), 0.05, 50);
    this.camera.position.set(1.6, 1.1, 2.2);
    this.camera.lookAt(0, 0.15, 0);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  async init(): Promise<{ backend: 'WebGPU' | 'WebGL2' }> {
    await this.renderer.init();
    this.container.appendChild(this.renderer.domElement);

    this.setupLighting();
    this.buildLivingEngineAssembly();
    this.buildFlowStreamParticles();
    this.startLoop();

    const isWebGL = (this.renderer as any).backend?.isWebGLBackend;
    return { backend: isWebGL ? 'WebGL2' : 'WebGPU' };
  }

  private setupLighting(): void {
    const key = new THREE.DirectionalLight(0xfff4e8, 3.2);
    key.position.set(3, 4, 2.5);
    const rim = new THREE.DirectionalLight(0x4fc3f7, 1.8);
    rim.position.set(-3, 2, -2.5);
    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x1a1816, 0.7);
    this.scene.add(key, rim, hemi);
  }

  private buildLivingEngineAssembly(): void {
    // TSL Physical PBR: machined billet aluminum block with live thermal-load glow & Fresnel stress rim
    const thermalNode = Fn(() => {
      const nDotV = normalView.dot(positionViewDirection).saturate();
      const fresnel = float(1.0).sub(nDotV).pow(3.0);
      const pulse = sin(time.mul(this.uRpm.div(450))).mul(0.5).add(0.5);
      const coldColor = color(0x1f6feb);
      const hotColor = color(0xff5a1f);
      const heatGlow = mix(coldColor, hotColor, this.uBearingHeat);
      return heatGlow.mul(this.uBearingHeat.mul(0.85)).add(fresnel.mul(0.35).mul(pulse.mul(0.3).add(0.7)));
    });

    const blockMat = new THREE.MeshPhysicalNodeMaterial({
      color: 0x8e99a6,
      metalness: 0.88,
      roughness: 0.24,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });
    blockMat.emissiveNode = thermalNode();

    // Translucent cutaway block shell so internal motion & flow stay visible
    const shellMat = new THREE.MeshPhysicalNodeMaterial({
      color: 0xaab6c4,
      metalness: 0.25,
      roughness: 0.15,
      transmission: this.isSoftwareGl ? 0 : 0.72,
      thickness: 0.35,
      ior: 1.48,
      transparent: true,
      opacity: 0.42,
    });

    const blockCore = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.65), shellMat);
    blockCore.position.y = 0.2;
    this.scene.add(blockCore);

    // Rotating crankshaft + 8 pistons synchronized to SBC 350 firing order
    const crankShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.92, 24),
      blockMat
    );
    crankShaft.rotation.z = Math.PI / 2;
    this.crankGroup.add(crankShaft);

    for (let i = 0; i < 8; i++) {
      const bank = i % 2 === 0 ? 1 : -1;
      const journalX = -0.34 + Math.floor(i / 2) * 0.22;
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 20), blockMat);
      piston.position.set(journalX, 0.28, bank * 0.14);
      piston.rotation.x = bank * (Math.PI / 4);
      this.scene.add(piston);
    }
    this.scene.add(this.crankGroup);
  }

  private buildFlowStreamParticles(): void {
    // 1,200 instanced/point tracers: blue = intake air, amber = fuel atomization, cyan = coolant
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const lane = i % 3;
      positions[i * 3] = (Math.random() - 0.5) * 0.9;
      positions[i * 3 + 1] = lane === 2 ? 0.05 + Math.random() * 0.25 : 0.45 + Math.random() * 0.35;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.45;

      if (lane === 0) {
        // Air intake (electric sky)
        colors[i * 3] = 0.3;
        colors[i * 3 + 1] = 0.78;
        colors[i * 3 + 2] = 1.0;
      } else if (lane === 1) {
        // Fuel spray mist (amber gold)
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.62;
        colors[i * 3 + 2] = 0.15;
      } else {
        // Coolant circuit (emerald-cyan)
        colors[i * 3] = 0.12;
        colors[i * 3 + 1] = 0.95;
        colors[i * 3 + 2] = 0.72;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsNodeMaterial({
      size: 0.018,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
    });
    // TSL advection pulse along the intake/coolant axis
    particleMat.positionNode = Fn(() => {
      const flow = sin(time.mul(this.uFlowSpeed).add(positionLocal.x.mul(8.0))).mul(0.03);
      return positionLocal.add(vec3(flow, float(0), float(0)));
    })();

    this.flowParticles = new THREE.Points(geo, particleMat);
    this.scene.add(this.flowParticles);
  }

  public updateState(state: LivingEngineVisualState): void {
    this.uRpm.value = state.rpm;
    this.uBearingHeat.value = Math.min(1, Math.max(0, (state.bearingTempC - 60) / 75));
    this.uFlowSpeed.value = 0.6 + (state.rpm / 6500) * 4.5 + (state.coolantFlowGpm / 50);
    this.uFuelPulse.value = state.throttlePct / 100;
  }

  private afterSoftwareDraw(cb: () => void): void {
    const gl = (this.renderer as unknown as { backend?: { gl?: WebGL2RenderingContext } }).backend?.gl;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timeoutId = window.setTimeout(cb, 85);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
      return;
    }
    this.timeoutId = window.setTimeout(cb, 85);
  }

  private startLoop(): void {
    let last = performance.now();
    const tick = (now = performance.now()) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const radPerSec = (this.uRpm.value / 60) * Math.PI * 2 * 0.08; // visually legible strobed rate
      this.crankGroup.rotation.x += radPerSec * dt;
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.afterSoftwareDraw(() => tick(performance.now()));
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    if (this.renderer.domElement && this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
