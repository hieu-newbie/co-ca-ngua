import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DiceCount, DiceValue } from '../types';
import { DICE_TRAY_CENTER } from './boardCoords';

export const DICE_SIZE = 0.84;
const DICE_HALF = DICE_SIZE / 2;

interface FaceSpec {
  readonly value: DiceValue;
  readonly normal: readonly [number, number, number];
  readonly uAxis: readonly [number, number, number];
  readonly vAxis: readonly [number, number, number];
  readonly pips: readonly (readonly [number, number])[];
  readonly isRed: boolean;
  readonly pipRadius: number;
}

const PIP_OFFSET = 0.178;

/**
 * Quy ước 6 mặt xúc xắc chuẩn (tổng 2 mặt đối diện luôn bằng 7)
 * kiểu xúc xắc đồ chơi bo góc mập, chấm tròn to rõ nét:
 *   +Y = 1 | -Y = 6
 *   +Z = 2 | -Z = 5
 *   +X = 3 | -X = 4
 */
const DICE_FACE_SPECS: readonly FaceSpec[] = [
  {
    value: 1,
    normal: [0, 1, 0],
    uAxis: [1, 0, 0],
    vAxis: [0, 0, 1],
    pips: [[0, 0]],
    isRed: true,
    pipRadius: 0.135,
  },
  {
    value: 6,
    normal: [0, -1, 0],
    uAxis: [1, 0, 0],
    vAxis: [0, 0, -1],
    pips: [
      [-PIP_OFFSET, -PIP_OFFSET],
      [-PIP_OFFSET, 0],
      [-PIP_OFFSET, PIP_OFFSET],
      [PIP_OFFSET, -PIP_OFFSET],
      [PIP_OFFSET, 0],
      [PIP_OFFSET, PIP_OFFSET],
    ],
    isRed: false,
    pipRadius: 0.072,
  },
  {
    value: 2,
    normal: [0, 0, 1],
    uAxis: [1, 0, 0],
    vAxis: [0, 1, 0],
    pips: [
      [-PIP_OFFSET, PIP_OFFSET],
      [PIP_OFFSET, -PIP_OFFSET],
    ],
    isRed: false,
    pipRadius: 0.086,
  },
  {
    value: 5,
    normal: [0, 0, -1],
    uAxis: [-1, 0, 0],
    vAxis: [0, 1, 0],
    pips: [
      [-PIP_OFFSET, -PIP_OFFSET],
      [-PIP_OFFSET, PIP_OFFSET],
      [0, 0],
      [PIP_OFFSET, -PIP_OFFSET],
      [PIP_OFFSET, PIP_OFFSET],
    ],
    isRed: false,
    pipRadius: 0.075,
  },
  {
    value: 3,
    normal: [1, 0, 0],
    uAxis: [0, 0, -1],
    vAxis: [0, 1, 0],
    pips: [
      [-PIP_OFFSET, PIP_OFFSET],
      [0, 0],
      [PIP_OFFSET, -PIP_OFFSET],
    ],
    isRed: false,
    pipRadius: 0.082,
  },
  {
    value: 4,
    normal: [-1, 0, 0],
    uAxis: [0, 0, 1],
    vAxis: [0, 1, 0],
    pips: [
      [-PIP_OFFSET, -PIP_OFFSET],
      [-PIP_OFFSET, PIP_OFFSET],
      [PIP_OFFSET, -PIP_OFFSET],
      [PIP_OFFSET, PIP_OFFSET],
    ],
    isRed: true,
    pipRadius: 0.082,
  },
];

const FACE_UP_EULERS: Record<DiceValue, THREE.Euler> = {
  1: new THREE.Euler(0, 0, 0, 'XYZ'),
  2: new THREE.Euler(-Math.PI / 2, 0, 0, 'XYZ'),
  3: new THREE.Euler(0, 0, Math.PI / 2, 'XYZ'),
  4: new THREE.Euler(0, 0, -Math.PI / 2, 'XYZ'),
  5: new THREE.Euler(Math.PI / 2, 0, 0, 'XYZ'),
  6: new THREE.Euler(Math.PI, 0, 0, 'XYZ'),
};

