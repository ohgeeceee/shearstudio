/**
 * src/storage/projectStorage.ts
 *
 * Local-first project persistence using IndexedDB (`idb`) plus strict
 * `.shear.json` backup serialization and validation.
 *
 * Conforms strictly to `ShearProject` and `SCHEMA_VERSION` in `src/types/shear.ts`.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  MAT_PRESETS,
  SCHEMA_VERSION,
  type MatPreset,
  type ObjectType,
  type OperationType,
  type ShearObject,
  type ShearProject,
  type Unit,
} from '../types/shear';

const DB_NAME = 'shear-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

export const MAX_PROJECT_JSON_BYTES = 10 * 1024 * 1024; // 10 MB

interface ShearDB extends DBSchema {
  projects: {
    key: string;
    value: ShearProject;
    indexes: { 'by-updatedAt': string };
  };
}

export interface ProjectSummary {
  id: string;
  name: string;
  matPreset: MatPreset;
  unit: Unit;
  objectCount: number;
  updatedAt: string;
  createdAt: string;
}

const VALID_OBJECT_TYPES = new Set<ObjectType>([
  'path',
  'rect',
  'circle',
  'rounded-rect',
  'star',
  'polygon',
  'text',
]);

const VALID_OPERATIONS = new Set<OperationType>(['cut', 'draw', 'score']);

const isRecord = (val: unknown): val is Record<string, unknown> =>
  typeof val === 'object' && val !== null && !Array.isArray(val);

const isFiniteNumber = (val: unknown): val is number =>
  typeof val === 'number' && Number.isFinite(val);

export const isIndexedDbAvailable = (): boolean =>
  typeof indexedDB !== 'undefined';

let dbPromise: Promise<IDBPDatabase<ShearDB>> | null = null;

const getDb = async (): Promise<IDBPDatabase<ShearDB>> => {
  if (!isIndexedDbAvailable()) {
    throw new Error(
      'IndexedDB is unavailable in this browser context. Use .shear.json export/import instead.',
    );
  }
  if (!dbPromise) {
    dbPromise = openDB<ShearDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('by-updatedAt', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
};

/**
 * Saves or updates a ShearProject locally in IndexedDB.
 */
export const saveProject = async (project: ShearProject): Promise<void> => {
  const db = await getDb();
  const payload: ShearProject = {
    ...project,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: project.updatedAt || new Date().toISOString(),
  };
  await db.put(STORE_NAME, payload);
};

/**
 * Lists all locally saved projects ordered by most recently updated first.
 */
