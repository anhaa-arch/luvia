"use client";

import type { PositionUpdate } from "../engine/systems/NetSyncSystem";
import type { CharacterDraft } from "@/lib/schemas/character";

/**
 * Framework-free store of remote actors. The React layer feeds it from
 * Supabase channels; RoomScene's RemoteActorSystem reads it every frame.
 * Keeping it outside Phaser avoids coupling netcode to the renderer.
 */

export interface RemoteActorState {
  actorId: string;
  coupleId: string;
  roomKey: string;
  /** Latest authoritative position (broadcast ~10 Hz). */
  pos: { x: number; y: number };
  /** Rendered (interpolated) position — written by the scene only. */
  renderPos: { x: number; y: number };
  facing: 1 | -1;
  moving: boolean;
  appearance: CharacterDraft;
  /** Last time we heard from this actor (ms epoch) for stale cleanup. */
  lastUpdate: number;
  /** Timestamp of last interact event for the heart-burst VFX. */
  lastInteractAt: number;
}

const actors = new Map<string, RemoteActorState>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeRemoteActors(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getRemoteActors(): Map<string, RemoteActorState> {
  return actors;
}

export function upsertRemoteActor(update: PositionUpdate & { coupleId?: string }) {
  const existing = actors.get(update.actorId);
  const appearance = (update.appearance ?? {}) as unknown as CharacterDraft;
  if (existing) {
    existing.roomKey = update.roomKey;
    existing.pos = { ...update.pos };
    existing.facing = update.facing;
    existing.moving = update.moving;
    existing.appearance = appearance;
    existing.lastUpdate = Date.now();
    // Snap on first sight or big teleports (room change), else lerp.
    const dx = update.pos.x - existing.renderPos.x;
    const dy = update.pos.y - existing.renderPos.y;
    if (!existing.renderPos.x && !existing.renderPos.y) {
      existing.renderPos = { ...update.pos };
    } else if (Math.hypot(dx, dy) > 400) {
      existing.renderPos = { ...update.pos };
    }
  } else {
    actors.set(update.actorId, {
      actorId: update.actorId,
      coupleId: update.coupleId ?? "",
      roomKey: update.roomKey,
      pos: { ...update.pos },
      renderPos: { ...update.pos },
      facing: update.facing,
      moving: update.moving,
      appearance,
      lastUpdate: Date.now(),
      lastInteractAt: 0,
    });
  }
  emit();
}

export function markRemoteInteract(actorId: string) {
  const a = actors.get(actorId);
  if (a) {
    a.lastInteractAt = Date.now();
    emit();
  }
}

/** Drop actors we haven't heard from in `maxAgeMs` (disconnect cleanup). */
export function pruneRemoteActors(maxAgeMs = 15_000): string[] {
  const now = Date.now();
  const removed: string[] = [];
  for (const [id, a] of actors) {
    if (now - a.lastUpdate > maxAgeMs) {
      actors.delete(id);
      removed.push(id);
    }
  }
  if (removed.length) emit();
  return removed;
}

export function clearRemoteActors() {
  actors.clear();
  emit();
}