/**
 * Trả về quaternion xoay chính xác mặt `value` (1..6) hướng thẳng lên trên (+Y),
 * kết hợp thêm góc xoay ngang `yawRad` quanh trục Y thế giới cho tự nhiên.
 */
export function getDiceTargetQuaternion(
  value: DiceValue,
  yawRad = 0,
): THREE.Quaternion {
  const faceQuat = new THREE.Quaternion().setFromEuler(FACE_UP_EULERS[value]);
  const yawQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    yawRad,
  );
  return yawQuat.multiply(faceQuat);
}

/**
 * Kiểm tra toán học ánh xạ 6 mặt xúc xắc: vector pháp tuyến mặt `value` sau khi xoay
 * luôn trùng tuyệt đối với (0, +1, 0).
 */
export function verifyDiceFaceMapping(): boolean {
  const up = new THREE.Vector3(0, 1, 0);
  for (const spec of DICE_FACE_SPECS) {
    const q = getDiceTargetQuaternion(spec.value, 0.73);
    const n = new THREE.Vector3(...spec.normal).applyQuaternion(q);
    if (n.distanceTo(up) > 1e-5) {
      return false;
    }
  }
  return true;
}

interface DieRollState {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  finalQuat: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  wobbleAxis: THREE.Vector3;
  spinRadians: number;
  peakHeight: number;
}

function computeBounceOffset(t: number, peakHeight: number): number {
  if (t < 0.48) {
    const s = t / 0.48;
    // Tung lên từ trên cao và chạm mặt nỉ lần đầu tại t = 0.48
    return (1 - s) * (1.7 + peakHeight * 1.9 * s);
  }
  if (t < 0.76) {
    const s = (t - 0.48) / 0.28;
    return Math.sin(s * Math.PI) * 1.05;
  }
  if (t < 0.92) {
    const s = (t - 0.76) / 0.16;
    return Math.sin(s * Math.PI) * 0.3;
  }
  const s = (t - 0.92) / 0.08;
  return Math.sin(s * Math.PI) * 0.06;
}

export class DiceSystem {
  readonly group: THREE.Group;

  private readonly diceMeshes: [THREE.Group, THREE.Group];
  private readonly rollStates: [DieRollState | null, DieRollState | null] = [
    null,
    null,
  ];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  // Tái sử dụng Quaternion tạm để không cấp phát rác bộ nhớ (GC) mỗi khung hình
  private readonly tmpSpinQuat = new THREE.Quaternion();
  private readonly tmpWobbleQuat = new THREE.Quaternion();

  private diceCount: DiceCount = 2;
  private currentValues: [DiceValue, DiceValue] = [5, 2];
  private activeOnComplete: (() => void) | null = null;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'DiceSystemRoot';

