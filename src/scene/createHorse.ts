import * as THREE from 'three';
import type { MoveStep, PlayerColor, Vec3 } from '../types';
import { PLAYER_BOARD_CONFIG } from './boardCoords';
import {
  createCircleContactShadowTexture,
  createHorseHighlightTexture,
} from './textures';

interface SharedHorseAssets {
  readonly baseDiscGeo: THREE.CylinderGeometry;
  readonly baseRimGeo: THREE.CylinderGeometry;
  readonly legGeo: THREE.CapsuleGeometry;
  readonly hoofGeo: THREE.CylinderGeometry;
  readonly bodyGeo: THREE.CapsuleGeometry;
  readonly neckGeo: THREE.CapsuleGeometry;
  readonly headGeo: THREE.SphereGeometry;
  readonly snoutGeo: THREE.CapsuleGeometry;
  readonly earGeo: THREE.ConeGeometry;
  readonly manePuffGeo: THREE.SphereGeometry;
  readonly tailGeo: THREE.CapsuleGeometry;
  readonly eyeGeo: THREE.SphereGeometry;
  readonly eyeCatchlightGeo: THREE.SphereGeometry;
  readonly nostrilGeo: THREE.SphereGeometry;
  readonly highlightGeo: THREE.PlaneGeometry;
  readonly highlightTex: THREE.CanvasTexture;
  readonly contactShadowGeo: THREE.PlaneGeometry;
  readonly contactShadowTex: THREE.CanvasTexture;
  readonly baseCreamMat: THREE.MeshStandardMaterial;
  readonly baseWoodRimMat: THREE.MeshStandardMaterial;
  readonly eyeMat: THREE.MeshStandardMaterial;
  readonly catchlightMat: THREE.MeshBasicMaterial;
  readonly nostrilMat: THREE.MeshLambertMaterial;
  readonly teamMaterials: Record<PlayerColor, THREE.MeshStandardMaterial>;
  readonly teamSnoutMaterials: Record<PlayerColor, THREE.MeshStandardMaterial>;
  readonly teamManeMaterials: Record<PlayerColor, THREE.MeshStandardMaterial>;
  dispose: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

// Hệ số phóng to 1.42x giúp chú ngựa 4 chân mập mạp chiếm ~68% hốc tròn trong chuồng và cực kỳ rõ nét
const LEG_POSITIONS: readonly (readonly [number, number, number])[] = [
  [0.145, 0.22, 0.175], // Chân trước trái
  [-0.145, 0.22, 0.175], // Chân trước phải
  [0.145, 0.22, -0.18], // Chân sau trái
  [-0.145, 0.22, -0.18], // Chân sau phải
];

const MANE_PUFF_LAYOUT: readonly {
  pos: readonly [number, number, number];
  scale: readonly [number, number, number];
}[] = [
  // Chỏm bờm trước trán giữa 2 tai
  { pos: [0, 1.13, 0.31], scale: [0.95, 0.92, 1.05] },
  // Bờm gáy trên
  { pos: [0, 1.06, 0.115], scale: [1.14, 1.12, 1.14] },
  // Bờm gáy giữa
  { pos: [0, 0.89, 0.04], scale: [1.1, 1.08, 1.08] },
  // Bờm gáy dưới nối lưng
  { pos: [0, 0.72, 0.005], scale: [1.02, 1.0, 1.02] },
];

export function createSharedHorseAssets(): SharedHorseAssets {
  // 1. Vòng đế tròn mỏng màu kem/gỗ ấm dưới 4 chân (tách rõ quân ngựa khỏi nền chuồng)
  const baseDiscGeo = new THREE.CylinderGeometry(0.415, 0.43, 0.068, 28);
  const baseRimGeo = new THREE.CylinderGeometry(0.432, 0.44, 0.026, 28);

  // 2. 4 chân trụ ngắn bo tròn mập mạp (CapsuleGeometry) + móng nhỏ tương phản
  const legGeo = new THREE.CapsuleGeometry(0.088, 0.145, 8, 14);
  const hoofGeo = new THREE.CylinderGeometry(0.088, 0.094, 0.048, 14);

  // 3. Thân hình viên thuốc (CapsuleGeometry) nằm ngang mập mạp theo trục +Z
  const bodyGeo = new THREE.CapsuleGeometry(0.248, 0.29, 12, 22);
  bodyGeo.rotateX(Math.PI / 2);

  // 4. Cổ mập, đầu tròn to, mõm sáng màu, 2 tai tam giác nhỏ, bờm mềm & đuôi bông
  const neckGeo = new THREE.CapsuleGeometry(0.165, 0.18, 10, 16);
  const headGeo = new THREE.SphereGeometry(0.235, 22, 18);
  const snoutGeo = new THREE.CapsuleGeometry(0.135, 0.12, 10, 16);
  snoutGeo.rotateX(Math.PI / 2);

  const earGeo = new THREE.ConeGeometry(0.074, 0.175, 12);
  const manePuffGeo = new THREE.SphereGeometry(0.112, 14, 12);
  const tailGeo = new THREE.CapsuleGeometry(0.074, 0.145, 8, 12);
  const eyeGeo = new THREE.SphereGeometry(0.044, 14, 12);
  const eyeCatchlightGeo = new THREE.SphereGeometry(0.015, 8, 8);
  const nostrilGeo = new THREE.SphereGeometry(0.02, 8, 8);

  // 5. Vòng sáng vàng dịu dưới chân đế (đường kính 1.12 vừa khít trong hốc tròn 1.30!)
  const highlightGeo = new THREE.PlaneGeometry(1.12, 1.12);
  highlightGeo.rotateX(-Math.PI / 2);
  const highlightTex = createHorseHighlightTexture();

  // 6. Lớp bóng tiếp xúc mềm (Contact Shadow) đặt sát dưới đế từng quân ngựa
  const contactShadowGeo = new THREE.PlaneGeometry(1.16, 1.16);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowTex = createCircleContactShadowTexture();

  const baseCreamMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    roughness: 0.45,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });

  const baseWoodRimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b382,
    roughness: 0.58,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x161110,
    roughness: 0.16,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });

  const nostrilMat = new THREE.MeshLambertMaterial({
    color: 0x6b4735,
  });

  // Chất liệu nhựa vinyl mịn (roughness: 0.30, metalness: 0.04) màu đậm & rực hơn nền chuồng 1 tông!
  const makeTeamBodyMat = (color: PlayerColor) =>
    new THREE.MeshStandardMaterial({
      color: PLAYER_BOARD_CONFIG[color].palette.primaryHex,
      roughness: 0.3,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });

  // Mõm sáng màu tương phản dễ thương
  const makeTeamSnoutMat = (color: PlayerColor) =>
    new THREE.MeshStandardMaterial({
      color: PLAYER_BOARD_CONFIG[color].palette.lightHex,
      roughness: 0.4,
      metalness: 0.02,
      envMapIntensity: 0.12,
    });

  // Bờm, đuôi & móng nâu/đậm tương phản rõ nét
  const makeTeamManeMat = (color: PlayerColor) =>
    new THREE.MeshStandardMaterial({
      color: PLAYER_BOARD_CONFIG[color].palette.darkHex,
      roughness: 0.44,
      metalness: 0.02,
      envMapIntensity: 0.12,
    });

  const teamMaterials: Record<PlayerColor, THREE.MeshStandardMaterial> = {
    red: makeTeamBodyMat('red'),
    blue: makeTeamBodyMat('blue'),
    yellow: makeTeamBodyMat('yellow'),
    green: makeTeamBodyMat('green'),
  };

  const teamSnoutMaterials: Record<PlayerColor, THREE.MeshStandardMaterial> = {
    red: makeTeamSnoutMat('red'),
    blue: makeTeamSnoutMat('blue'),
    yellow: makeTeamSnoutMat('yellow'),
    green: makeTeamSnoutMat('green'),
  };

  const teamManeMaterials: Record<PlayerColor, THREE.MeshStandardMaterial> = {
    red: makeTeamManeMat('red'),
    blue: makeTeamManeMat('blue'),
    yellow: makeTeamManeMat('yellow'),
    green: makeTeamManeMat('green'),
  };

  return {
    baseDiscGeo,
    baseRimGeo,
    legGeo,
    hoofGeo,
    bodyGeo,
    neckGeo,
    headGeo,
    snoutGeo,
    earGeo,
    manePuffGeo,
    tailGeo,
    eyeGeo,
    eyeCatchlightGeo,
    nostrilGeo,
    highlightGeo,
    highlightTex,
    contactShadowGeo,
    contactShadowTex,
    baseCreamMat,
    baseWoodRimMat,
    eyeMat,
    catchlightMat,
    nostrilMat,
    teamMaterials,
    teamSnoutMaterials,
    teamManeMaterials,
    dispose() {
      baseDiscGeo.dispose();
      baseRimGeo.dispose();
      legGeo.dispose();
      hoofGeo.dispose();
      bodyGeo.dispose();
      neckGeo.dispose();
      headGeo.dispose();
      snoutGeo.dispose();
      earGeo.dispose();
      manePuffGeo.dispose();
      tailGeo.dispose();
      eyeGeo.dispose();
      eyeCatchlightGeo.dispose();
      nostrilGeo.dispose();
      highlightGeo.dispose();
      highlightTex.dispose();
      contactShadowGeo.dispose();
      contactShadowTex.dispose();
      baseCreamMat.dispose();
      baseWoodRimMat.dispose();
      eyeMat.dispose();
      catchlightMat.dispose();
      nostrilMat.dispose();
      Object.values(teamMaterials).forEach((m) => m.dispose());
      Object.values(teamSnoutMaterials).forEach((m) => m.dispose());
      Object.values(teamManeMaterials).forEach((m) => m.dispose());
    },
  };
}

