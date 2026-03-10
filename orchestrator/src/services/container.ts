import Docker from 'dockerode';
import path from 'path';
import fs from 'fs';
import {
  RUNTIME_CONTAINER_PREFIX,
  RUNTIME_IMAGE_NAME,
  DEFAULT_RESOURCE_LIMITS,
  PORTS,
  type RuntimeInfo,
} from '@clawfleet/shared';
import { logger } from '../logger';

const docker = new Docker();

const DATA_ROOT = process.env.DATA_ROOT || path.resolve(__dirname, '../../../data/workspaces');
const HOST_DATA_ROOT = process.env.HOST_DATA_ROOT || DATA_ROOT;
const IMAGE_NAME = process.env.RUNTIME_IMAGE_NAME || RUNTIME_IMAGE_NAME;
const DOCKER_NETWORK = process.env.DOCKER_NETWORK || '';

export async function ensureRuntime(slackUserId: string): Promise<RuntimeInfo> {
  const containerName = `${RUNTIME_CONTAINER_PREFIX}${slackUserId}`;
  const runtimeId = containerName;

  try {
    const container = docker.getContainer(containerName);
    const info = await container.inspect();

    if (info.State.Running) {
      return {
        slack_user_id: slackUserId,
        runtime_id: runtimeId,
        status: 'running',
        endpoint: buildEndpoint(containerName, info),
        started_at: info.State.StartedAt,
      };
    }

    await container.start();
    const refreshed = await container.inspect();
    return {
      slack_user_id: slackUserId,
      runtime_id: runtimeId,
      status: 'running',
      endpoint: buildEndpoint(containerName, refreshed),
      started_at: refreshed.State.StartedAt,
    };
  } catch (err: any) {
    if (err.statusCode !== 404) throw err;
  }

  const workspacePath = path.join(DATA_ROOT, slackUserId);
  fs.mkdirSync(workspacePath, { recursive: true });

  const authToken = process.env.HMAC_SECRET || 'dev-secret';

  const containerConfig: Docker.ContainerCreateOptions = {
    Image: IMAGE_NAME,
    name: containerName,
    Labels: {
      'com.docker.compose.project': 'clawfleet',
      'clawfleet.role': 'runtime',
      'clawfleet.user': slackUserId,
    },
    Env: [
      `SLACK_USER_ID=${slackUserId}`,
      `OPENAI_API_KEY=${process.env.OPENAI_API_KEY || ''}`,
      `ORCHESTRATOR_URL=${process.env.ORCHESTRATOR_INTERNAL_URL || 'http://host.docker.internal:3001'}`,
      `OPENCLAW_AUTH_TOKEN=${authToken}`,
    ],
    ExposedPorts: { [`${PORTS.RUNTIME}/tcp`]: {} },
    HostConfig: {
      PortBindings: {
        [`${PORTS.RUNTIME}/tcp`]: [{ HostPort: '0' }],
      },
      Binds: [`${path.join(HOST_DATA_ROOT, slackUserId)}:/workspace`],
      Memory: parseMem(DEFAULT_RESOURCE_LIMITS.memory),
      NanoCpus: parseCpu(DEFAULT_RESOURCE_LIMITS.cpus),
      ReadonlyRootfs: false,
    },
  };

  if (DOCKER_NETWORK) {
    containerConfig.HostConfig!.NetworkMode = DOCKER_NETWORK;
  }

  const container = await docker.createContainer(containerConfig);
  await container.start();
  const info = await container.inspect();

  logger.info(`Created OpenClaw runtime ${runtimeId} (image: ${IMAGE_NAME})`);

  return {
    slack_user_id: slackUserId,
    runtime_id: runtimeId,
    status: 'running',
    endpoint: buildEndpoint(containerName, info),
    started_at: info.State.StartedAt,
  };
}

function buildEndpoint(containerName: string, inspectInfo: Docker.ContainerInspectInfo): string {
  if (DOCKER_NETWORK) {
    return `http://${containerName}:${PORTS.RUNTIME}`;
  }
  const port = inspectInfo.NetworkSettings.Ports[`${PORTS.RUNTIME}/tcp`]?.[0]?.HostPort || String(PORTS.RUNTIME);
  return `http://host.docker.internal:${port}`;
}

export async function stopRuntime(slackUserId: string): Promise<void> {
  const containerName = `${RUNTIME_CONTAINER_PREFIX}${slackUserId}`;
  try {
    const container = docker.getContainer(containerName);
    await container.stop({ t: 5 });
    await container.remove();
    logger.info(`Stopped and removed runtime ${containerName}`);
  } catch (err: any) {
    if (err.statusCode === 404 || err.statusCode === 304) return;
    throw err;
  }
}

export async function stopAllRuntimes(): Promise<void> {
  const containers = await docker.listContainers({ all: true });
  const runtimeContainers = containers.filter((c) =>
    c.Names.some((n) => n.startsWith(`/${RUNTIME_CONTAINER_PREFIX}`))
  );

  await Promise.allSettled(
    runtimeContainers.map(async (c) => {
      const container = docker.getContainer(c.Id);
      try {
        if (c.State === 'running') await container.stop({ t: 5 });
        await container.remove();
      } catch {
        // best effort
      }
    })
  );

  logger.warn(`Stopped all runtimes (${runtimeContainers.length} containers)`);
}

export async function listRuntimes(): Promise<RuntimeInfo[]> {
  const containers = await docker.listContainers({ all: true });
  return containers
    .filter((c) => c.Names.some((n) => n.startsWith(`/${RUNTIME_CONTAINER_PREFIX}`)))
    .map((c) => {
      const name = c.Names[0]?.replace('/', '') || '';
      const slackUserId = name.replace(RUNTIME_CONTAINER_PREFIX, '');
      const port = c.Ports.find((p) => p.PrivatePort === PORTS.RUNTIME)?.PublicPort;
      return {
        slack_user_id: slackUserId,
        runtime_id: name,
        status: (c.State === 'running' ? 'running' : 'stopped') as RuntimeInfo['status'],
        endpoint: DOCKER_NETWORK
          ? `http://${name}:${PORTS.RUNTIME}`
          : port ? `http://localhost:${port}` : '',
        started_at: null,
      };
    });
}

function parseMem(mem: string): number {
  const match = mem.match(/^(\d+)([mg])$/i);
  if (!match) return 512 * 1024 * 1024;
  const val = parseInt(match[1]);
  return match[2].toLowerCase() === 'g' ? val * 1024 * 1024 * 1024 : val * 1024 * 1024;
}

function parseCpu(cpus: string): number {
  return Math.round(parseFloat(cpus) * 1e9);
}
