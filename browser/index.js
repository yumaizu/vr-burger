// Browser-compatible JavaScript corresponding to src/index.ts.
function showStartupError(error) {
  const detail =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error('VR Burger Shop failed to start:', error);

  const existing = document.getElementById('XRButtonWrapper');
  if (existing) {
    const errEl = existing.querySelector('.XRButtonError');
    if (errEl) {
      errEl.textContent = `Could not initialize VR Burger Shop: ${detail}`;
      errEl.hidden = false;
      return;
    }
  }

  const wrapper = document.createElement('div');
  wrapper.id = 'VRBurgerStartupError';
  wrapper.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#201713;color:white;padding:2rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem';

  const title = document.createElement('h1');
  title.textContent = 'VR Burger Shop';

  const message = document.createElement('p');
  message.className = 'XRButtonError';
  message.setAttribute('role', 'alert');
  message.textContent = `Could not initialize the 3D/VR scene: ${detail}`;

  const retryButton = document.createElement('button');
  retryButton.className = 'XRButton';
  retryButton.type = 'button';
  retryButton.textContent = 'Reload Page';
  retryButton.onclick = () => window.location.reload();

  wrapper.append(title, message, retryButton);
  document.getElementById('VRBurgerStartupError')?.remove();
  document.body.appendChild(wrapper);
}

async function start() {
  try {
    const xb = await import('xrblocks');
    const {BurgerShopScene} = await import('./BurgerShopScene.js');
    const options = new xb.Options();
    options.rendererBackend = 'webgl';
    // Use the default XR framebuffer configuration on Quest Browser.
    const controllerOnly = new URLSearchParams(location.search).get('hands') === '0';

    // Immersive VR mode (no passthrough camera, no depth sensing)
    options.enableVR();
    options.xrSessionMode = 'immersive-vr';
    options.referenceSpaceType = 'local-floor';
    options.webxrRequiredFeatures = [];
    options.webxrOptionalFeatures = ['local-floor'];
    options.world.planes.enabled = false;
    options.world.meshes.enabled = false;
    options.world.anchors.enabled = false;
    options.lighting.enabled = false;
    options.layers.enabled = false;
    options.depth.enabled = false;
    options.deviceCamera.enabled = false;
    options.permissions.camera = false;
    options.permissions.microphone = false;
    options.sound.speechRecognizer.enabled = false;

    // Hand tracking & controller visualization for Meta Quest 3 VR
    if (!controllerOnly) options.enableHands();
    else options.hands.enabled = false;
    options.hands.visualization = !controllerOnly;
    options.hands.visualizeJoints = !controllerOnly;
    options.hands.visualizeMeshes = false;
    options.controllers.visualization = true;
    options.enableReticles();
    options.reticles.projectOnDepthMesh = false;

    // Desktop simulator fallback button & branding
    options.xrButton.showEnterSimulatorButton = true;
    options.setAppTitle('VR Burger Shop');
    options.setAppDescription(
      'Touch the floating 15 cm hamburger with your fingertip to take a bite!'
    );

    xb.add(new BurgerShopScene());
    await xb.init(options);
    console.info('[VR Burger] XR Blocks initialized');
    const manager = xb.core.webXRSessionManager;
    if (manager) {
      console.info('[VR Burger] XR session options:', manager.getSessionOptions());
      let stage = 'requestSession';
      manager.addEventListener('beforesessionstart', () => {
        stage = 'renderer setup';
        console.info('[VR Burger] Browser granted XR session');
      });
      manager.addEventListener('sessionstart', () => {
        stage = 'running';
        document.getElementById('VRSessionDiagnostic')?.remove();
      });
      manager.addEventListener('sessionend', () => { stage = 'requestSession'; });
      manager.addEventListener('sessionerror', (event) => {
        const detail = document.createElement('div');
        detail.id = 'VRSessionDiagnostic';
        detail.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;z-index:99999;background:#241919;color:white;padding:12px;font:14px monospace;white-space:pre-wrap;overflow-wrap:anywhere';
        const err = event.error;
        detail.textContent = 'XR failure at ' + stage + ': ' + String(err) +
          '\nSession options: ' + JSON.stringify(manager.getSessionOptions()) +
          '\nTry controller-only mode (?hands=0), or open xr-test.html.';
        document.getElementById(detail.id)?.remove();
        document.body.appendChild(detail);
        console.error(detail.textContent);
        stage = 'requestSession';
      });
    }
  } catch (error) {
    showStartupError(error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void start(), {once: true});
} else {
  void start();
}