interface HopAnimationState {
  readonly steps: readonly MoveStep[];
  currentStepIdx: number;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  hopHeight: number;
  onStepLand?: (step: MoveStep, stepIndex: number) => void;
  onComplete?: () => void;
}

interface CaptureFlightState {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startYaw: number;
  endYaw: number;
  onComplete?: () => void;
}

export class HorsePieceActor {
  readonly id: string;
  readonly color: PlayerColor;
  readonly pieceIndex: number;
  readonly root: THREE.Group;

  private readonly bodyGroup: THREE.Group;
  private readonly highlightMesh: THREE.Mesh;
  private readonly highlightMat: THREE.MeshBasicMaterial;
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTiltQuat = new THREE.Quaternion();
  private readonly tmpSpinQuat = new THREE.Quaternion();
  private readonly tmpBaseQuat = new THREE.Quaternion();

  private selectable = false;
  private selected = false;
  private hovered = false;
  private currentHighlightAlpha = 0;
  private currentHoverLift = 0;
  private landingBounceRemaining = 0;
  private currentYaw = 0;
  private hopAnim: HopAnimationState | null = null;
  private captureAnim: CaptureFlightState | null = null;

  constructor(
    id: string,
    color: PlayerColor,
    pieceIndex: number,
    assets: SharedHorseAssets,
  ) {
    this.id = id;
    this.color = color;
    this.pieceIndex = pieceIndex;

    this.root = new THREE.Group();
    this.root.name = `ChubbyToyPony_${id}`;
    this.root.userData = { pieceId: id };

    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    const bodyMat = assets.teamMaterials[color];
    const snoutMat = assets.teamSnoutMaterials[color];
    const maneMat = assets.teamManeMaterials[color];

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: readonly [number, number, number],
      scale: readonly [number, number, number] = [1, 1, 1],
      rot: readonly [number, number, number] = [0, 0, 0],
      castShadow = true,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.userData = { pieceId: id };
      this.bodyGroup.add(mesh);
      return mesh;
    };

