import * as THREE from 'three';

/**
 * Procedural 3D American Burger Shop / Diner interior for VR mode.
 * All meshes are non-interactive (pointerEvents = 'none') so fingertip touch
 * and ray interaction target only the floating hamburger and UI controls.
 */
export class BurgerShopEnvironment extends THREE.Group {
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  constructor() {
    super();
    this.name = 'Burger Shop Environment';

    this.buildLighting();
    this.buildRoomShell();
    this.buildCounterAndProps();
    this.buildBackWallAndMenu();
    this.buildSideBoothsAndWindows();
    this.buildCeilingAndLamps();

    this.markNonInteractive(this);
  }

  private markNonInteractive(obj: THREE.Object3D): void {
    obj.xb = {...obj.xb, pointerEvents: 'none'};
    for (const child of obj.children) {
      this.markNonInteractive(child);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  private buildLighting(): void {
    // Warm indoor diner ambient fill
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x5c3a28, 1.35);
    this.add(hemi);

    // Hero key light illuminating the floating hamburger & counter
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(0.8, 2.8, 0.9);
    this.add(keyLight);

    // Subtle cool-warm rim light from behind the counter
    const counterGlow = new THREE.PointLight(0xffb86c, 2.4, 7.5, 1.6);
    counterGlow.position.set(0, 2.25, -1.55);
    this.add(counterGlow);

    // Subtle neon accent glow from the burger shop sign
    const neonGlow = new THREE.PointLight(0xff5e4d, 1.4, 5.5, 1.8);
    neonGlow.position.set(0, 2.55, -2.55);
    this.add(neonGlow);
  }

  private createCheckerTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const tiles = 4;
    const size = canvas.width / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const isDark = (x + y) % 2 === 0;
        ctx.fillStyle = isDark ? '#2d373d' : '#f2e6d0';
        ctx.fillRect(x * size, y * size, size, size);

        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * size + 1.5, y * size + 1.5, size - 3, size - 3);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    return this.trackTex(tex);
  }

  private createSubwayTileTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#d6cab8'; // grout
    ctx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 4;
    const w = 512 / cols;
    const h = 512 / rows;
    const pad = 4;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 7 + c * 13) % 5) - 2;
        const base = 246 + shade;
        ctx.fillStyle = `rgb(${base}, ${base - 8}, ${base - 22})`;
        ctx.fillRect(c * w + offset + pad, r * h + pad, w - pad * 2, h - pad * 2);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1.5);
    return this.trackTex(tex);
  }

  private createMenuTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Dark chalkboard background
    ctx.fillStyle = '#1b1f24';
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle chalk dust border
    ctx.strokeStyle = '#e7a948';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 984, 472);

    ctx.fillStyle = '#ffcf5c';
    ctx.font = 'bold 54px "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FRESH OFF THE GRILL', 512, 92);

    ctx.strokeStyle = 'rgba(255, 207, 92, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(140, 118);
    ctx.lineTo(884, 118);
    ctx.stroke();

    const items = [
      ['CLASSIC CHEESEBURGER', '$8.99'],
      ['DOUBLE SMASH BURGER', '$11.99'],
      ['BACON MELT DELUXE', '$10.99'],
      ['CRISPY SEASONED FRIES', '$3.99'],
      ['VANILLA MALT SHAKE', '$4.99'],
    ];

    ctx.font = '600 34px "Segoe UI", Roboto, sans-serif';
    items.forEach(([name, price], i) => {
      const y = 185 + i * 62;
      ctx.fillStyle = '#f8f2e6';
      ctx.textAlign = 'left';
      ctx.fillText(name, 88, y);

      ctx.fillStyle = '#ff8a5c';
      ctx.textAlign = 'right';
      ctx.fillText(price, 936, y);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this.trackTex(tex);
  }

  private createSignTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#231416';
    ctx.fillRect(0, 0, 1024, 256);

    // Outer neon frame
    ctx.strokeStyle = '#ff5a47';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 988, 220);

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, 960, 192);

    // Neon text
    ctx.shadowColor = '#ff5a47';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff5e4';
    ctx.font = '900 84px "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BURGER SHOP', 512, 112);

    ctx.shadowBlur = 8;
    ctx.shadowColor = '#ffd166';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 28px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('★  HOT GRILL  •  OPEN LATE  ★', 512, 188);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this.trackTex(tex);
  }

  private buildRoomShell(): void {
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.createCheckerTexture(),
        roughness: 0.42,
        metalness: 0.05,
      })
    );
    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(7.2, 7.2)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.add(floor);

    const tileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.createSubwayTileTexture(),
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b3e26,
        roughness: 0.65,
        metalness: 0.04,
      })
    );
    const creamUpperMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4e8d4,
        roughness: 0.8,
        metalness: 0.02,
      })
    );

    // Back wall (z = -2.85)
    const backWallTile = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(7.2, 3.2)),
      tileMat
    );
    backWallTile.position.set(0, 1.6, -2.85);
    this.add(backWallTile);

    // Front behind-user wall (z = +2.85) so full 360 VR turn feels enclosed
    const frontWall = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(7.2, 3.2)),
      creamUpperMat
    );
    frontWall.position.set(0, 1.6, 2.85);
    frontWall.rotation.y = Math.PI;
    this.add(frontWall);

    const frontWainscot = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7.2, 1.0, 0.04)),
      woodMat
    );
    frontWainscot.position.set(0, 0.5, 2.83);
    this.add(frontWainscot);

    // Side walls (x = ±3.2)
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(5.7, 3.2)),
        creamUpperMat
      );
      wall.position.set(side * 3.2, 1.6, 0);
      wall.rotation.y = -side * (Math.PI / 2);
      this.add(wall);

      const wainscot = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(5.7, 1.02, 0.05)),
        woodMat
      );
      wainscot.position.set(side * 3.18, 0.51, 0);
      wainscot.rotation.y = -side * (Math.PI / 2);
      this.add(wainscot);

      // Red diner accent stripe above wainscot
      const stripeMat = this.trackMat(
        new THREE.MeshStandardMaterial({color: 0xc9352b, roughness: 0.4})
      );
      const stripe = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(5.7, 0.08, 0.06)),
        stripeMat
      );
      stripe.position.set(side * 3.17, 1.05, 0);
      stripe.rotation.y = -side * (Math.PI / 2);
      this.add(stripe);
    }
  }

  private buildCounterAndProps(): void {
    const walnutMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x5c3420, roughness: 0.6})
    );
    const counterTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7efe1,
        roughness: 0.22,
        metalness: 0.08,
      })
    );
    const chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9e1e8,
        roughness: 0.18,
        metalness: 0.88,
      })
    );
    const redVinylMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc93028,
        roughness: 0.36,
        metalness: 0.05,
      })
    );

    // Main diner counter positioned cleanly behind the floating burger
    const counterGroup = new THREE.Group();
    counterGroup.position.set(0, 0, -1.72);
    this.add(counterGroup);

    const counterBody = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.6, 0.88, 0.62)),
      walnutMat
    );
    counterBody.position.y = 0.44;
    counterGroup.add(counterBody);

    const counterTop = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.72, 0.06, 0.72)),
      counterTopMat
    );
    counterTop.position.y = 0.91;
    counterGroup.add(counterTop);

    // Chrome rim around counter edge
    const chromeTrim = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.74, 0.032, 0.74)),
      chromeMat
    );
    chromeTrim.position.y = 0.91;
    counterGroup.add(chromeTrim);

    // Chrome serving tray directly beneath the floating burger area
    const tray = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.19, 0.17, 0.014, 28)),
      chromeMat
    );
    tray.position.set(0, 0.948, 0.06);
    counterGroup.add(tray);

    // Ketchup & Mustard squeeze bottles on the counter
    const ketchupMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0xd1221d, roughness: 0.35})
    );
    const mustardMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0xeeb319, roughness: 0.35})
    );
    const buildBottle = (x: number, z: number, mat: THREE.Material) => {
      const bottle = new THREE.Group();
      bottle.position.set(x, 0.94, z);
      const body = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.14, 14)),
        mat
      );
      body.position.y = 0.07;
      const cone = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.025, 0.045, 14)),
        mat
      );
      cone.position.y = 0.16;
      bottle.add(body, cone);
      counterGroup.add(bottle);
    };
    buildBottle(-0.48, 0.08, ketchupMat);
    buildBottle(-0.39, 0.13, mustardMat);

    // Chrome napkin dispenser
    const napkinBox = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.1, 0.13, 0.08)),
      chromeMat
    );
    napkinBox.position.set(0.52, 1.005, 0.06);
    counterGroup.add(napkinBox);

    // Retro barstools flanking the center (leaving center standing spot clear)
    const stoolXPositions = [-1.1, -0.58, 0.68, 1.18];
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 12));
    const baseGeo = this.trackGeo(new THREE.CylinderGeometry(0.17, 0.2, 0.04, 18));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.14, 0.012, 8, 20));
    const seatGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 20));
    const bandGeo = this.trackGeo(new THREE.CylinderGeometry(0.184, 0.184, 0.025, 20));

    for (const sx of stoolXPositions) {
      const stool = new THREE.Group();
      stool.position.set(sx, 0, -1.24);

      const base = new THREE.Mesh(baseGeo, chromeMat);
      base.position.y = 0.02;
      const pole = new THREE.Mesh(poleGeo, chromeMat);
      pole.position.y = 0.33;
      const footrest = new THREE.Mesh(ringGeo, chromeMat);
      footrest.rotation.x = Math.PI / 2;
      footrest.position.y = 0.24;
      const seat = new THREE.Mesh(seatGeo, redVinylMat);
      seat.position.y = 0.66;
      const band = new THREE.Mesh(bandGeo, chromeMat);
      band.position.y = 0.65;

      stool.add(base, pole, footrest, seat, band);
      this.add(stool);
    }
  }

  private buildBackWallAndMenu(): void {
    const stainlessMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc8d2dc,
        roughness: 0.28,
        metalness: 0.85,
      })
    );
    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x2c1b14, roughness: 0.55})
    );

    // Neon "BURGER SHOP" marquee sign
    const signTex = this.createSignTexture();
    const signMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: 0xff6e52,
        emissiveMap: signTex,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );
    const signBoard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.1, 0.52, 0.08)),
      [frameMat, frameMat, frameMat, frameMat, signMat, frameMat]
    );
    signBoard.position.set(0, 2.48, -2.78);
    this.add(signBoard);

    // Menu board on the left-back wall
    const menuTex = this.createMenuTexture();
    const menuMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: menuTex,
        emissive: 0xffffff,
        emissiveMap: menuTex,
        emissiveIntensity: 0.28,
        roughness: 0.45,
      })
    );
    const menuBoard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.45, 0.72, 0.06)),
      [frameMat, frameMat, frameMat, frameMat, menuMat, frameMat]
    );
    menuBoard.position.set(-1.55, 1.85, -2.78);
    this.add(menuBoard);

    // Stainless kitchen pass-through hood & warm grill window on the right-back wall
    const hood = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.5, 0.46, 0.45)),
      stainlessMat
    );
    hood.position.set(1.45, 2.02, -2.62);
    this.add(hood);

    const kitchenGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2418,
        emissive: 0xff9248,
        emissiveIntensity: 0.42,
        roughness: 0.5,
      })
    );
    const passWindow = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.38, 0.78)),
      kitchenGlowMat
    );
    passWindow.position.set(1.45, 1.4, -2.81);
    this.add(passWindow);

    const passShelf = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.48, 0.05, 0.28)),
      stainlessMat
    );
    passShelf.position.set(1.45, 1.0, -2.72);
    this.add(passShelf);
  }

  private buildSideBoothsAndWindows(): void {
    const vinylMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0xc93028, roughness: 0.4})
    );
    const tableMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0xf4ead8, roughness: 0.25})
    );
    const chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8e0e8,
        roughness: 0.2,
        metalness: 0.85,
      })
    );
    const windowSkyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2d44,
        emissive: 0x2b4570,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x4b2a1a, roughness: 0.6})
    );

    // Side booths along the left and right walls
    const seatGeo = this.trackGeo(new THREE.BoxGeometry(0.9, 0.42, 0.52));
    const backGeo = this.trackGeo(new THREE.BoxGeometry(0.9, 0.62, 0.16));
    const tableTopGeo = this.trackGeo(new THREE.BoxGeometry(0.88, 0.045, 0.72));
    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 12));

    for (const side of [-1, 1]) {
      const boothGroup = new THREE.Group();
      boothGroup.position.set(side * 2.55, 0, -0.35);

      for (const dir of [-1, 1]) {
        const seat = new THREE.Mesh(seatGeo, vinylMat);
        seat.position.set(0, 0.21, dir * 0.62);
        const back = new THREE.Mesh(backGeo, vinylMat);
        back.position.set(0, 0.68, dir * 0.82);
        boothGroup.add(seat, back);
      }

      const tableTop = new THREE.Mesh(tableTopGeo, tableMat);
      tableTop.position.set(0, 0.74, 0);
      const tableLeg = new THREE.Mesh(legGeo, chromeMat);
      tableLeg.position.set(0, 0.36, 0);
      boothGroup.add(tableTop, tableLeg);

      this.add(boothGroup);

      // Dusk window above booth
      const winFrame = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.06, 0.96, 1.56)),
        trimMat
      );
      winFrame.position.set(side * 3.16, 1.78, -0.35);
      this.add(winFrame);

      const winGlass = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(1.44, 0.84)),
        windowSkyMat
      );
      winGlass.position.set(side * 3.12, 1.78, -0.35);
      winGlass.rotation.y = -side * (Math.PI / 2);
      this.add(winGlass);
    }
  }

  private buildCeilingAndLamps(): void {
    const ceilingMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x2b2320, roughness: 0.85})
    );
    const beamMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x4a2c1d, roughness: 0.7})
    );
    const shadeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd94836,
        roughness: 0.3,
        metalness: 0.3,
        side: THREE.DoubleSide,
      })
    );
    const bulbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5d6,
        emissive: 0xffc66e,
        emissiveIntensity: 1.4,
      })
    );
    const cordMat = this.trackMat(
      new THREE.MeshStandardMaterial({color: 0x1a1a1a, roughness: 0.6})
    );

    const ceiling = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(7.2, 6.4)),
      ceilingMat
    );
    ceiling.position.set(0, 3.1, 0);
    ceiling.rotation.x = Math.PI / 2;
    this.add(ceiling);

    // Ceiling wood beams
    for (let z = -2.2; z <= 2.2; z += 1.45) {
      const beam = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(6.8, 0.14, 0.16)),
        beamMat
      );
      beam.position.set(0, 3.03, z);
      this.add(beam);
    }

    // 3 retro diner pendant lamps above the counter
    const cordGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.78, 8));
    const shadeGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 0.14, 20, 1, true));
    const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.042, 12, 10));

    for (const lx of [-1.05, 0, 1.05]) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 3.1, -1.62);

      const cord = new THREE.Mesh(cordGeo, cordMat);
      cord.position.y = -0.39;
      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.y = -0.78;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = -0.82;

      lamp.add(cord, shade, bulb);
      this.add(lamp);
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries = [];
    this.materials = [];
    this.textures = [];
  }
}
