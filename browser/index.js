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
    options.framebufferScaleFactor = 0.8;
    options.antialias = false;

    // Immersive VR mode (no passthrough camera, no depth sensing)
    options.enableVR();
    options.depth.enabled = false;
    options.deviceCamera.enabled = false;
    options.permissions.camera = false;
    options.permissions.microphone = false;
    options.sound.speechRecognizer.enabled = false;

    // Hand tracking & controller visualization for Meta Quest 3 VR
    options.enableHands();
    options.hands.visualization = true;
    options.hands.visualizeJoints = true;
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
  } catch (error) {
    showStartupError(error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void start(), {once: true});
} else {
  void start();
}
