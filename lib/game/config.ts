/** Shared constants for the LUVIA game client. */
export const GAME_VIEWPORT = {
  /** Logical resolution the room scenes are authored against. */
  width: 960,
  height: 640,
} as const;

export const PLAYER = {
  /** Logical px per second. */
  speed: 170,
  radius: 14,
  /** Depth offset so a character's feet sort correctly against furniture. */
  depthOffset: 0.5,
} as const;

export const NETWORK = {
  /** Position broadcast throttle (ms) for realtime sync. */
  positionThrottleMs: 100,
  /** How often presence heartbeats are sent. */
  presenceHeartbeatMs: 10_000,
} as const;
