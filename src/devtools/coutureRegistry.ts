// src/devtools/coutureRegistry.ts
import type { SectionId, SourcedSpec } from '../core/invariants';

export interface CoutureModuleContext {
  emitTelemetry: (channel: string, payload: Record<string, number | string>) => void;
  registerSpec: (spec: SourcedSpec<unknown>) => void;
}

export interface CoutureFeatureModule<TState, TOutput> {
  readonly id: string;
  readonly section: SectionId;
  readonly version: string;
  solve: (state: TState, ctx: CoutureModuleContext) => TOutput;
}

export class CoutureAppKernel {
  private modules = new Map<string, CoutureFeatureModule<any, any>>();
  private listeners = new Set<(channel: string, payload: Record<string, number | string>) => void>();
  private specRegistry = new Map<string, SourcedSpec<unknown>>();

  registerModule<TState, TOutput>(mod: CoutureFeatureModule<TState, TOutput>): this {
    this.modules.set(mod.id, mod);
    return this;
  }

  onTelemetry(fn: (channel: string, payload: Record<string, number | string>) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  runModule<TState, TOutput>(id: string, state: TState): TOutput {
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Couture module "${id}" not registered.`);
    const ctx: CoutureModuleContext = {
      emitTelemetry: (channel, payload) => {
        this.listeners.forEach((l) => l(channel, payload));
      },
      registerSpec: (spec) => {
        this.specRegistry.set(spec.id, spec);
      },
    };
    return mod.solve(state, ctx);
  }

  getAllRegisteredSpecs(): SourcedSpec<unknown>[] {
    return Array.from(this.specRegistry.values());
  }
}
