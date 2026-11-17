/**
 * The <model-viewer> settings for a product. One definition, used by the product
 * page and by the poster renderer, so the still picture and the live 3D view match.
 * Docs: https://modelviewer.dev/docs/
 */
export function viewerAttributes(product) {
  return {
    ar: '',
    // Try AR inside the browser first, then Android's Scene Viewer app, then iPhone Quick Look.
    'ar-modes': 'webxr scene-viewer quick-look',
    // The whole point: in AR the product cannot be pinched bigger or smaller.
    'ar-scale': 'fixed',
    'ar-placement': product.placement === 'wall' ? 'wall' : 'floor',
    'camera-controls': '',
    'touch-action': 'pan-y',
    'camera-orbit': '-25deg 75deg auto',
    // Stop the camera at the horizon so nobody ends up looking at the underside.
    'max-camera-orbit': 'auto 90deg auto',
    'shadow-intensity': '1',
    'shadow-softness': '0.9',
    // Do not download the model until the page (or the visitor) asks for it.
    reveal: 'manual',
  };
}
