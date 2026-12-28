import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Chat projects (V2 section 16): named groups chats can be filed
 * into. A project is only an organisational label on conversations
 * — it never changes what gets sent anywhere, archives nothing,
 * and deleting one simply un-files its chats.
 */

export type Project = {
  id: string;
  name: string;
  createdAt: number;
};

const KEY = 'phoneai.projects.v1';
const MAX_PROJECTS = 50;

export async function loadProjects(): Promise<Project[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is Project =>
        p != null &&
        typeof p.id === 'string' &&
        typeof p.name === 'string',
    );
  } catch {
    return [];
  }
}

export async function saveProjects(projects: Project[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify(projects.slice(0, MAX_PROJECTS)),
    );
  } catch {
    // ignore
  }
}

export function createProject(
  projects: Project[],
  name: string,
  id: string,
  now: number,
): Project[] {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!clean) return projects;
  if (projects.some(p => p.name.toLowerCase() === clean.toLowerCase())) {
    return projects;
  }
  return [...projects, { id, name: clean, createdAt: now }].slice(
    0,
    MAX_PROJECTS,
  );
}

export function removeProject(projects: Project[], id: string): Project[] {
  return projects.filter(p => p.id !== id);
}
