import * as THREE from 'three';
import * as xb from 'xrblocks';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

import {BiteAudio} from './audio/BiteAudio.ts';
import {BurgerModel, BURGER_RADIUS_M, MAX_BITES} from './burger/BurgerModel.ts';
import {BurgerShopEnvironment} from './environment/BurgerShopEnvironment.ts';

const DEFAULT_BURGER_HEIGHT_M = 1.24; // Chest height in standing simulator pose
const BURGER_DISTANCE_M = 1.0; // 1 m in front of user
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

    this.audio.playBite(this.bites, MAX_BITES);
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
      this.audio.playRespawn();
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
 * Root XR Blocks scene hosting the burger shop VR environment, the 15 cm floating
 * hamburger, bite audio, and a compact side diner order card.
 */
export class BurgerShopScene extends xb.Script {
  private audio = new BiteAudio();
  private environment!: BurgerShopEnvironment;
  private burger!: BurgerEntity;
  private uiCard!: xb.UICard;
  private statusText!: xb.UIText;
  private biteCounterText!: xb.UIText;
  private envPmremTexture: THREE.Texture | null = null;

  private alignToUserPosePending = false;
  private alignFramesRemaining = 0;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  public init(): void {
    // Cozy warm diner sky fallback color
    xb.scene.background = new THREE.Color(0x1f1816);

    // Generate lightweight procedural studio reflections for chrome & melted cheese
    if (xb.core.renderer instanceof THREE.WebGLRenderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(xb.core.renderer);
        const roomEnv = new RoomEnvironment();
        this.envPmremTexture = pmrem.fromScene(roomEnv, 0.04).texture;
        xb.scene.environment = this.envPmremTexture;
        roomEnv.dispose();
        pmrem.dispose();
      } catch (error) {
        console.warn('Could not generate procedural environment map:', error);
      }
    }

    this.environment = new BurgerShopEnvironment();
    this.add(this.environment);

    this.burger = new BurgerEntity(this.audio, (bites, maxBites) =>
      this.handleBiteChanged(bites, maxBites)
    );
    this.add(this.burger);

    this.uiCard = this.createOrderCard();
    this.add(this.uiCard);

    if (xb.core.renderer?.xr?.isPresenting) {
      this.onXRSessionStarted();
    }

    // Unlock audio on the first pointer interaction anywhere on desktop/mobile
    window.addEventListener('pointerdown', this.handleWindowPointerDown, {
      passive: true,
    });
  }

  private handleWindowPointerDown = (): void => {
    this.audio.unlock();
  };

  private createOrderCard(): xb.UICard {
    this.biteCounterText = new xb.UIText({
      text: `Bites: 0 / ${MAX_BITES}`,
      style: {
        fontSize: 22,
        fontWeight: 'bold',
        textAlign: 'center',
        color: '#ffd166',
      },
    });

    this.statusText = new xb.UIText({
      text: 'Touch the burger with your fingertip!',
      style: {
        fontSize: 16,
        lineHeight: 1.3,
        textAlign: 'center',
        color: '#f3ede2',
      },
    });

    const resetButton = new xb.UIButton({
      label: 'New Burger',
      icon: 'lunch_dining',
      style: {width: '100%'},
      onClick: () => {
        this.audio.unlock();
        this.burger.resetBurger(true);
      },
    });

    const card = new xb.UICard({
      size: {width: 0.36, height: 'auto'},
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 12,
        padding: 16,
      },
      children: [
        new xb.UIText({
          text: 'BURGER SHOP',
          style: {
            fontSize: 22,
            fontWeight: 'bold',
            textAlign: 'center',
            color: '#ffffff',
          },
        }),
        this.biteCounterText,
        this.statusText,
        resetButton,
        new xb.UIExitButton(),
      ],
    });

    card.name = 'Order Ticket UI';
    card.position.set(0.46, 1.18, -1.12);
    card.rotation.y = -0.34;
    return card;
  }

  private handleBiteChanged(bites: number, maxBites: number): void {
    this.biteCounterText.text = `Bites: ${bites} / ${maxBites}`;
    if (bites === 0) {
      this.statusText.text = 'Fresh burger! Touch to take a bite.';
    } else if (bites < maxBites) {
      const phrases = [
        'Crispy crunch! Keep going.',
        'Melted cheddar & seared beef!',
        'Halfway gone — delicious!',
        'One last morsel remaining!',
      ];
      this.statusText.text = phrases[bites - 1] ?? 'Yum!';
    } else {
      this.statusText.text = 'All eaten! Serving a fresh burger…';
    }
  }

  public onXRSessionStarted(): void {
    this.audio.unlock();
    // Wait a couple of frames for the Quest 3 headset pose to settle in local-floor space
    this.alignToUserPosePending = true;
    this.alignFramesRemaining = 3;
  }

  public onSimulatorStarted(): void {
    this.audio.unlock();
    this.placeAtChestFront(new THREE.Vector3(0, 1.6, 0), 0);
  }

  private placeAtChestFront(headPos: THREE.Vector3, yaw: number): void {
    // Chest height: ~34 cm below eye level, clamped to comfortable reachable range
    const chestY = THREE.MathUtils.clamp(headPos.y - 0.34, 0.88, 1.48);

    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    // Forward direction in XZ from yaw around Y (0 yaw -> -Z)
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    // Align burger shop room around the user's starting spot & facing yaw
    this.environment.position.set(headPos.x, 0, headPos.z);
    this.environment.rotation.set(0, yaw, 0);

    // Floating burger: 1.0 m directly in front of user at chest height
    this.burger.setAnchorPosition(
      new THREE.Vector3(
        headPos.x + fwdX * BURGER_DISTANCE_M,
        chestY,
        headPos.z + fwdZ * BURGER_DISTANCE_M
      )
    );

    // Side order card neatly tucked to the right so it never obstructs touching the burger
    this.uiCard.position.set(
      headPos.x + fwdX * 1.12 + rightX * 0.46,
      chestY - 0.04,
      headPos.z + fwdZ * 1.12 + rightZ * 0.46
    );
    this.uiCard.rotation.set(0, yaw - 0.34, 0);
  }

  public update(): void {
    if (this.alignToUserPosePending) {
      this.alignFramesRemaining--;
      if (this.alignFramesRemaining <= 0) {
        const cam = xb.core.camera;
        cam.getWorldPosition(this.tmpPos);
        cam.getWorldDirection(this.tmpDir);

        // Only use headset height if valid (> 0.3 m above floor); fallback to 1.58 m
        const eyeY = this.tmpPos.y > 0.3 ? this.tmpPos.y : 1.58;
        const yaw = Math.atan2(-this.tmpDir.x, -this.tmpDir.z);

        this.placeAtChestFront(
          new THREE.Vector3(this.tmpPos.x, eyeY, this.tmpPos.z),
          yaw
        );
        this.alignToUserPosePending = false;
      }
    }
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleWindowPointerDown);
    this.audio.dispose();
    this.environment.dispose();
    if (this.envPmremTexture) {
      this.envPmremTexture.dispose();
      this.envPmremTexture = null;
    }
  }
}