    // 1. Vòng đế tròn màu kem/gỗ ấm dưới chân giúp quân ngựa tách nổi bật khỏi màu chuồng
    addPart(assets.baseRimGeo, assets.baseWoodRimMat, [0, 0.013, 0]);
    addPart(assets.baseDiscGeo, assets.baseCreamMat, [0, 0.044, 0]);

    // 2. 4 chân trụ ngắn bo tròn mập mạp + móng nhỏ đậm màu
    for (const [lx, ly, lz] of LEG_POSITIONS) {
      addPart(assets.legGeo, bodyMat, [lx, ly, lz]);
      addPart(assets.hoofGeo, maneMat, [lx, 0.092, lz], [1, 1, 1], [0, 0, 0], false);
    }

    // 3. Thân viên thuốc (CapsuleGeometry) nằm ngang mập mạp + đuôi bông cong mềm phía sau
    addPart(assets.bodyGeo, bodyMat, [0, 0.455, -0.01], [1.05, 0.98, 1.0]);
    addPart(assets.tailGeo, maneMat, [0, 0.505, -0.375], [1, 1.06, 1], [0.58, 0, 0]);

    // 4. Cổ mập + đầu tròn to + mõm sáng màu tương phản + 2 lỗ mũi nhỏ
    addPart(assets.neckGeo, bodyMat, [0, 0.71, 0.185], [1, 1, 1], [0.24, 0, 0]);
    addPart(assets.headGeo, bodyMat, [0, 0.935, 0.275], [1.02, 1.0, 1.02]);
    addPart(assets.snoutGeo, snoutMat, [0, 0.875, 0.435], [1.06, 0.9, 0.96], [0.22, 0, 0]);
    addPart(assets.nostrilGeo, assets.nostrilMat, [0.056, 0.882, 0.562], [1, 1, 0.6], [0, 0, 0], false);
    addPart(assets.nostrilGeo, assets.nostrilMat, [-0.056, 0.882, 0.562], [1, 1, 0.6], [0, 0, 0], false);

