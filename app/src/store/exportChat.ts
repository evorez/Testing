import * as fs from '../llama/fs';
import {
  conversationToMarkdown,
  type Conversation,
} from './conversations';

/**
 * Chat export (V2 sections 16/27).
 *
 * Writes a Markdown transcript into the app's documents/exports
 * folder and returns the path. The file is app-private storage —
 * moving it off the device (share sheet, SAF) is a later native
 * milestone; this slice never pretends the export left the phone.
 * API keys and provider credentials are never part of a transcript.
 */

export const EXPORTS_DIR = `${fs.DocumentDirectoryPath}/exports`;

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'chat';
}

export async function exportConversation(
  conv: Conversation,
): Promise<string> {
  try {
    await fs.mkdir(EXPORTS_DIR);
  } catch {
    // Already there — mkdir on an existing directory rejects on some
    // platforms; the write below is the real test.
  }
  const short = conv.id.replace(/^c_/, '').slice(0, 8);
  const path = `${EXPORTS_DIR}/evorez-${slugify(conv.title)}-${short}.md`;
  await fs.writeFile(path, conversationToMarkdown(conv));
  return path;
}
