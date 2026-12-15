import * as THREE from 'three';
import * as xb from 'xrblocks';

import {BiteAudio} from './audio/BiteAudio.ts';
import {BurgerModel, BURGER_RADIUS_M, MAX_BITES} from './burger/BurgerModel.ts';
import {BurgerShopEnvironment} from './environment/BurgerShopEnvironment.ts';

const DEFAULT_BURGER_HEIGHT_M = 1.24; // Chest height in standing simulator pose
const BURGER_DISTANCE_M = 0.50; // Within comfortable fingertip reach
const BITE_COOLDOWN_MS = 220;
const RESPAWN_DELAY_SEC = 1.5;

/**
 * Interactive floating 15 cm hamburger script that responds to fingertip touch
 * and controller/mouse selection with bite sound effects and progressive bite visuals.
 */
class BurgerEntity extends xb.Script {
  private model: BurgerModel;
  private hitProxy: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private basePosition = new THREE.Vector3(0, DEFAULT_BURGER_HEIGHT_M, -BURGER_DISTANCE_M);

  private bites = 0;
  private lastBiteTimeMs = -1000;
  private respawnTimerSec = -1;
  private floatTime = 0;

  private isHovered = false;
  private squashScale = 1.0;
  private squashVelocity = 0.0;
  private tiltX = 0.0;
  private tiltZ = 0.0;
  private spawnProgress = 1.0;

  private readonly tmpLocal = new THREE.Vector3();

  constructor(
    private readonly audio: BiteAudio,
    private readonly onBiteChanged: (bites: number, maxBites: number) => void
  ) {
    super();
    this.name = 'Interactive Hamburger';
    this.position.copy(this.basePosition);

    this.model = new BurgerModel();
    this.add(this.model);

    // Single consistent invisible hit volume for smooth fingertip touch & ray hits
    const proxyGeo = new THREE.CylinderGeometry(
      BURGER_RADIUS_M + 0.008,
      BURGER_RADIUS_M + 0.008,
      0.115,
      20
    );
    const proxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    this.hitProxy.name = 'Burger Hit Proxy';
    this.add(this.hitProxy);
  }

  public setAnchorPosition(pos: THREE.Vector3): void {
    this.basePosition.copy(pos);
    this.position.copy(pos);
  }

  public onHoverEnter(event: xb.HoverEvent): void {
    this.isHovered = true;
    event.stopPropagation();
  }

  public onHoverExit(event: xb.HoverEvent): void {
    this.isHovered = false;
    event.stopPropagation();
  }

  public onObjectTouchStart(event: xb.ObjectTouchStartEvent): void {
    // Prevent direct touch from also triggering onObjectSelectStart on the same tap
    event.preventDefault();
    event.stopPropagation();

    this.worldToLocal(this.tmpLocal.copy(event.touchPosition));
    this.takeBite(this.tmpLocal);
  }

  public onObjectSelectStart(event: xb.SelectEvent): void {
    if (event.source.type === 'direct-touch') return;
    event.stopGlobalPropagation();
    event.stopPropagation();

    if (event.intersection) {
      this.worldToLocal(this.tmpLocal.copy(event.intersection.point));
      this.takeBite(this.tmpLocal);
    } else {
      this.takeBite();
    }
  }

  public takeBite(localImpact?: THREE.Vector3): void {
    const now = performance.now();
    if (now - this.lastBiteTimeMs < BITE_COOLDOWN_MS) return;
    if (this.bites >= MAX_BITES) return;

    this.lastBiteTimeMs = now;
    this.bites++;

    try { this.audio.playBite(this.bites, MAX_BITES); }
    catch (error) { console.warn('Bite audio unavailable:', error); }
    this.model.setBiteCount(this.bites);
    this.model.spawnCrumbs(localImpact, this.bites >= MAX_BITES ? 20 : 12);

    // Tactile recoil impulse
    this.squashScale = 0.84;
    this.squashVelocity = 0.0;
    if (localImpact) {
      this.tiltX = THREE.MathUtils.clamp(-localImpact.z * 3.5, -0.28, 0.28);
      this.tiltZ = THREE.MathUtils.clamp(localImpact.x * 3.5, -0.28, 0.28);
    } else {
      this.tiltX = -0.18;
      this.tiltZ = 0.14;
    }

    if (this.bites >= MAX_BITES) {
      this.hitProxy.visible = false;
      this.respawnTimerSec = RESPAWN_DELAY_SEC;
    }

    this.onBiteChanged(this.bites, MAX_BITES);
  }

  public resetBurger(playSound = true): void {
    this.bites = 0;
    this.respawnTimerSec = -1;
    this.hitProxy.visible = true;
    this.model.setBiteCount(0);
    this.spawnProgress = 0.01;
    this.squashScale = 1.0;
    this.squashVelocity = 0.0;
    this.tiltX = 0;
    this.tiltZ = 0;
    if (playSound) {
      try { this.audio.playRespawn(); }
      catch (error) { console.warn('Respawn audio unavailable:', error); }
    }
    this.onBiteChanged(0, MAX_BITES);
  }

