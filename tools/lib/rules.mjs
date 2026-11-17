/**
 * The limits every 3D model must meet before it is published.
 * One place, used by every tool, so the numbers cannot drift apart.
 *
 * Where they come from:
 * - maxBytes: the research plan ("aim for under 5 MB per model") - mobile data is expensive.
 * - triangles, textures, materials: Google's Scene Viewer file requirements
 *   (https://developers.google.com/ar/develop/scene-viewer), because on many Android
 *   phones the AR view is opened by Scene Viewer, not by our own page.
 * - tolerance: how far the model may differ from the seller's measurements.
 */
export const RULES = Object.freeze({
  maxBytes: 5 * 1024 * 1024,
  /** Scene Viewer: "recommended maximum is 100,000", 30,000 to 50,000 is ideal. */
  maxTriangles: 100_000,
  /** What `prepare` simplifies down to when a draft is heavier than this. */
  targetTriangles: 60_000,
  /** Scene Viewer: maximum texture resolution 2048 x 2048. */
  maxTextureSize: 2048,
  /** What `prepare` resizes textures to by default. */
  defaultTextureSize: 1024,
  /** Scene Viewer: recommended maximum 10 materials. */
  maxMaterials: 10,
  /** A dimension passes if it is within 0.5 cm OR 0.5 % of the measurement, whichever is larger. */
  toleranceCm: 0.5,
  tolerancePct: 0.5,
  /** glTF extensions Scene Viewer documents as supported when a file *requires* them. */
  arSafeRequiredExtensions: Object.freeze(['KHR_materials_unlit', 'KHR_texture_transform']),
  /** Image formats Scene Viewer documents as supported. */
  arSafeTextureTypes: Object.freeze(['image/jpeg', 'image/png']),
});

/** Allowed difference, in cm, between a measurement and the model. */
export function allowedDeviationCm(targetCm) {
  return Math.max(RULES.toleranceCm, (targetCm * RULES.tolerancePct) / 100);
}

/** "3.2 MB" / "640 KB" */
export function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