    // 5. 2 tai tam giác nhỏ dựng trên đỉnh đầu
    addPart(assets.earGeo, bodyMat, [0.122, 1.165, 0.235], [1, 1, 0.85], [0.1, 0, -0.24]);
    addPart(assets.earGeo, bodyMat, [-0.122, 1.165, 0.235], [1, 1, 0.85], [0.1, 0, 0.24]);

    // 6. Bờm mềm màu nâu/đậm tương phản chạy dọc gáy
    for (const puff of MANE_PUFF_LAYOUT) {
      addPart(assets.manePuffGeo, maneMat, puff.pos, puff.scale);
    }

    // 7. 2 mắt đen bóng to tròn kèm chấm sáng trắng tinh nghịch
    addPart(assets.eyeGeo, assets.eyeMat, [0.172, 0.968, 0.39], [1, 1.08, 1], [0, 0, 0], false);
    addPart(assets.eyeGeo, assets.eyeMat, [-0.172, 0.968, 0.39], [1, 1.08, 1], [0, 0, 0], false);
    addPart(assets.eyeCatchlightGeo, assets.catchlightMat, [0.188, 0.99, 0.424], [1, 1, 1], [0, 0, 0], false);
    addPart(assets.eyeCatchlightGeo, assets.catchlightMat, [-0.188, 0.99, 0.424], [1, 1, 1], [0, 0, 0], false);

    // 8. Lớp bóng tiếp xúc mềm (Contact Shadow) đặt sát dưới đế quân (y = -0.024 -> +0.008 trên mặt gạch/hốc)
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: assets.contactShadowTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.contactShadowMesh = new THREE.Mesh(
      assets.contactShadowGeo,
      this.contactShadowMat,
    );
    this.contactShadowMesh.position.set(0.05, -0.024, 0.04);
    this.contactShadowMesh.renderOrder = 1;
    this.root.add(this.contactShadowMesh);

