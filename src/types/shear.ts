/**
 * src/types/shear.ts
 *
 * LOCKED SHARED CONTRACT — PROTECTED PATH (see AGENTS.md).
 * All swarm agents (Canvas, Geometry, Text/Trace, Storage/Export, Inspector)
 * must conform to these types without modifying this file unless explicitly
 * required to fix a verified build issue.
 *
 * Canonical internal unit: INCHES at 96 DPI (1 in = 96 px).
 */

export const SHEAR_DPI = 96;
export const MM_PER_INCH = 25.4;
export const SCHEMA_VERSION = '1.0.0' as const;

export type Unit = 'in' | 'mm';
export type OperationType = 'cut' | 'draw' | 'score';
export type MatPreset = '12x12' | '12x24' | 'joy-4.5x12';
export type ThemeMode = 'dark' | 'light';

export type ObjectType =
  | 'path'
  | 'rect'
  | 'circle'
  | 'rounded-rect'
  | 'star'
  | 'polygon'
  | 'text';

export type OffsetJoinStyle = 'round' | 'miter' | 'bevel';
export type BooleanOp = 'weld' | 'slice' | 'intersect' | 'exclude';

export type AlignMode =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom'
  | 'center-mat';

export type DistributeAxis = 'horizontal' | 'vertical';

export interface MatDimensions {
  preset: MatPreset;
  label: string;
  /** Width in inches */
  widthIn: number;
  /** Height in inches */
  heightIn: number;
}

export const MAT_PRESETS: Record<MatPreset, MatDimensions> = {
  '12x12': {
    preset: '12x12',
    label: 'Standard 12" × 12"',
    widthIn: 12,
    heightIn: 12,
  },
  '12x24': {
    preset: '12x24',
    label: 'Long 12" × 24"',
    widthIn: 12,
    heightIn: 24,
  },
  'joy-4.5x12': {
    preset: 'joy-4.5x12',
    label: 'Joy 4.5" × 12"',
    widthIn: 4.5,
    heightIn: 12,
  },
};

export interface TextProperties {
  text: string;
  fontFamily: string;
  /** Font size in inches */
  fontSizeIn: number;
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
}

export interface ShearObject {
  id: string;
  name: string;
  type: ObjectType;
  operation: OperationType;
  visible: boolean;
  locked: boolean;
  /** Hex color string (e.g. "#22c55e") */
  color: string;
  /** Normalized SVG path `d` attribute in canonical inch coordinates */
  pathData: string;
  /** X position on mat (inches, top-left origin) */
  x: number;
  /** Y position on mat (inches, top-left origin) */
  y: number;
  /** Bounding width in inches */
  width: number;
  /** Bounding height in inches */
  height: number;
  /** Rotation in degrees (clockwise) */
  rotation: number;
  scaleX: number;
  scaleY: number;
  /** Higher values render on top */
  zIndex: number;
  /** Optional metadata for editable text objects prior to Convert-to-Path */
  textProps?: TextProperties;
}

export interface ShearProject {
  id: string;
  schemaVersion: typeof SCHEMA_VERSION;
  name: string;
  matPreset: MatPreset;
  unit: Unit;
  objects: ShearObject[];
  createdAt: string;
  updatedAt: string;
}

export interface OffsetOptions {
  /** Positive = outward border, negative = inset (in inches) */
  distanceIn: number;
  joinStyle: OffsetJoinStyle;
  /** Used when joinStyle === 'miter' */
  miterLimit?: number;
}

export interface TraceOptions {
  /** 0–255 brightness threshold or quantization cutoff */
  threshold: number;
  /** Minimum path area/speck size to keep */
  despeckle: number;
  /** Curve smoothing factor (0–10) */
  smoothing: number;
  /** Optional color count for multi-layer tracing */
  colors?: number;
}

export interface ExportSvgOptions {
  includeWeedingBox: boolean;
  /** Padding around design bounding box in inches */
  weedingPaddingIn: number;
  groupByOperation: boolean;
  groupByColor: boolean;
  /** Optional filter; defaults to exporting all visible objects */
  onlySelected?: boolean;
}

export interface ExportGcodeOptions {
  /** Feed rate in mm/min */
  feedRateMmMin: number;
  /** Travel rate in mm/min */
  travelRateMmMin: number;
  /** G-code command to engage blade/pen (e.g. "M3 S90" or "G1 Z0") */
  penDownCmd: string;
  /** G-code command to lift blade/pen (e.g. "M5" or "G0 Z5") */
  penUpCmd: string;
  /** Convert mat coordinates to bottom-left origin */
  originBottomLeft: boolean;
}

export interface ViewportState {
  zoom: number;
  panX: number;
  panY: number;
  showGrid: boolean;
  snapToGrid: boolean;
  gridStepIn: number;
}

export interface ShearStoreState {
  project: ShearProject;
  selectedIds: string[];
  viewport: ViewportState;
  theme: ThemeMode;
  isBusy: boolean;
  busyMessage: string | null;

  // Project / History Actions
  setProject: (project: ShearProject) => void;
  setProjectName: (name: string) => void;
  setMatPreset: (preset: MatPreset) => void;
  setUnit: (unit: Unit) => void;
  setTheme: (theme: ThemeMode) => void;

  // Object CRUD
  addObject: (obj: Omit<ShearObject, 'id' | 'zIndex'> & { id?: string }) => void;
  addObjects: (objs: Array<Omit<ShearObject, 'id' | 'zIndex'> & { id?: string }>) => void;
  updateObject: (id: string, patch: Partial<ShearObject>) => void;
  replaceObjects: (removeIds: string[], nextObjects: ShearObject[]) => void;
  removeObjects: (ids: string[]) => void;
  duplicateObjects: (ids: string[]) => void;
  reorderObject: (id: string, direction: 'up' | 'down' | 'front' | 'back') => void;

  // Selection & Viewport
  setSelectedIds: (ids: string[]) => void;
  clearSelection: () => void;
  setViewport: (patch: Partial<ViewportState>) => void;
  setBusy: (isBusy: boolean, message?: string | null) => void;
}