    // Xúc xắc trắng kem bo tròn góc cực mạnh kiểu đồ chơi Nintendo
    const bodyGeo = new RoundedBoxGeometry(
      DICE_SIZE,
      DICE_SIZE,
      DICE_SIZE,
      5,
      0.16,
    );
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf6,
      roughness: 0.46,
      metalness: 0.0,
      envMapIntensity: 0.14,
    });
    // Chấm tròn to màu than đen sắc nét trên cả 6 mặt (giống ảnh mẫu, gắn nổi sạch + polygonOffset)
    const redPipMat = new THREE.MeshBasicMaterial({
      color: 0x262124,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const darkPipMat = new THREE.MeshBasicMaterial({
      color: 0x262124,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const unitPipGeo = new THREE.CircleGeometry(1, 24);

    this.geometries.push(bodyGeo, unitPipGeo);
    this.materials.push(bodyMat, redPipMat, darkPipMat);

    const die1 = this.buildDieMesh(
      'Die_1',
      bodyGeo,
      bodyMat,
      unitPipGeo,
      redPipMat,
      darkPipMat,
    );
    const die2 = this.buildDieMesh(
      'Die_2',
      bodyGeo,
      bodyMat,
      unitPipGeo,
      redPipMat,
      darkPipMat,
    );

    this.diceMeshes = [die1, die2];
    this.group.add(die1, die2);
    this.placeAtRest(false);
  }

  private buildDieMesh(
    name: string,
    bodyGeo: THREE.BufferGeometry,
    bodyMat: THREE.Material,
    unitPipGeo: THREE.BufferGeometry,
    redPipMat: THREE.Material,
    darkPipMat: THREE.Material,
  ): THREE.Group {
    const dieGroup = new THREE.Group();
    dieGroup.name = name;

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    dieGroup.add(body);

    const frontVec = new THREE.Vector3(0, 0, 1);

    for (const spec of DICE_FACE_SPECS) {
      const normal = new THREE.Vector3(...spec.normal);
      const uAxis = new THREE.Vector3(...spec.uAxis);
      const vAxis = new THREE.Vector3(...spec.vAxis);
      const alignQuat = new THREE.Quaternion().setFromUnitVectors(
        frontVec,
        normal,
      );
      const pipMat = spec.isRed ? redPipMat : darkPipMat;

      for (const [pu, pv] of spec.pips) {
        const pip = new THREE.Mesh(unitPipGeo, pipMat);
        // CircleGeometry nằm trên mặt phẳng XY hướng +Z, đặt cao hơn mặt xúc xắc +0.003 để không cắt bề mặt
        pip.scale.set(spec.pipRadius, spec.pipRadius, 1);
        pip.quaternion.copy(alignQuat);
        pip.position
          .copy(normal)
          .multiplyScalar(DICE_HALF + 0.003)
          .addScaledVector(uAxis, pu)
          .addScaledVector(vAxis, pv);
        dieGroup.add(pip);
      }
    }

    return dieGroup;
  }

  setDiceCount(count: DiceCount): void {
    this.diceCount = count;
    this.diceMeshes[1].visible = count === 2;
    if (!this.isRolling()) {
      this.placeAtRest(false);
    }
  }

  getDiceCount(): DiceCount {
    return this.diceCount;
  }

  isRolling(): boolean {
    return this.rollStates[0] !== null || this.rollStates[1] !== null;
  }

  private getRestPosition(index: 0 | 1, jitter = false): THREE.Vector3 {
    const restY = DICE_TRAY_CENTER.y + 0.016 + DICE_HALF;
    const jx = jitter ? (Math.random() - 0.5) * 0.34 : 0;
    const jz = jitter ? (Math.random() - 0.5) * 0.42 : 0;

    if (this.diceCount === 1) {
      return new THREE.Vector3(
        DICE_TRAY_CENTER.x + jx,
        restY,
        DICE_TRAY_CENTER.z + jz,
      );
    }

    const sideOffset = index === 0 ? -0.92 : 0.92;
    return new THREE.Vector3(
      DICE_TRAY_CENTER.x + sideOffset + jx,
      restY,
      DICE_TRAY_CENTER.z + jz,
    );
  }

  private placeAtRest(randomYaw: boolean): void {
    for (let i = 0; i < 2; i += 1) {
      const idx = i as 0 | 1;
      const die = this.diceMeshes[idx];
      die.visible = idx === 0 || this.diceCount === 2;
      die.position.copy(this.getRestPosition(idx, false));
      const yaw = randomYaw ? (Math.random() - 0.5) * 0.5 : idx === 0 ? -0.18 : 0.22;
      die.quaternion.copy(getDiceTargetQuaternion(this.currentValues[idx], yaw));
    }
  }

  /**
   * Tung 1 hoặc 2 viên xúc xắc với hiệu ứng xoay/nảy tự nhiên
   * và dừng chính xác đúng mặt theo mảng `targetValues` truyền vào.
   */
  roll(targetValues: readonly DiceValue[], onComplete?: () => void): void {
    const count: DiceCount = targetValues.length >= 2 && this.diceCount === 2 ? 2 : 1;
    this.diceCount = count;
    this.diceMeshes[0].visible = true;
    this.diceMeshes[1].visible = count === 2;
    this.activeOnComplete = onComplete ?? null;

    this.currentValues[0] = targetValues[0];
    if (count === 2 && targetValues[1] !== undefined) {
      this.currentValues[1] = targetValues[1];
    }

    this.rollStates[0] = null;
    this.rollStates[1] = null;

    for (let i = 0; i < count; i += 1) {
      const idx = i as 0 | 1;
      const targetVal = this.currentValues[idx];
      const endPos = this.getRestPosition(idx, true);
      const startPos = new THREE.Vector3(
        endPos.x + (idx === 0 ? -0.85 : 0.85),
        endPos.y,
        DICE_TRAY_CENTER.z + 1.15,
      );
      const yaw = (Math.random() - 0.5) * 0.65;
      const finalQuat = getDiceTargetQuaternion(targetVal, yaw);

      const spinAxis = new THREE.Vector3(
        (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.6),
        (Math.random() - 0.5) * 0.7,
        (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.6),
      ).normalize();

      const wobbleAxis = new THREE.Vector3(
        Math.random() - 0.5,
        0.15,
        Math.random() - 0.5,
      ).normalize();

      this.rollStates[idx] = {
        elapsed: 0,
        duration: 1.02 + idx * 0.12,
        startPos,
        endPos,
        finalQuat,
        spinAxis,
        wobbleAxis,
        spinRadians: (4.2 + Math.random() * 1.8) * Math.PI * 2,
        peakHeight: 1.25 + Math.random() * 0.35,
      };
    }
  }

  update(dt: number): void {
    let anyActive = false;
    let finishedNow = false;

    const spinQuat = this.tmpSpinQuat;
    const wobbleQuat = this.tmpWobbleQuat;

    for (let i = 0; i < 2; i += 1) {
      const state = this.rollStates[i];
      if (!state) {
        continue;
      }

      anyActive = true;
      state.elapsed += dt;
      const t = Math.min(1, state.elapsed / state.duration);
      const die = this.diceMeshes[i];

      // Di chuyển ngang vào điểm dừng trong khay
      const glideT = 1 - Math.pow(1 - t, 3);
      const x = THREE.MathUtils.lerp(state.startPos.x, state.endPos.x, glideT);
      const z = THREE.MathUtils.lerp(state.startPos.z, state.endPos.z, glideT);
      const y = state.endPos.y + computeBounceOffset(t, state.peakHeight);
      die.position.set(x, y, z);

      // Xoay tung tự nhiên và triệt tiêu góc lệch về đúng 0 tại t = 1 -> dừng chuẩn tuyệt đối
      const spinProgress = 1 - Math.pow(1 - t, 3.6);
      const remainingAngle = (1 - spinProgress) * state.spinRadians;
      spinQuat.setFromAxisAngle(state.spinAxis, remainingAngle);

      const wobbleAngle =
        Math.sin(t * Math.PI * 6) * Math.pow(1 - t, 2) * 0.28;
      wobbleQuat.setFromAxisAngle(state.wobbleAxis, wobbleAngle);

      die.quaternion
        .copy(spinQuat)
        .multiply(wobbleQuat)
        .multiply(state.finalQuat);

      if (t >= 1) {
        die.position.copy(state.endPos);
        die.quaternion.copy(state.finalQuat);
        this.rollStates[i] = null;
        finishedNow = true;
      }
    }

    if (finishedNow && !this.isRolling() && anyActive) {
      const cb = this.activeOnComplete;
      this.activeOnComplete = null;
      cb?.();
    }
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
