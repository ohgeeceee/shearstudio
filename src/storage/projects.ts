/**
 * IndexedDB persistence for Shear Studio projects.
 *
 * Canonical project objects are stored by id, with an index on updatedAt so we
 * can restore the most recent project on startup. All functions fail closed:
 * callers catch errors and fall back to an explicit session-only state.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ShearProject } from '../types/shear';

interface ShearDB extends DBSchema {
  projects: {
    key: string;
    value: ShearProject;
    indexes: { 'by-updatedAt': string };
  };
}

const DB_NAME = 'shear-studio';
const DB_VERSION = 1;
const STORE = 'projects';

let dbPromise: Promise<IDBPDatabase<ShearDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ShearDB>> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available'));
  }
  dbPromise ??= openDB<ShearDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      const store = db.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('by-updatedAt', 'updatedAt');
    },
  });
  return dbPromise;
}

export async function saveProject(project: ShearProject): Promise<void> {
  const db = await getDb();
  await db.put(STORE, project);
}

export async function loadLatestProject(): Promise<ShearProject | null> {
  const db = await getDb();
  const projects = await db.getAllFromIndex(STORE, 'by-updatedAt');
  const latest = projects.length > 0 ? projects[projects.length - 1] : undefined;
  return latest ?? null;
}

export async function loadProject(id: string): Promise<ShearProject | null> {
  const db = await getDb();
  const project = await db.get(STORE, id);
  return project ?? null;
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, id);
}

export async function clearProjects(): Promise<void> {
  const db = await getDb();
  await db.clear(STORE);
}