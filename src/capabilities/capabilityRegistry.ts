export type CapabilityDomain = 'drafting' | 'cad' | 'cam' | 'rendering';

export type CapabilityStatus = 'ACTIVE' | 'APPROXIMATE' | 'NOT_YET_BUILT';

export interface CapabilityDescriptor {
  id: string;
  domain: CapabilityDomain;
  name: string;
  version: string;
  status: CapabilityStatus;
  honestSummary: string;
  extensionPoint: string;
}

export interface DraftingBackendProvider {
  id: string;
  label: string;
  standard: 'ASME Y14.5M-2018' | 'ISO 128-20' | 'NASA-STD-5019';
  isExternalKernel: boolean;
}

export interface CadKernelProvider {
  id: string;
  label: string;
  supportsNurbsBrep: boolean;
  supportsWatertightManifoldCheck: boolean;
}

export interface CamPostProcessorProvider {
  id: string;
  dialect: 'RS-274D Fanuc/Haas' | 'Heidenhain' | 'Siemens 840D' | 'LinuxCNC';
  axesSupported: 3 | 4 | 5;
  requiresToolingAndStockGate: boolean;
}

export interface RenderBackendProvider {
  id: string;
  label: string;
  supportsHalfFloatHdr: boolean;
  supportsProgressiveAccumulation: boolean;
  supportsTruePathTracing: boolean;
}

const DEFAULT_CAPABILITIES: CapabilityDescriptor[] = [
  // Drafting
  {
    id: 'draft-asme-orthographic',
    domain: 'drafting',
    name: 'ASME Y14.5M-2018 3-View + Iso Generator',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Generates scaled 3-view third/first-angle + isometric SVG drawings directly from active engine, solid & space-part models with GD&T frames.',
    extensionPoint: 'registerDraftingBackend()',
  },
  {
    id: 'draft-build-packet',
    domain: 'drafting',
    name: 'BOM, Revision Register & Shop Build Packet',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Exports BOM CSV, printable HTML & JSON build packets with units, revision blocks, and UNMAPPED release lock.',
    extensionPoint: 'registerDraftingBackend()',
  },
  {
    id: 'draft-native-dwg',
    domain: 'drafting',
    name: 'Proprietary AutoCAD .DWG Binary Writer',
    version: '0.0.0',
    status: 'NOT_YET_BUILT',
    honestSummary: 'Requires licensed DWG SDK plugin; calibrated DXF R12/R2000 & ASME SVG/PNG are active instead.',
    extensionPoint: 'registerDraftingBackend()',
  },

  // CAD
  {
    id: 'cad-parametric-solids',
    domain: 'cad',
    name: 'Parametric Solid Engine & Part Volume Kernel',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Evaluates bore/stroke/deck/rod/cam volumes, mass, CG station, tolerance stack-up, and hot ring gap clearance.',
    extensionPoint: 'registerCadKernel()',
  },
  {
    id: 'cad-watertight-stl',
    domain: 'cad',
    name: 'Watertight Manifold STL / OBJ / glTF / 3MF Export',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Builds indexed extruded solids verified by Euler characteristic and twinned-edge watertight manifold validation.',
    extensionPoint: 'registerCadKernel()',
  },
  {
    id: 'cad-nurbs-brep-step',
    domain: 'cad',
    name: 'True ISO-10303-21 NURBS / B-Rep STEP Kernel (OCCT WASM)',
    version: '0.0.0',
    status: 'NOT_YET_BUILT',
    honestSummary: 'Faceted AP214 metadata envelope exports cleanly, but analytical NURBS B-Rep STEP requires attaching an external OCCT/Manifold WASM kernel.',
    extensionPoint: 'registerCadKernel()',
  },

  // CAM
  {
    id: 'cam-tooling-gated-rs274',
    domain: 'cam',
    name: 'Tooling & Stock Gated RS-274 G-Code Compiler',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Calculates alloy SFM/chip-load feeds, validates cutter flute & stickout clearance, and locks G-code & Build Packet until cutter, stock, calipers & UNMAPPED audit pass.',
    extensionPoint: 'registerCamPostProcessor()',
  },
  {
    id: 'cam-multiaxis-collision',
    domain: 'cam',
    name: 'Full 5-Axis Simultaneous Machine Simulation',
    version: '0.0.0',
    status: 'NOT_YET_BUILT',
    honestSummary: '3-axis 2.5D Adaptive/Pocket/Contour/Drilling/Facing toolpaths active; simultaneous 5-axis rotary collision avoidance not yet built.',
    extensionPoint: 'registerCamPostProcessor()',
  },

  // Rendering
  {
    id: 'render-pbr-substance',
    domain: 'rendering',
    name: 'Physical PBR + Substance Procedural Surface Painter',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Three.js MeshPhysicalMaterial (IOR, transmission, clearcoat, anisotropy) with procedural brushed/swirl/sand/knurl/carbon bump maps & dynamic PMREM HDRI.',
    extensionPoint: 'registerRenderBackend()',
  },
  {
    id: 'render-optics-progressive',
    domain: 'rendering',
    name: '24–200mm Optics, Bokeh DoF & Progressive Still Accumulation',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: '16-bit HalfFloatType pipeline with ACESFilmicToneMapping, GPU BokehPass, and sub-pixel Halton still-camera accumulation resolving when camera stops.',
    extensionPoint: 'registerRenderBackend()',
  },
  {
    id: 'render-hdr-rgbe-export',
    domain: 'rendering',
    name: '16-bit Linear Buffer & Radiance .HDR Binary Export',
    version: '1.0.0',
    status: 'ACTIVE',
    honestSummary: 'Unpacks GPU HalfFloatType linear HDR framebuffer into real 32-bit RGBE Radiance .hdr files (plus 4K/8K PNG on capable tiers & AR/VR .glb).',
    extensionPoint: 'registerRenderBackend()',
  },
  {
    id: 'render-bvh-pathtracing',
    domain: 'rendering',
    name: 'Unbiased BVH Path-Tracing, Multi-Bounce GI & Refractive Caustics',
    version: '0.0.0',
    status: 'NOT_YET_BUILT',
    honestSummary: 'Raster IBL + SSAO + progressive sub-pixel SSAA is active; full BVH ray-traced path tracing, multi-bounce GI & photon caustics require WebGPU compute backend.',
    extensionPoint: 'registerRenderBackend()',
  },
  {
    id: 'render-openexr-webxr',
    domain: 'rendering',
    name: 'Native OpenEXR (.exr) Codec, OpenImageDenoise & Live Headset WebXR',
    version: '0.0.0',
    status: 'NOT_YET_BUILT',
    honestSummary: 'Radiance .hdr RGBE & AR/VR .glb export work today; multi-layer .exr zip/piz binary, OIDN AI denoiser & live WebXR VR streaming are not yet built.',
    extensionPoint: 'registerRenderBackend()',
  },
];

