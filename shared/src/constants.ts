export const ALLOWED_TOOLS: readonly string[] = ['draft_email', 'calendar_freebusy'] as const;

export const RUNTIME_CONTAINER_PREFIX = 'claw-runtime-';
export const RUNTIME_IMAGE_NAME = 'clawfleet-runtime';

export const DEFAULT_RESOURCE_LIMITS = {
  memory: '256m',
  cpus: '0.5',
} as const;

export const TOKEN_LEASE_TTL_SECONDS = 300; // 5 minutes

export const PORTS = {
  GATEWAY: 3000,
  ORCHESTRATOR: 3001,
  RUNTIME: 4000,
} as const;