    // 9. Vòng sáng vàng dịu nhấp nháy nhẹ dưới chân đế (y = -0.015, renderOrder = 2 -> ZERO Z-fighting)
    this.highlightMat = new THREE.MeshBasicMaterial({
      map: assets.highlightTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.highlightMesh = new THREE.Mesh(assets.highlightGeo, this.highlightMat);
    this.highlightMesh.position.y = -0.015;
    this.highlightMesh.renderOrder = 2;
    this.highlightMesh.visible = false;
    this.root.add(this.highlightMesh);
  }

  setImmediateTransform(position: Vec3, yaw: number): void {
    this.hopAnim = null;
    this.captureAnim = null;
    this.landingBounceRemaining = 0;
    this.currentYaw = yaw;
    this.root.position.set(position.x, position.y, position.z);
    this.bodyGroup.position.y = this.currentHoverLift;
    this.bodyGroup.quaternion.setFromAxisAngle(UP_AXIS, yaw);
    this.bodyGroup.scale.set(1, 1, 1);
    this.contactShadowMat.opacity = 0.38;
    this.contactShadowMesh.scale.set(1, 1, 1);
  }

  setSelectable(value: boolean): void {
    this.selectable = value;
  }

  setSelected(value: boolean): void {
    this.selected = value;
  }

  setHovered(value: boolean): void {
    this.hovered = value;
  }

  isAnimating(): boolean {
    return this.hopAnim !== null || this.captureAnim !== null;
  }

  animateCapturedReturn(
    stablePos: Vec3,
    stableYaw: number,
    onComplete?: () => void,
  ): void {
    this.hopAnim = null;
    this.landingBounceRemaining = 0;
    this.captureAnim = {
      elapsed: 0,
      duration: 0.66,
      startPos: this.root.position.clone(),
      endPos: new THREE.Vector3(stablePos.x, stablePos.y, stablePos.z),
      startYaw: this.currentYaw,
      endYaw: stableYaw,
      onComplete,
    };
  }

  animateHopPath(
    steps: readonly MoveStep[],
    onStepLand?: (step: MoveStep, stepIndex: number) => void,
    onComplete?: () => void,
  ): void {
    if (steps.length === 0) {
      onComplete?.();
      return;
    }

    const baseDuration = steps.length > 6 ? 0.21 : 0.25;
    const first = steps[0];
    const endPos = new THREE.Vector3(
      first.position.x,
      first.position.y,
      first.position.z,
    );
    const dist = this.root.position.distanceTo(endPos);

    this.landingBounceRemaining = 0;
    this.hopAnim = {
      steps,
      currentStepIdx: 0,
      elapsed: 0,
      duration: dist > 2.2 ? 0.36 : baseDuration,
      startPos: this.root.position.clone(),
      endPos,
      startQuat: this.bodyGroup.quaternion.clone(),
      endQuat: new THREE.Quaternion().setFromAxisAngle(UP_AXIS, first.facingYaw),
      hopHeight: dist > 2.2 ? 0.72 : 0.42,
      onStepLand,
      onComplete,
    };
  }

  update(dt: number, elapsedTime: number): void {
    const smoothLerp = Math.min(1, dt * 11);
    let airborneLift = 0;

    if (this.captureAnim) {
      this.captureAnim.elapsed += dt;
      const t = Math.min(1, this.captureAnim.elapsed / this.captureAnim.duration);
      const ease = 1 - Math.pow(1 - t, 2.2);
      const arc = Math.sin(t * Math.PI) * 2.0;
      airborneLift = arc;

      this.tmpPos.lerpVectors(
        this.captureAnim.startPos,
        this.captureAnim.endPos,
        ease,
      );
      this.tmpPos.y =
        THREE.MathUtils.lerp(
          this.captureAnim.startPos.y,
          this.captureAnim.endPos.y,
          t,
        ) + arc;

      this.root.position.copy(this.tmpPos);
      this.currentHoverLift = THREE.MathUtils.lerp(
        this.currentHoverLift,
        0,
        smoothLerp,
      );
      this.bodyGroup.position.y = this.currentHoverLift;

      const stretch = 1 + Math.sin(t * Math.PI) * 0.12;
      this.bodyGroup.scale.set(
        1 / Math.sqrt(stretch),
        stretch,
        1 / Math.sqrt(stretch),
      );

      const spinYaw =
        THREE.MathUtils.lerp(
          this.captureAnim.startYaw,
          this.captureAnim.endYaw,
          ease,
        ) +
        (1 - ease) * Math.PI * 4;
      this.tmpSpinQuat.setFromAxisAngle(UP_AXIS, spinYaw);
      this.tmpTiltQuat.setFromAxisAngle(
        X_AXIS,
        Math.sin(t * Math.PI) * 0.36,
      );
      this.bodyGroup.quaternion.copy(this.tmpSpinQuat).multiply(this.tmpTiltQuat);

      if (t >= 1) {
        this.currentYaw = this.captureAnim.endYaw;
        this.root.position.copy(this.captureAnim.endPos);
        this.bodyGroup.quaternion.setFromAxisAngle(UP_AXIS, this.currentYaw);
        this.bodyGroup.scale.set(1, 1, 1);
        this.landingBounceRemaining = 0.26;
        const done = this.captureAnim.onComplete;
        this.captureAnim = null;
        done?.();
      }
    } else if (this.hopAnim) {
      this.hopAnim.elapsed += dt;
      const step = this.hopAnim.steps[this.hopAnim.currentStepIdx];
      const t = Math.min(1, this.hopAnim.elapsed / this.hopAnim.duration);
      const arc = Math.sin(t * Math.PI) * this.hopAnim.hopHeight;
      airborneLift = arc;

      const horizontalT = t * t * (3 - 2 * t);
      this.tmpPos.lerpVectors(
        this.hopAnim.startPos,
        this.hopAnim.endPos,
        horizontalT,
      );
      this.tmpPos.y =
        THREE.MathUtils.lerp(this.hopAnim.startPos.y, this.hopAnim.endPos.y, t) +
        arc;

      this.root.position.copy(this.tmpPos);
      this.currentHoverLift = THREE.MathUtils.lerp(
        this.currentHoverLift,
        0,
        smoothLerp,
      );
      this.bodyGroup.position.y = this.currentHoverLift;

      let scaleY = 1;
      if (t < 0.22) {
        const s = t / 0.22;
        scaleY = 1 + Math.sin(s * Math.PI) * 0.13;
      } else if (t > 0.78) {
        const s = (t - 0.78) / 0.22;
        scaleY = 1 - Math.sin(s * Math.PI) * 0.12;
      } else {
        scaleY = 1 + Math.sin(((t - 0.22) / 0.56) * Math.PI) * 0.05;
      }
      const scaleXZ = 1 / Math.sqrt(scaleY);
      this.bodyGroup.scale.set(scaleXZ, scaleY, scaleXZ);

      this.tmpBaseQuat.slerpQuaternions(
        this.hopAnim.startQuat,
        this.hopAnim.endQuat,
        Math.min(1, t * 1.4),
      );
      this.tmpTiltQuat.setFromAxisAngle(
        X_AXIS,
        Math.sin(t * Math.PI) * 0.15,
      );
      this.bodyGroup.quaternion.copy(this.tmpBaseQuat).multiply(this.tmpTiltQuat);

      if (t >= 1) {
        this.currentYaw = step.facingYaw;
        this.root.position.copy(this.hopAnim.endPos);
        this.bodyGroup.quaternion.copy(this.hopAnim.endQuat);
        this.bodyGroup.scale.set(1, 1, 1);

        const completedStepIdx = this.hopAnim.currentStepIdx;
        this.hopAnim.onStepLand?.(step, completedStepIdx);

        if (completedStepIdx + 1 < this.hopAnim.steps.length) {
          const nextStep = this.hopAnim.steps[completedStepIdx + 1];
          this.hopAnim.currentStepIdx += 1;
          this.hopAnim.elapsed = 0;
          this.hopAnim.startPos.copy(this.root.position);
          this.hopAnim.endPos.set(
            nextStep.position.x,
            nextStep.position.y,
            nextStep.position.z,
          );
          this.hopAnim.startQuat.copy(this.bodyGroup.quaternion);
          this.hopAnim.endQuat.setFromAxisAngle(UP_AXIS, nextStep.facingYaw);
          this.hopAnim.duration = this.hopAnim.steps.length > 6 ? 0.21 : 0.25;
          this.hopAnim.hopHeight = 0.42;
        } else {
          this.landingBounceRemaining = 0.25;
          const done = this.hopAnim.onComplete;
          this.hopAnim = null;
          done?.();
        }
      }
    } else {
      if (this.landingBounceRemaining > 0) {
        this.landingBounceRemaining = Math.max(0, this.landingBounceRemaining - dt);
        const progress = 1 - this.landingBounceRemaining / 0.25;
        const damp = 1 - progress;
        const bounceY = -Math.sin(progress * Math.PI * 2.2) * 0.11 * damp;
        const sy = 1 + bounceY;
        const sxz = 1 / Math.sqrt(sy);
        this.bodyGroup.scale.set(sxz, sy, sxz);
      } else if (this.selected || this.selectable) {
        const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 4.2 + this.pieceIndex * 0.85);
        const sy = 1 + (wave - 0.5) * (this.selected ? 0.055 : 0.03);
        const sxz = 1 / Math.sqrt(sy);
        this.bodyGroup.scale.set(sxz, sy, sxz);
      } else {
        this.bodyGroup.scale.set(
          THREE.MathUtils.lerp(this.bodyGroup.scale.x, 1, smoothLerp),
          THREE.MathUtils.lerp(this.bodyGroup.scale.y, 1, smoothLerp),
          THREE.MathUtils.lerp(this.bodyGroup.scale.z, 1, smoothLerp),
        );
      }

      const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 4.2 + this.pieceIndex * 0.85);
      const targetLift = this.selected
        ? 0.042 + wave * 0.04
        : this.selectable
          ? wave * 0.024
          : 0;
      this.currentHoverLift = THREE.MathUtils.lerp(
        this.currentHoverLift,
        targetLift,
        smoothLerp,
      );
      this.bodyGroup.position.y = this.currentHoverLift;
    }

