import { NETWORK } from "../../config";
import type { Vec2 } from "../types";

/**
 * Position sync contract. Phase 00 ships the interface + a local echo
 * implementation; Phase 01 wires Supabase Realtime channels per room
 * (see lib/game/net/presence.ts and docs/GAME_ENGINE_ARCHITECTURE.md).
 */
export interface PositionUpdate {
  /** Stable actor id — profile id when authed, ephemeral id otherwise. */
  actorId: string;
  roomKey: string;
  pos: Vec2;
  facing: 1 | -1;
  moving: boolean;
  /** Appearance summary for remote rendering. */
  appearance: Record<string, string>;
}

export interface NetSyncHooks {
  /** Send local position (already throttled by the system). */
  broadcast: (update: PositionUpdate) => void;
  /** Subscribe to remote actors; returns unsubscribe. */
  subscribe: (handler: (update: PositionUpdate) => void) => () => void;
}

export class NetSyncSystem {
  private lastSent = 0;
  private readonly listeners = new Set<(u: PositionUpdate) => void>();
  private hooks: NetSyncHooks | null = null;
  private unsubRemote: (() => void) | null = null;

  attach(hooks: NetSyncHooks) {
    this.hooks = hooks;
    this.unsubRemote = hooks.subscribe((u) =>
      this.listeners.forEach((fn) => fn(u)),
    );
  }

  onRemote(handler: (u: PositionUpdate) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  /** Call every frame with the local player's latest state. */
  update(now: number, update: Omit<PositionUpdate, "actorId"> & { actorId: string }) {
    if (!this.hooks) return;
    if (now - this.lastSent < NETWORK.positionThrottleMs) return;
    this.lastSent = now;
    this.hooks.broadcast(update);
  }

  detach() {
    this.hooks = null;
    this.unsubRemote?.();
    this.unsubRemote = null;
    this.listeners.clear();
  }
}

export const netSync = new NetSyncSystem();
