import * as xb from 'xrblocks';

import {BurgerShopScene} from './BurgerShopScene.ts';

function start(): void {
  const options = new xb.Options();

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
  void xb.init(options);
}

document.addEventListener('DOMContentLoaded', start);