    // Mờ dần bóng tiếp xúc khi quân nhấc khỏi mặt bàn và đậm vững khi chạm đất
    const totalLift = airborneLift + this.currentHoverLift;
    const shadowFactor = 1 / (1 + totalLift * 3.2);
    this.contactShadowMat.opacity = 0.38 * shadowFactor;
    const shadowScale = 0.82 + 0.18 * shadowFactor;
    this.contactShadowMesh.scale.set(shadowScale, 1, shadowScale);

    const showRing =
      !this.isAnimating() && (this.selectable || this.selected || this.hovered);
    const targetAlpha = showRing
      ? this.selected
        ? 0.65
        : this.hovered
          ? 0.52
          : 0.44
      : 0;

    this.currentHighlightAlpha = THREE.MathUtils.lerp(
      this.currentHighlightAlpha,
      targetAlpha,
      smoothLerp,
    );

    if (this.currentHighlightAlpha > 0.01) {
      this.highlightMesh.visible = true;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.8 + this.pieceIndex);
      const scale = (this.selected ? 1.03 : 0.98) + pulse * 0.04;
      this.highlightMesh.scale.set(scale, 1, scale);
      this.highlightMat.opacity = this.currentHighlightAlpha;
    } else {
      this.highlightMesh.visible = false;
      this.highlightMat.opacity = 0;
    }
  }

  dispose(): void {
    this.highlightMat.dispose();
    this.contactShadowMat.dispose();
  }
}