export class CapabilityRegistry {
  private descriptors = new Map<string, CapabilityDescriptor>();
  private draftingBackends = new Map<string, DraftingBackendProvider>();
  private cadKernels = new Map<string, CadKernelProvider>();
  private camPosts = new Map<string, CamPostProcessorProvider>();
  private renderBackends = new Map<string, RenderBackendProvider>();

  constructor() {
    for (const d of DEFAULT_CAPABILITIES) {
      this.descriptors.set(d.id, d);
    }
    this.registerDraftingBackend({
      id: 'polyforge-asme-svg-v1',
      label: 'PolyForge Built-in ASME Y14.5M-2018 Orthographic Vector Engine',
      standard: 'ASME Y14.5M-2018',
      isExternalKernel: false,
    });
    this.registerCadKernel({
      id: 'polyforge-manifold-v1',
      label: 'PolyForge Parametric Volume & Indexed Manifold STL Kernel',
      supportsNurbsBrep: false,
      supportsWatertightManifoldCheck: true,
    });
    this.registerCamPostProcessor({
      id: 'polyforge-rs274d-3axis',
      dialect: 'RS-274D Fanuc/Haas',
      axesSupported: 3,
      requiresToolingAndStockGate: true,
    });
    this.registerRenderBackend({
      id: 'polyforge-webgl2-pbr-accum',
      label: 'WebGL2 Physical PBR + 16-bit HalfFloat Progressive Accumulator',
      supportsHalfFloatHdr: true,
      supportsProgressiveAccumulation: true,
      supportsTruePathTracing: false,
    });
  }

  listCapabilities(domain?: CapabilityDomain): CapabilityDescriptor[] {
    const all = Array.from(this.descriptors.values());
    return domain ? all.filter((c) => c.domain === domain) : all;
  }

  registerCapability(desc: CapabilityDescriptor): void {
    this.descriptors.set(desc.id, desc);
  }

  registerDraftingBackend(provider: DraftingBackendProvider): void {
    this.draftingBackends.set(provider.id, provider);
  }

  registerCadKernel(provider: CadKernelProvider): void {
    this.cadKernels.set(provider.id, provider);
  }

  registerCamPostProcessor(provider: CamPostProcessorProvider): void {
    this.camPosts.set(provider.id, provider);
  }

  registerRenderBackend(provider: RenderBackendProvider): void {
    this.renderBackends.set(provider.id, provider);
  }

  getActiveProviders() {
    return {
      drafting: Array.from(this.draftingBackends.values()),
      cad: Array.from(this.cadKernels.values()),
      cam: Array.from(this.camPosts.values()),
      rendering: Array.from(this.renderBackends.values()),
    };
  }
}

export const defaultCapabilityRegistry = new CapabilityRegistry();