export const listProjects = async (): Promise<ProjectSummary[]> => {
  const db = await getDb();
  const all = await db.getAll(STORE_NAME);
  return all
    .map((p) => ({
      id: p.id,
      name: p.name,
      matPreset: p.matPreset,
      unit: p.unit,
      objectCount: Array.isArray(p.objects) ? p.objects.length : 0,
      updatedAt: p.updatedAt,
      createdAt: p.createdAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

/**
 * Loads a single project by ID from IndexedDB. Returns null if not found.
 */
export const loadProject = async (
  id: string,
): Promise<ShearProject | null> => {
  const db = await getDb();
  const found = await db.get(STORE_NAME, id);
  return found ?? null;
};

/**
 * Deletes a saved project by ID from IndexedDB.
 */
export const deleteProject = async (id: string): Promise<void> => {
  const db = await getDb();
  await db.delete(STORE_NAME, id);
};

/**
 * Serializes a ShearProject as pretty-printed `.shear.json` text.
 */
export const serializeProject = (project: ShearProject): string =>
  JSON.stringify(
    {
      ...project,
      schemaVersion: SCHEMA_VERSION,
    },
    null,
    2,
  );

const validateShearObject = (raw: unknown, index: number): ShearObject => {
  if (!isRecord(raw)) {
    throw new Error(`Object at index ${index} is not a valid object.`);
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error(`Object at index ${index} is missing a valid id.`);
  }
  if (typeof raw.name !== 'string') {
    throw new Error(`Object "${raw.id}" is missing a valid name.`);
  }
  if (
    typeof raw.type !== 'string' ||
    !VALID_OBJECT_TYPES.has(raw.type as ObjectType)
  ) {
    throw new Error(`Object "${raw.name}" has unsupported type "${String(raw.type)}".`);
  }
  if (
    typeof raw.operation !== 'string' ||
    !VALID_OPERATIONS.has(raw.operation as OperationType)
  ) {
    throw new Error(
      `Object "${raw.name}" has unsupported operation "${String(raw.operation)}".`,
    );
  }
  if (typeof raw.pathData !== 'string') {
    throw new Error(`Object "${raw.name}" is missing pathData.`);
  }
  if (
    !isFiniteNumber(raw.x) ||
    !isFiniteNumber(raw.y) ||
    !isFiniteNumber(raw.width) ||
    !isFiniteNumber(raw.height)
  ) {
    throw new Error(`Object "${raw.name}" has invalid geometry dimensions.`);
  }

  const obj: ShearObject = {
    id: raw.id,
    name: raw.name,
    type: raw.type as ObjectType,
    operation: raw.operation as OperationType,
    visible: typeof raw.visible === 'boolean' ? raw.visible : true,
    locked: typeof raw.locked === 'boolean' ? raw.locked : false,
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#10b981',
    pathData: raw.pathData,
    x: raw.x,
    y: raw.y,
    width: Math.max(0.01, raw.width),
    height: Math.max(0.01, raw.height),
    rotation: isFiniteNumber(raw.rotation) ? raw.rotation : 0,
    scaleX: isFiniteNumber(raw.scaleX) && raw.scaleX !== 0 ? raw.scaleX : 1,
    scaleY: isFiniteNumber(raw.scaleY) && raw.scaleY !== 0 ? raw.scaleY : 1,
    zIndex: isFiniteNumber(raw.zIndex) ? raw.zIndex : index,
  };

  if (raw.type === 'text' && isRecord(raw.textProps)) {
    const tp = raw.textProps;
    const align =
      tp.align === 'left' || tp.align === 'center' || tp.align === 'right'
        ? tp.align
        : 'center';
    obj.textProps = {
      text: typeof tp.text === 'string' ? tp.text : 'Text',
      fontFamily:
        typeof tp.fontFamily === 'string'
          ? tp.fontFamily
          : 'system-ui, -apple-system, sans-serif',
      fontSizeIn:
        isFiniteNumber(tp.fontSizeIn) && tp.fontSizeIn > 0
          ? tp.fontSizeIn
          : 0.75,
      letterSpacing: isFiniteNumber(tp.letterSpacing) ? tp.letterSpacing : 0,
      lineHeight:
        isFiniteNumber(tp.lineHeight) && tp.lineHeight > 0
          ? tp.lineHeight
          : 1.15,
      align,
    };
  }

  return obj;
};

/**
 * Parses and strictly validates a `.shear.json` backup string into a ShearProject.
 */
export const parseProjectJson = (raw: string): ShearProject => {
  if (!raw || !raw.trim()) {
    throw new Error('Project file is empty.');
  }
  if (raw.length > MAX_PROJECT_JSON_BYTES) {
    throw new Error('Project file exceeds the 10 MB size limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Project file root must be a JSON object.');
  }
  if (typeof parsed.id !== 'string' || !parsed.id.trim()) {
    throw new Error('Project file is missing a valid id.');
  }
  if (typeof parsed.name !== 'string' || !parsed.name.trim()) {
    throw new Error('Project file is missing a valid project name.');
  }
  if (
    typeof parsed.matPreset !== 'string' ||
    !(parsed.matPreset in MAT_PRESETS)
  ) {
    throw new Error(`Unsupported mat preset "${String(parsed.matPreset)}".`);
  }
  if (parsed.unit !== 'in' && parsed.unit !== 'mm') {
    throw new Error(`Unsupported unit "${String(parsed.unit)}".`);
  }
  if (!Array.isArray(parsed.objects)) {
    throw new Error('Project file is missing an objects array.');
  }

  const now = new Date().toISOString();
  const objects = parsed.objects.map((entry, idx) =>
    validateShearObject(entry, idx),
  );

  return {
    id: parsed.id,
    schemaVersion: SCHEMA_VERSION,
    name: parsed.name.trim(),
    matPreset: parsed.matPreset as MatPreset,
    unit: parsed.unit,
    objects,
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : now,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : now,
  };
};
