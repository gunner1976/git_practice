export interface TissueParams {
  color: [number, number, number];
  roughness: number;
  sss: number;
  sss_color: [number, number, number];
  specular: number;
  sheen: number;
  clearcoat: number;
  coat_rough: number;
  /** below 1: a clear medium (the cornea and lens of the eye), drawn see-through */
  opacity?: number;
  bump: number;
  cavity: number;
  fibrous?: number;
}

export interface OrganEntry {
  id: string;
  name: string;
  source_name: string;
  side: 'l' | 'r' | null;
  role: 'organ' | 'origin' | 'insertion';
  system: string;
  parents: string[];
  tissue: string;
  tissues?: string[];
  source_material: string;
  optional: boolean;
  tris_source: number;
  tris: number;
  description: string | null;
  bbox: { min: [number, number, number]; max: [number, number, number] };
  /** a procedural in-house model (pipeline/build_inhouse.py), stored in the shared in-house file */
  inhouse?: boolean;
  /** the direction its fibres or tubules run, in the viewer's frame, where the mesh's own long axis is not it (a pyramid of the kidney: from its base to its papilla) */
  axis?: [number, number, number];
  /** its own colour, where its tissue class's would mislead (the conducting system of the heart: muscle, drawn yellow by convention) */
  color?: [number, number, number];
  /** drawn see-through at this opacity, and a tap in Explore goes through it to what lies behind (the pericardium) */
  opacity?: number;
  /** the model file it is in, where that is not its system's own (the scanned heart) */
  file?: string;
  /** what a structure is, where its tissue class does not say (the parts of a microscopic scene) */
  kind?: string;
  /** drawn only when this body is chosen (the in-house female organs) */
  sex?: 'f' | 'm';
  /** modelled on the female body itself: not carried there by the warp */
  frame?: 'f';
}

export interface SystemEntry {
  file: string;
  order: number;
  budget: number;
  source: string;
  meshes: number;
  tris: number;
  bytes: number;
  excluded: { name: string; reason: string }[];
  landmarks: { name: string; side: 'l' | 'r' | null; system: string; parents: string[]; position: [number, number, number] }[];
}

export interface Manifest {
  generated: string;
  peel_order: string[];
  tissue_classes: Record<string, TissueParams>;
  attribution: string[];
  license: string;
  systems: Record<string, SystemEntry>;
  organs: Record<string, OrganEntry>;
  /** model files besides the systems' own, named by the structures kept in them (`file`) */
  files?: string[];
  /** microscopic scenes made from real data: the file of meshes each is built from, by scene key */
  scans?: Record<string, string>;
  /** in-house organs: one small shared file, loaded with whichever system they belong to */
  inhouse?: { file: string; license: string; organs: number; bytes: number; note: string };
  /** the female body: its skin file, and the grid of displacements (int16, `unit` metres each, x fastest) that carries what is under the skin */
  female?: { /** the model file of the female body's own structures (pelvis, organs, vessels, nerves) */ parts?: string; skin: string; warp: string; origin: [number, number, number]; step: number; dims: [number, number, number]; unit: number };
  /** model files stored in pieces (`<file>.<n>.bin`, n = 0..count-1) where a host limits the size of one file */
  split?: Record<string, number>;
  /** 'base64': the pieces are text (`<file>.<n>.txt`, base64), for a host that serves data files but not model files */
  split_encoding?: 'base64';
}