  public update(): void {
    const dt = Math.min(xb.getDeltaTime(), 0.05);
    this.floatTime += dt;

    // Auto-respawn after eating the entire burger
    if (this.respawnTimerSec > 0) {
      this.respawnTimerSec -= dt;
      if (this.respawnTimerSec <= 0) {
        this.resetBurger(true);
      }
    }

    // Pop-in animation when a fresh burger appears
    if (this.spawnProgress < 1.0) {
      this.spawnProgress = Math.min(1.0, this.spawnProgress + dt * 3.4);
    }
    const spawnEase =
      this.spawnProgress < 1.0
        ? 1 - Math.pow(1 - this.spawnProgress, 3) +
          Math.sin(this.spawnProgress * Math.PI) * 0.12
        : 1.0;

    // Gentle floating bob at chest height
    const bobOffset = Math.sin(this.floatTime * 1.8) * 0.008;
    this.position.set(
      this.basePosition.x,
      this.basePosition.y + bobOffset,
      this.basePosition.z
    );

    // Gentle yaw sway so the bitten front remains clearly visible
    const swayYaw = Math.sin(this.floatTime * 0.65) * 0.26;
    const damp = 1 - Math.exp(-10 * dt);
    this.tiltX = THREE.MathUtils.lerp(this.tiltX, 0, damp);
    this.tiltZ = THREE.MathUtils.lerp(this.tiltZ, 0, damp);
    this.model.rotation.set(this.tiltX, swayYaw, this.tiltZ);

    // Spring-damper squash & hover scale
    const targetScale = this.isHovered && this.bites < MAX_BITES ? 1.07 : 1.0;
    const force = (targetScale - this.squashScale) * 180.0;
    this.squashVelocity = (this.squashVelocity + force * dt) * Math.exp(-14 * dt);
    this.squashScale += this.squashVelocity * dt;

    const xzScale = (1 + (1 - this.squashScale) * 0.45) * spawnEase;
    const yScale = this.squashScale * spawnEase;
    this.model.scale.set(xzScale, yScale, xzScale);

    this.model.updateParticles(dt);
  }

  public dispose(): void {
    this.model.dispose();
    this.hitProxy.geometry.dispose();
    this.hitProxy.material.dispose();
  }
}

/**
 * Small Three.js order card. Avoids the lazy UIKit renderer and font assets
 * entirely; the same mesh interaction works for hands, controllers and mouse.
 */
class OrderCard extends xb.Script {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly local = new THREE.Vector3();

  constructor(private readonly reset: () => void) {
    super();
    this.name = 'Order Ticket';
    this.canvas.width = 640;
    this.canvas.height = 448;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create the order ticket canvas');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.plane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.224),
      new THREE.MeshBasicMaterial({map: this.texture, side: THREE.DoubleSide, toneMapped: false})
    );
    this.add(this.plane);
    this.draw(0, MAX_BITES);
  }

  draw(bites: number, max: number, message?: string): void {
    const c = this.ctx;
    c.fillStyle = '#302019';
    c.fillRect(0, 0, 640, 448);
    c.strokeStyle = '#ffd166';
    c.lineWidth = 8;
    c.strokeRect(8, 8, 624, 432);
    c.textAlign = 'center';
    c.fillStyle = '#fff4df';
    c.font = 'bold 48px sans-serif';
    c.fillText('BURGER SHOP', 320, 80);
    c.fillStyle = '#ffd166';
    c.font = 'bold 42px sans-serif';
    c.fillText('Bites: ' + bites + ' / ' + max, 320, 162);
    c.fillStyle = '#fff4df';
    c.font = '29px sans-serif';
    c.fillText(message ?? (bites === max ? 'Serving a fresh burger...' :
      bites ? 'Crispy crunch! Keep going.' : 'Touch the burger or select it.'), 320, 228, 590);
    c.fillStyle = '#ffd166';
    c.fillRect(26, 286, 284, 122);
    c.fillStyle = '#eadac2';
    c.fillRect(330, 286, 284, 122);
    c.fillStyle = '#302019';
    c.font = 'bold 31px sans-serif';
    c.fillText('NEW BURGER', 168, 358, 260);
    c.fillText('EXIT VR', 472, 358, 260);
    this.texture.needsUpdate = true;
  }

  private activate(point: THREE.Vector3): void {
    this.worldToLocal(this.local.copy(point));
    // The lower quarter of the card contains two independent buttons.
    if (this.local.y > -0.031 || Math.abs(this.local.x) > 0.15) return;
    if (this.local.x < 0) {
      this.reset();
    } else {
      const session = xb.core.renderer?.xr?.getSession();
      if (session) void session.end().catch(console.warn);
    }
  }

  onObjectTouchStart(event: xb.ObjectTouchStartEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.activate(event.touchPosition);
  }

  onObjectSelectStart(event: xb.SelectEvent): void {
    if (event.source.type === 'direct-touch') return;
    event.stopGlobalPropagation();
    event.stopPropagation();
    if (event.intersection) this.activate(event.intersection.point);
  }

  dispose(): void {
    this.texture.dispose();
    this.plane.geometry.dispose();
    this.plane.material.dispose();
  }
}

