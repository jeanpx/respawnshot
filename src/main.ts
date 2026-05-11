import * as THREE from "three";

type GameMode = "lobby" | "missions" | "multiplayer" | "horde";

type Bullet = {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  direction: THREE.Vector3;
  life: number;
};

type Effect = {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  life: number;
};

type Enemy = THREE.Group & {
  userData: {
    hitRadius: number;
    speed: number;
    wobble: number;
  };
};

type GameState = {
  mode: GameMode;
  score: number;
  enemies: Enemy[];
  bullets: Bullet[];
  effects: Effect[];
  cash: number;
  gold: number;
  xp: number;
  level: number;
  toastTimer: number;
  bootPhase: "loading" | "splash" | "transition" | "ready";
  introProgress: number;
  armoryOpen: boolean;
  missionsOpen: boolean;
  mapOpen: boolean;
  missionTutorialOpen: boolean;
  missionTutorialSeen: boolean;
  selectedWeapon: WeaponId;
  weaponAnimating: boolean;
};

type WeaponId = "novice" | "shotgun" | "double-shotgun";

type Weapon = {
  id: WeaponId;
  name: string;
  kind: string;
  illustration: string;
  owned: boolean;
  cost: number;
  stats: [number, number, number, number];
};

function queryElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing element: ${selector}`);
  }
  return element;
}

const canvas = queryElement<HTMLCanvasElement>("#scene");
const toast = queryElement<HTMLElement>("#toast");
const cashValue = queryElement<HTMLElement>("#cashValue");
const goldValue = queryElement<HTMLElement>("#goldValue");
const xpBar = queryElement<HTMLElement>("#xpBar");
const levelLabel = queryElement<HTMLElement>("#levelLabel");
const loadingScreen = queryElement<HTMLElement>("#loadingScreen");
const splashScreen = queryElement<HTMLElement>("#splashScreen");
const loadingFill = queryElement<HTMLElement>("#loadingFill");
const loadingLabel = queryElement<HTMLElement>("#loadingLabel");
const loadingPercent = queryElement<HTMLElement>("#loadingPercent");
const armoryButton = queryElement<HTMLButtonElement>(".armory-btn");
const armoryScreen = queryElement<HTMLElement>("#armoryScreen");
const armoryBack = queryElement<HTMLButtonElement>("#armoryBack");
const missionsScreen = queryElement<HTMLElement>("#missionsScreen");
const missionsBack = queryElement<HTMLButtonElement>("#missionsBack");
const missionPlay = queryElement<HTMLButtonElement>("#missionPlay");
const missionTutorial = queryElement<HTMLElement>("#missionTutorial");
const mapScreen = queryElement<HTMLElement>("#mapScreen");
const mapBack = queryElement<HTMLButtonElement>("#mapBack");
const mapCard = queryElement<HTMLButtonElement>("#mapCard");
const weaponPanel = queryElement<HTMLElement>("#weaponPanel");
const weaponViewport = queryElement<HTMLElement>("#weaponViewport");
const weaponName = queryElement<HTMLElement>("#weaponName");
const weaponKind = queryElement<HTMLElement>("#weaponKind");
const weaponIllustration = queryElement<HTMLElement>("#weaponIllustration");
const weaponStats = queryElement<HTMLElement>("#weaponStats");
const weaponCost = queryElement<HTMLElement>("#weaponCost");
const weaponAction = queryElement<HTMLButtonElement>("#weaponAction");
const weaponPreview = queryElement<HTMLButtonElement>("#weaponPreview");
const weaponList = queryElement<HTMLElement>("#weaponList");
const weaponItems = Array.from(document.querySelectorAll<HTMLButtonElement>(".weapon-list-item"));
const menuButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".menu-card"));

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe5c09a, 12, 52);
scene.background = new THREE.Color(0xf0b56e);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 4.8, 12);

const clock = new THREE.Clock();
const pointer = new THREE.Vector2();
const root = new THREE.Group();
const enemyCenterOffset = new THREE.Vector3(0, 3.1, 0);
const collisionTarget = new THREE.Vector3();
const cameraBasePosition = new THREE.Vector3(-0.55, 4.85, 12.9);
const cameraIntroPosition = new THREE.Vector3(-2.4, 4.35, 15.1);
const cameraRuntimePosition = new THREE.Vector3();
const lookAtLobby = new THREE.Vector3(-3.15, 3.85, 0.25);
const lookAtIntro = new THREE.Vector3(-3.55, 3.75, 1.1);
const lookAtRuntime = new THREE.Vector3();
const heroLobbyPosition = new THREE.Vector3(-6.75, -1.28, 1.05);
const heroIntroPosition = new THREE.Vector3(-5.15, -0.45, 1.95);
const heroIntroScale = 0.76;
const heroLobbyScale = 0.74;

scene.add(root);

const state: GameState = {
  mode: "lobby",
  score: 0,
  enemies: [],
  bullets: [],
  effects: [],
  cash: 0,
  gold: 0,
  xp: 0.18,
  level: 1,
  toastTimer: 0,
  bootPhase: "loading",
  introProgress: 0,
  armoryOpen: false,
  missionsOpen: false,
  mapOpen: false,
  missionTutorialOpen: false,
  missionTutorialSeen: false,
  selectedWeapon: "novice",
  weaponAnimating: false
};

const loadingSteps = [
  { progress: 10, label: "Inicializando escena..." },
  { progress: 24, label: "Generando nieve y fondo..." },
  { progress: 41, label: "Montando personaje principal..." },
  { progress: 58, label: "Configurando interfaz..." },
  { progress: 76, label: "Sincronizando combate..." },
  { progress: 92, label: "Aplicando acabado final..." },
  { progress: 100, label: "Listo para desplegar" }
] as const;

const palette = {
  snow: 0xf0d8bc,
  dusk: 0xc57d3a,
  wood: 0xa6531f,
  roof: 0xf2bf54,
  green: 0x59622f
} as const;

const weapons: Weapon[] = [
  {
    id: "novice",
    name: "Ametralladora de novato",
    kind: "▰",
    illustration: "smg",
    owned: true,
    cost: 0,
    stats: [1, 2, 2, 3]
  },
  {
    id: "shotgun",
    name: "Escopeta",
    kind: "▰",
    illustration: "shotgun",
    owned: false,
    cost: 1,
    stats: [3, 1, 1, 3]
  },
  {
    id: "double-shotgun",
    name: "Escopeta de canon doble",
    kind: "▰",
    illustration: "double-shotgun",
    owned: false,
    cost: 3,
    stats: [4, 1, 1, 2]
  }
];

const hemi = new THREE.HemisphereLight(0xfff1d6, 0x62462a, 2.7);
scene.add(hemi);

const dir = new THREE.DirectionalLight(0xfff0d0, 3.2);
dir.position.set(8, 14, 8);
dir.castShadow = true;
dir.shadow.mapSize.set(2048, 2048);
dir.shadow.camera.left = -16;
dir.shadow.camera.right = 16;
dir.shadow.camera.top = 16;
dir.shadow.camera.bottom = -16;
scene.add(dir);

const ambient = new THREE.PointLight(0xffc476, 45, 40, 2);
ambient.position.set(-6, 4, 6);
scene.add(ambient);

function makeMaterial(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color });
}

function createEnvironment(): void {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 60),
    new THREE.MeshToonMaterial({ color: palette.snow })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const hillGeo = new THREE.SphereGeometry(1, 20, 20);
  for (let index = 0; index < 26; index += 1) {
    const hill = new THREE.Mesh(hillGeo, makeMaterial(index % 2 === 0 ? 0xf3d6b5 : 0xe7c59f));
    hill.scale.setScalar(THREE.MathUtils.randFloat(1.2, 3.2));
    hill.position.set(
      THREE.MathUtils.randFloatSpread(56),
      THREE.MathUtils.randFloat(0.15, 1.1),
      THREE.MathUtils.randFloat(-26, 2)
    );
    hill.castShadow = true;
    hill.receiveShadow = true;
    root.add(hill);
  }

  const barn = new THREE.Group();
  const barnBody = new THREE.Mesh(new THREE.BoxGeometry(13, 8, 8), makeMaterial(palette.wood));
  barnBody.position.y = 4;
  barnBody.castShadow = true;
  barnBody.receiveShadow = true;
  barn.add(barnBody);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 4.4, 4), makeMaterial(palette.roof));
  roof.position.y = 10;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  barn.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(2.5, 4.5, 0.4), makeMaterial(0x653114));
  door.position.set(0, 2.4, 4.15);
  barn.add(door);

  for (let x = -5; x <= 5; x += 2) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.25, 8.4, 0.2), makeMaterial(0x793916));
    plank.position.set(x, 4.05, 4.15);
    barn.add(plank);
  }

  barn.position.set(-6.5, 0, -3.5);
  root.add(barn);

  const logsGeometry = new THREE.CylinderGeometry(0.48, 0.48, 3.2, 10);
  for (let index = 0; index < 10; index += 1) {
    const log = new THREE.Mesh(logsGeometry, makeMaterial(0x7a4c2b));
    log.rotation.z = Math.PI / 2;
    log.position.set(2.4 + (index % 5) * 0.9, 0.65 + Math.floor(index / 5) * 0.9, 1.4 + (index % 2) * 0.4);
    log.castShadow = true;
    root.add(log);
  }

  for (let index = 0; index < 12; index += 1) {
    const pine = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.8, 8), makeMaterial(0x65401e));
    trunk.position.y = 1.2;
    pine.add(trunk);

    for (let layer = 0; layer < 3; layer += 1) {
      const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(1.5 - layer * 0.18, 2.3, 8),
        makeMaterial(palette.green)
      );
      leaves.position.y = 2.8 + layer * 1.05;
      leaves.castShadow = true;
      pine.add(leaves);
    }

    pine.position.set(
      THREE.MathUtils.randFloatSpread(44),
      0,
      THREE.MathUtils.randFloat(-24, -8)
    );
    root.add(pine);
  }
}

function createHero(): THREE.Group {
  const hero = new THREE.Group();

  const skin = makeMaterial(0xf3cfaa);
  const shirt = makeMaterial(0xf2f0ef);
  const pants = makeMaterial(0x617033);
  const boots = makeMaterial(0x6d552d);
  const gunMat = makeMaterial(0x26282b);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.2, 0.95), shirt);
  torso.position.y = 5.3;
  torso.castShadow = true;
  hero.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.34, 10), skin);
  neck.position.y = 6.55;
  hero.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.18, 1.05), skin);
  head.position.y = 7.35;
  head.castShadow = true;
  hero.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 1.08), makeMaterial(0x1e1d1d));
  hair.position.set(0, 7.86, 0);
  hero.add(hair);

  const armGeometry = new THREE.BoxGeometry(0.45, 1.8, 0.45);
  const leftArm = new THREE.Mesh(armGeometry, skin);
  leftArm.position.set(-1.07, 5.18, 0.25);
  leftArm.rotation.z = 0.3;
  leftArm.rotation.x = 0.4;
  leftArm.castShadow = true;
  hero.add(leftArm);

  const rightArm = new THREE.Mesh(armGeometry, skin);
  rightArm.position.set(1.02, 5.07, 0.62);
  rightArm.rotation.z = -0.42;
  rightArm.rotation.x = 1.02;
  rightArm.castShadow = true;
  hero.add(rightArm);

  const legGeometry = new THREE.BoxGeometry(0.56, 2.2, 0.62);
  const leftLeg = new THREE.Mesh(legGeometry, pants);
  leftLeg.position.set(-0.42, 3.08, 0);
  leftLeg.rotation.z = 0.08;
  leftLeg.castShadow = true;
  hero.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeometry, pants);
  rightLeg.position.set(0.42, 3.08, 0);
  rightLeg.rotation.z = -0.05;
  rightLeg.castShadow = true;
  hero.add(rightLeg);

  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 1.08), boots);
  leftBoot.position.set(-0.44, 1.58, 0.22);
  hero.add(leftBoot);

  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 1.08), boots);
  rightBoot.position.set(0.44, 1.58, 0.22);
  hero.add(rightBoot);

  const gun = new THREE.Group();
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.45), gunMat);
  const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1, 0.28), gunMat);
  gunMag.position.set(0.38, -0.65, 0);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.38, 0.34), gunMat);
  stock.position.set(-1.28, 0.16, 0);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.12), gunMat);
  barrel.position.set(1.54, 0.06, 0);
  gun.add(gunBody, gunMag, stock, barrel);
  gun.position.set(0.1, 4.78, 0.95);
  gun.rotation.z = -0.18;
  gun.rotation.y = -0.16;
  hero.add(gun);

  hero.position.set(-2.4, 0, 2.3);
  hero.rotation.y = 0.25;
  root.add(hero);

  return hero;
}

function createEnemy(position: THREE.Vector3): void {
  const enemy = new THREE.Group() as Enemy;
  enemy.userData.hitRadius = 0.75;
  enemy.userData.speed = THREE.MathUtils.randFloat(1.25, 1.8);
  enemy.userData.wobble = Math.random() * Math.PI * 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.7), makeMaterial(0x31363d));
  body.position.y = 2.9;
  body.castShadow = true;
  enemy.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), makeMaterial(0xd7dfeb));
  head.position.y = 4.15;
  head.castShadow = true;
  enemy.add(head);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.5), makeMaterial(0x612318));
  legs.position.y = 1.2;
  legs.castShadow = true;
  enemy.add(legs);

  enemy.position.copy(position);
  root.add(enemy);
  state.enemies.push(enemy);
}

function clearCombatants(): void {
  for (const enemy of state.enemies) {
    root.remove(enemy);
  }
  for (const bullet of state.bullets) {
    root.remove(bullet.mesh);
  }
  for (const effect of state.effects) {
    root.remove(effect.mesh);
  }
  state.enemies = [];
  state.bullets = [];
  state.effects = [];
}

function spawnWave(mode: Exclude<GameMode, "lobby">): void {
  clearCombatants();

  const count = mode === "missions" ? 5 : mode === "multiplayer" ? 8 : 14;
  const spread = mode === "missions" ? 12 : 18;

  for (let index = 0; index < count; index += 1) {
    createEnemy(
      new THREE.Vector3(
        THREE.MathUtils.randFloat(-spread, spread),
        0,
        THREE.MathUtils.randFloat(-20, -7)
      )
    );
  }

  state.mode = mode;
  document.body.classList.add("in-game");
  showToast("Click para disparar");
}

function addMuzzleEffect(position: THREE.Vector3): void {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd86b, transparent: true })
  );
  mesh.position.copy(position);
  root.add(mesh);
  state.effects.push({ mesh, life: 0.12 });
}

function fireShot(): void {
  if (state.mode === "lobby" || state.bootPhase !== "ready") {
    return;
  }

  const origin = new THREE.Vector3(0.75, 4.9, 4.5);
  const direction = new THREE.Vector3(pointer.x * 0.35, pointer.y * 0.2 - 0.02, -1).normalize();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffea7a })
  );
  mesh.position.copy(origin);
  root.add(mesh);
  state.bullets.push({ mesh, direction, life: 2 });
  addMuzzleEffect(origin);
}

function addScore(amount: number): void {
  state.score += amount;
  state.cash += amount * 3;
  state.gold += amount >= 25 ? 1 : 0;
  state.xp += amount / 400;

  if (state.xp >= 1) {
    state.level += 1;
    state.xp -= 1;
    showToast(`Subiste a nivel ${state.level}`);
  }

  cashValue.textContent = String(state.cash);
  goldValue.textContent = String(state.gold);
  xpBar.style.width = `${Math.min(100, Math.round(state.xp * 100))}%`;
  levelLabel.textContent = `Nvl. ${state.level}`;
}

function showToast(message: string): void {
  toast.textContent = message;
  toast.classList.add("visible");
  state.toastTimer = 1.6;
}

function getSelectedWeapon(): Weapon {
  return weapons.find((weapon) => weapon.id === state.selectedWeapon) ?? weapons[0];
}

function renderWeaponStats(stats: Weapon["stats"]): void {
  const labels = ["Dano", "Alcance", "Precision", "Agilidad"];
  weaponStats.replaceChildren();

  for (let rowIndex = 0; rowIndex < labels.length; rowIndex += 1) {
    const row = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = labels[rowIndex];
    row.append(label);

    for (let point = 1; point <= 4; point += 1) {
      const marker = document.createElement("b");
      if (point > stats[rowIndex]) {
        marker.className = "off";
      }
      row.append(marker);
    }

    weaponStats.append(row);
  }
}

function renderSelectedWeapon(): void {
  const weapon = getSelectedWeapon();
  weaponName.textContent = weapon.name;
  weaponKind.textContent = weapon.kind;
  weaponIllustration.className = `weapon-illustration ${weapon.illustration}`;
  renderWeaponStats(weapon.stats);

  weaponPanel.classList.toggle("weapon-shop", !weapon.owned);
  weaponPanel.classList.toggle("weapon-novice", weapon.owned);
  weaponAction.textContent = weapon.owned ? "Equipado" : "Comprar";
  weaponCost.classList.toggle("is-hidden", weapon.owned);
  weaponPreview.classList.toggle("is-hidden", weapon.owned);
  const costValue = weaponCost.querySelector("strong");
  if (costValue) {
    costValue.textContent = String(weapon.cost);
  }

  for (const item of weaponItems) {
    item.classList.toggle("active", item.dataset.weapon === weapon.id);
  }
}

function selectWeapon(id: WeaponId, direction = 0): void {
  if (state.weaponAnimating || id === state.selectedWeapon) {
    return;
  }

  const shouldAnimate = state.armoryOpen && direction !== 0;
  let leavingCard: HTMLElement | null = null;

  if (shouldAnimate) {
    state.weaponAnimating = true;
    leavingCard = weaponPanel.cloneNode(true) as HTMLElement;
    leavingCard.removeAttribute("id");
    leavingCard.classList.add("weapon-panel-clone", direction > 0 ? "slide-out-to-top" : "slide-out-to-bottom");
    weaponViewport.append(leavingCard);
    weaponPanel.classList.remove("slide-in-from-bottom", "slide-in-from-top");
    weaponPanel.classList.add(direction > 0 ? "slide-in-from-bottom" : "slide-in-from-top");
  }

  state.selectedWeapon = id;
  renderSelectedWeapon();
  const activeItem = weaponItems.find((item) => item.dataset.weapon === id);
  activeItem?.scrollIntoView({ block: "nearest", behavior: "smooth" });

  if (shouldAnimate) {
    window.setTimeout(() => {
      leavingCard?.remove();
      weaponPanel.classList.remove("slide-in-from-bottom", "slide-in-from-top");
      state.weaponAnimating = false;
    }, 390);
  }
}

function stepWeapon(direction: number): void {
  if (state.weaponAnimating) {
    return;
  }
  const currentIndex = weapons.findIndex((weapon) => weapon.id === state.selectedWeapon);
  const nextIndex = THREE.MathUtils.euclideanModulo(currentIndex + direction, weapons.length);
  selectWeapon(weapons[nextIndex].id, direction);
}

function openArmory(): void {
  if (state.bootPhase !== "ready" || state.mode !== "lobby" || state.missionsOpen || state.mapOpen) {
    return;
  }
  state.armoryOpen = true;
  renderSelectedWeapon();
  document.body.classList.add("armory-open");
  armoryScreen.classList.remove("is-hidden");
}

function closeArmory(): void {
  state.armoryOpen = false;
  document.body.classList.remove("armory-open");
  armoryScreen.classList.add("is-hidden");
}

function shouldShowMissionTutorial(): boolean {
  return !state.missionTutorialSeen;
}

function showMissionTutorial(): void {
  state.missionTutorialOpen = true;
  missionTutorial.classList.remove("is-hidden");
}

function hideMissionTutorial(): void {
  state.missionTutorialOpen = false;
  state.missionTutorialSeen = true;
  missionTutorial.classList.add("is-hidden");
}

function openMissions(): void {
  if (state.bootPhase !== "ready" || state.mode !== "lobby" || state.armoryOpen || state.mapOpen) {
    return;
  }
  state.missionsOpen = true;
  document.body.classList.add("missions-open");
  missionsScreen.classList.remove("is-hidden");
  if (shouldShowMissionTutorial()) {
    showMissionTutorial();
  }
}

function closeMissions(): void {
  state.missionTutorialOpen = false;
  missionTutorial.classList.add("is-hidden");
  state.missionsOpen = false;
  document.body.classList.remove("missions-open");
  missionsScreen.classList.add("is-hidden");
}

function openMapSelection(): void {
  if (state.missionTutorialOpen) {
    hideMissionTutorial();
    return;
  }
  state.missionsOpen = false;
  state.mapOpen = true;
  document.body.classList.remove("missions-open");
  document.body.classList.add("map-open");
  missionsScreen.classList.add("is-hidden");
  mapScreen.classList.remove("is-hidden");
}

function closeMapSelection(): void {
  state.mapOpen = false;
  state.missionsOpen = true;
  document.body.classList.remove("map-open");
  document.body.classList.add("missions-open");
  mapScreen.classList.add("is-hidden");
  missionsScreen.classList.remove("is-hidden");
}

function startSelectedMission(): void {
  state.mapOpen = false;
  document.body.classList.remove("map-open");
  mapScreen.classList.add("is-hidden");
  spawnWave("missions");
}

function updateLoadingUi(progress: number, label: string): void {
  loadingFill.style.width = `${progress}%`;
  loadingLabel.textContent = label;
  loadingPercent.textContent = `${progress}%`;
}

function startLoadingSequence(): void {
  loadingScreen.classList.remove("is-hidden");
  let stepIndex = 0;
  updateLoadingUi(0, "Preparando despliegue...");

  const advance = (): void => {
    const step = loadingSteps[stepIndex];
    updateLoadingUi(step.progress, step.label);
    stepIndex += 1;

    if (stepIndex < loadingSteps.length) {
      window.setTimeout(advance, step.progress < 60 ? 320 : 420);
      return;
    }

    window.setTimeout(() => {
      loadingScreen.classList.add("is-hidden");
      splashScreen.classList.remove("is-hidden", "is-transitioning", "is-logo-exiting");
      state.bootPhase = "splash";
    }, 520);
  };

  window.setTimeout(advance, 380);
}

function beginLobbyReveal(): void {
  if (state.bootPhase !== "splash") {
    return;
  }
  state.bootPhase = "transition";
  splashScreen.classList.add("is-transitioning");
}

function finishWave(message: string): void {
  showToast(message);
  document.body.classList.remove("in-game");
  state.mode = "lobby";
}

function updateBullets(delta: number): void {
  for (let bulletIndex = state.bullets.length - 1; bulletIndex >= 0; bulletIndex -= 1) {
    const bullet = state.bullets[bulletIndex];
    bullet.mesh.position.addScaledVector(bullet.direction, delta * 22);
    bullet.life -= delta;

    let hitIndex = -1;
    for (let enemyIndex = 0; enemyIndex < state.enemies.length; enemyIndex += 1) {
      const enemy = state.enemies[enemyIndex];
      collisionTarget.copy(enemy.position).add(enemyCenterOffset);
      if (bullet.mesh.position.distanceTo(collisionTarget) < enemy.userData.hitRadius) {
        hitIndex = enemyIndex;
        break;
      }
    }

    if (hitIndex >= 0) {
      const enemy = state.enemies[hitIndex];
      root.remove(enemy);
      state.enemies.splice(hitIndex, 1);
      addScore(25);
      root.remove(bullet.mesh);
      state.bullets.splice(bulletIndex, 1);

      if (state.enemies.length === 0) {
        finishWave("Oleada completada");
      }
      continue;
    }

    if (bullet.life <= 0 || bullet.mesh.position.z < -35) {
      root.remove(bullet.mesh);
      state.bullets.splice(bulletIndex, 1);
    }
  }
}

function updateEffects(delta: number): void {
  for (let index = state.effects.length - 1; index >= 0; index -= 1) {
    const effect = state.effects[index];
    effect.life -= delta;
    effect.mesh.scale.addScalar(delta * 5);
    effect.mesh.material.opacity = Math.max(0, effect.life * 8);

    if (effect.life <= 0) {
      root.remove(effect.mesh);
      state.effects.splice(index, 1);
    }
  }
}

function resetToLobby(message: string): void {
  finishWave(message);
  clearCombatants();
}

function updateEnemies(delta: number, time: number): void {
  for (const enemy of state.enemies) {
    enemy.position.z += delta * enemy.userData.speed;
    enemy.position.x += Math.sin(time * 2 + enemy.userData.wobble) * delta * 0.5;
    enemy.rotation.y = Math.sin(time * 3 + enemy.userData.wobble) * 0.22;

    if (enemy.position.z > 7) {
      resetToLobby("Base comprometida");
      break;
    }
  }
}

createEnvironment();
const hero = createHero();
hero.position.copy(heroIntroPosition);
hero.scale.setScalar(heroIntroScale);
camera.position.copy(cameraIntroPosition);

function applyIntroStage(delta: number, time: number): void {
  if (state.bootPhase === "transition") {
    state.introProgress = Math.min(1, state.introProgress + delta * 0.95);
    const eased = 1 - Math.pow(1 - state.introProgress, 3);

    cameraRuntimePosition.lerpVectors(cameraIntroPosition, cameraBasePosition, eased);
    camera.position.copy(cameraRuntimePosition);
    camera.position.x += Math.sin(time * 0.18) * 0.24 * eased;
    lookAtRuntime.lerpVectors(lookAtIntro, lookAtLobby, eased);
    camera.lookAt(lookAtRuntime);

    hero.position.lerpVectors(heroIntroPosition, heroLobbyPosition, eased);
    hero.position.y += Math.sin(time * 1.6) * 0.04;
    hero.rotation.y = 0.25 + Math.sin(time * 0.6) * 0.08;
    hero.scale.setScalar(THREE.MathUtils.lerp(heroIntroScale, heroLobbyScale, eased));

    if (state.introProgress >= 1) {
      state.bootPhase = "ready";
      document.body.classList.remove("boot-flow");
      splashScreen.classList.add("is-logo-exiting");
      window.setTimeout(() => {
        splashScreen.classList.add("is-hidden");
        splashScreen.classList.remove("is-transitioning", "is-logo-exiting");
      }, 440);
    }
    return;
  }

  if (state.bootPhase === "splash" || state.bootPhase === "loading") {
    camera.position.x = cameraIntroPosition.x + Math.sin(time * 0.15) * 0.18;
    camera.position.y = cameraIntroPosition.y + Math.sin(time * 0.21) * 0.05;
    camera.position.z = cameraIntroPosition.z;
    camera.lookAt(lookAtIntro);
    hero.position.copy(heroIntroPosition);
    hero.position.y += Math.sin(time * 1.2) * 0.04;
    hero.rotation.y = 0.26 + Math.sin(time * 0.5) * 0.05;
    hero.scale.setScalar(heroIntroScale);
    return;
  }

  if (state.armoryOpen) {
    camera.position.x = cameraBasePosition.x + Math.sin(time * 0.18) * 0.24;
    camera.position.y = cameraBasePosition.y;
    camera.position.z = cameraBasePosition.z;
    camera.lookAt(lookAtLobby);
    hero.rotation.y = 0.25 + Math.sin(time * 0.6) * 0.08;
    hero.position.copy(heroLobbyPosition);
    hero.position.y += Math.sin(time * 1.6) * 0.04;
    hero.scale.setScalar(heroLobbyScale);
    return;
  }

  if (state.missionsOpen) {
    camera.position.x = cameraBasePosition.x + Math.sin(time * 0.18) * 0.24;
    camera.position.y = cameraBasePosition.y;
    camera.position.z = cameraBasePosition.z;
    camera.lookAt(lookAtLobby);
    hero.rotation.y = 0.25 + Math.sin(time * 0.6) * 0.08;
    hero.position.copy(heroLobbyPosition);
    hero.position.y += Math.sin(time * 1.6) * 0.04;
    hero.scale.setScalar(heroLobbyScale);
    return;
  }

  camera.position.x = cameraBasePosition.x + Math.sin(time * 0.18) * 0.24;
  camera.position.y = cameraBasePosition.y;
  camera.position.z = cameraBasePosition.z;
  camera.lookAt(lookAtLobby);
  hero.rotation.y = 0.25 + Math.sin(time * 0.6) * 0.08;
  hero.position.copy(heroLobbyPosition);
  hero.position.y += Math.sin(time * 1.6) * 0.04;
  hero.scale.setScalar(heroLobbyScale);
}

function handleResize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function handlePointerMove(event: PointerEvent): void {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function handlePointerDown(event: PointerEvent): void {
  if (state.bootPhase === "splash") {
    beginLobbyReveal();
    return;
  }

  if (state.bootPhase !== "ready") {
    return;
  }

  const target = event.target;
  if (state.armoryOpen || state.missionsOpen || state.mapOpen || (target instanceof Element && target.closest(".menu-card"))) {
    return;
  }
  fireShot();
}

function handleSplashKey(event: KeyboardEvent): void {
  if ((event.key === "Enter" || event.key === " ") && state.bootPhase === "splash") {
    beginLobbyReveal();
  }
}

for (const button of menuButtons) {
  button.addEventListener("click", () => {
    if (state.armoryOpen || state.missionsOpen || state.mapOpen) {
      return;
    }
    const mode = button.dataset.mode;
    if (mode === "missions") {
      openMissions();
      return;
    }
    if (mode === "missions" || mode === "multiplayer" || mode === "horde") {
      spawnWave(mode);
    }
  });
}

for (const item of weaponItems) {
  item.addEventListener("click", () => {
    const id = item.dataset.weapon;
    if (id === "novice" || id === "shotgun" || id === "double-shotgun") {
      const currentIndex = weapons.findIndex((weapon) => weapon.id === state.selectedWeapon);
      const nextIndex = weapons.findIndex((weapon) => weapon.id === id);
      selectWeapon(id, nextIndex > currentIndex ? 1 : -1);
    }
  });
}

weaponList.addEventListener("wheel", (event) => {
  event.preventDefault();
  stepWeapon(event.deltaY > 0 ? 1 : -1);
}, { passive: false });

let weaponSwipeY = 0;
weaponList.addEventListener("pointerdown", (event) => {
  weaponSwipeY = event.clientY;
});

weaponList.addEventListener("pointerup", (event) => {
  const deltaY = event.clientY - weaponSwipeY;
  if (Math.abs(deltaY) > 24) {
    stepWeapon(deltaY < 0 ? 1 : -1);
  }
});

armoryButton.addEventListener("click", openArmory);
armoryBack.addEventListener("click", closeArmory);
missionsBack.addEventListener("click", closeMissions);
missionPlay.addEventListener("click", openMapSelection);
missionTutorial.addEventListener("click", hideMissionTutorial);
mapBack.addEventListener("click", closeMapSelection);
mapCard.addEventListener("click", startSelectedMission);
splashScreen.addEventListener("click", beginLobbyReveal);
splashScreen.addEventListener("keydown", handleSplashKey);

window.addEventListener("resize", handleResize);
window.addEventListener("pointermove", handlePointerMove);
window.addEventListener("pointerdown", handlePointerDown);

function animate(): void {
  const delta = clock.getDelta();
  const time = clock.elapsedTime;

  applyIntroStage(delta, time);

  updateBullets(delta);
  updateEffects(delta);
  updateEnemies(delta, time);

  if (state.toastTimer > 0) {
    state.toastTimer -= delta;
    if (state.toastTimer <= 0) {
      toast.classList.remove("visible");
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

handleResize();
animate();
startLoadingSequence();
