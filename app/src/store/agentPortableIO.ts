import { Share } from 'react-native';
import { keepLocalCopy, pick } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import type { AgentPreset } from './agents';
import {
  parseAgentImport,
  serializeAgent,
  type AgentImportResult,
} from './agentPortable';

export const AGENT_EXPORTS_DIR = `${fs.DocumentDirectoryPath}/exports`;

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'agent'
  );
}

/** Write a secret-free JSON definition to the app's exports folder. */
export async function exportAgent(agent: AgentPreset): Promise<string> {
  // Serialize before touching the filesystem: invalid or secret-like input
  // must fail closed without leaving a partial export behind.
  const serialized = serializeAgent(agent);
  try {
    await fs.mkdir(AGENT_EXPORTS_DIR);
  } catch {
    // mkdir commonly rejects an existing directory; the write is the check.
  }
  const short = slugify(agent.id).slice(0, 10) || 'imported';
  const path = `${AGENT_EXPORTS_DIR}/evorez-agent-${slugify(agent.name)}-${short}.json`;
  await fs.writeFile(path, serialized);
  return path;
}

/** Share the same allowlisted JSON payload through the platform share sheet. */
export async function shareAgent(agent: AgentPreset): Promise<void> {
  const message = serializeAgent(agent);
  await Share.share({
    title: `${agent.name} agent definition`,
    message,
  });
}

/**
 * Pick a JSON definition, inspect it in temporary cache storage, and remove
 * the copy whether parsing succeeds or fails. No agent is enabled here.
 */
export async function importAgentFile(): Promise<AgentImportResult> {
  let temporaryPath: string | null = null;
  try {
    const [file] = await pick({
      type: ['application/json', 'text/plain', '*/*'],
      mode: 'import',
      allowMultiSelection: false,
    });
    if (!file) return { ok: false, error: 'No agent definition was selected.' };
    const copies = await keepLocalCopy({
      files: [
        {
          uri: file.uri,
          fileName: file.name ?? 'agent.json',
          ...(file.convertibleToMimeTypes?.[0]?.mimeType
            ? {
                convertVirtualFileToType:
                  file.convertibleToMimeTypes[0].mimeType,
              }
            : {}),
        },
      ],
      destination: 'cachesDirectory',
    });
    const copy = copies[0];
    if (copy.status !== 'success') {
      return {
        ok: false,
        error: copy.copyError ?? 'The selected file could not be read.',
      };
    }
    temporaryPath = copy.localUri;
    const serialized = await fs.readFile(temporaryPath, 'utf8');
    return parseAgentImport(serialized);
  } catch (err) {
    return {
      ok: false,
      error: `Could not import the agent definition: ${(err as Error).message}`,
    };
  } finally {
    if (temporaryPath) {
      try {
        await fs.unlink(temporaryPath);
      } catch {
        // Cache cleanup is best effort; the definition was never enabled.
      }
    }
  }
}