/**
 * Start with a lit burger, then add the diner after the first rendered frames.
 * The optional diner and order ticket must never prevent the burger from loading.
 */
export class BurgerShopScene extends xb.Script {
  private readonly audio = new BiteAudio();
  private environment?: BurgerShopEnvironment;
  private burger!: BurgerEntity;
  private uiCard?: OrderCard;
  private fallbackLighting = new THREE.Group();
  private environmentFrames = 0;
  private alignFramesRemaining = 0;
  private readonly lite = new URLSearchParams(location.search).has('lite');
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private anchorHead = new THREE.Vector3(0, 1.6, 0);
  private anchorYaw = 0;
  private bites = 0;

  init(): void {
    // Use the same simple light + mesh lifecycle as the working XR Blocks sample.
    xb.scene.background = new THREE.Color(0x1f1816);
    this.fallbackLighting.add(new THREE.HemisphereLight(0xfff1dc, 0x665544, 3));
    const key = new THREE.DirectionalLight(0xfff4e0, 2);
    key.position.set(1, 2.5, 1);
    this.fallbackLighting.add(key);
    this.add(this.fallbackLighting);

    this.burger = new BurgerEntity(this.audio, (bites, max) => {
      this.bites = bites;
      this.uiCard?.draw(bites, max);
    });
    this.add(this.burger);

    try {
      this.uiCard = new OrderCard(() => this.burger.resetBurger(true));
      this.add(this.uiCard);
    } catch (error) {
      console.warn('Order ticket unavailable; burger remains playable:', error);
    }
    const height = xb.user.height;
    this.placeAtChestFront(new THREE.Vector3(0, Number.isFinite(height) && height > 0.3 ? height : 1.6, 0), 0);
    // Never generate PMREM or load a second renderer on the XR startup path.
    this.environmentFrames = this.lite ? 0 : 8;
    if (xb.core.renderer?.xr?.isPresenting) this.onXRSessionStarted();
    window.addEventListener('pointerdown', this.unlockAudio, {passive: true});
    console.info('[VR Burger] Main scene initialized');
  }

  private unlockAudio = (): void => {
    try { this.audio.unlock(); }
    catch (error) { console.warn('Audio unavailable:', error); }
  };

  onXRSessionStarted(): void {
    this.unlockAudio();
    this.alignFramesRemaining = 3;
    console.info('[VR Burger] XR session started');
  }

  onSimulatorStarted(): void {
    this.unlockAudio();
    this.alignFramesRemaining = 3;
  }

  private placeAtChestFront(headPos: THREE.Vector3, yaw: number): void {
    this.anchorHead.copy(headPos);
    this.anchorYaw = yaw;
    const chestY = Math.max(0.35, headPos.y - 0.30);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    if (this.environment) {
      this.environment.position.set(headPos.x, 0, headPos.z);
      this.environment.rotation.set(0, yaw, 0);
    }
    this.burger.setAnchorPosition(new THREE.Vector3(
      headPos.x + fwdX * BURGER_DISTANCE_M, chestY,
      headPos.z + fwdZ * BURGER_DISTANCE_M
    ));
    if (this.uiCard) {
      this.uiCard.position.set(
        headPos.x + fwdX * 0.65 + rightX * 0.29,
        chestY - 0.03,
        headPos.z + fwdZ * 0.65 + rightZ * 0.29
      );
      this.uiCard.rotation.set(0, yaw - 0.34, 0);
    }
  }

  update(): void {
    if (this.alignFramesRemaining > 0 && --this.alignFramesRemaining === 0) {
      const cam = xb.core.camera;
      cam.getWorldPosition(this.tmpPos);
      cam.getWorldDirection(this.tmpDir);
      if (this.tmpPos.y <= 0.3) this.tmpPos.y = 1.6;
      const yaw = Math.atan2(-this.tmpDir.x, -this.tmpDir.z);
      this.placeAtChestFront(this.tmpPos, yaw);
    }
    if (this.environmentFrames > 0 && --this.environmentFrames === 0) {
      try {
        const environment = new BurgerShopEnvironment();
        environment.position.set(this.anchorHead.x, 0, this.anchorHead.z);
        environment.rotation.y = this.anchorYaw;
        this.add(environment);
        this.environment = environment;
        this.remove(this.fallbackLighting);
        console.info('[VR Burger] Diner initialized');
      } catch (error) {
        console.error('[VR Burger] Diner failed; using simple lighting:', error);
        this.uiCard?.draw(this.bites, MAX_BITES, 'Diner unavailable; burger ready.');
      }
    }
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.unlockAudio);
    this.audio.dispose();
    this.environment?.dispose();
  }
}
