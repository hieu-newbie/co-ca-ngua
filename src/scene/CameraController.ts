import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraViewMode } from '../types';

interface CameraTransition {
  elapsed: number;
  duration: number;
  fromRadius: number;
  toRadius: number;
  fromPhi: number;
  toPhi: number;
  fromTheta: number;
  toTheta: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

const PAN_LIMIT = 4.2;

function lerpShortestAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return a + diff * t;
}

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private viewMode: CameraViewMode = '3d';
  private transition: CameraTransition | null = null;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private readonly tmpOffset = new THREE.Vector3();
  private readonly tmpSpherical = new THREE.Spherical();
  private readonly handleControlStart: () => void;

  constructor(domElement: HTMLElement, width: number, height: number) {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);

    // Khóa chặt near = 1.0, far = 150 để tăng độ chính xác Depth Buffer tối đa, diệt Z-fighting
    this.camera = new THREE.PerspectiveCamera(
      44,
      this.viewportWidth / this.viewportHeight,
      1.0,
      150,
    );

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.65;

    // Giới hạn góc cực để KHÔNG BAO GIỜ lật xuống dưới gầm bàn gỗ
    this.controls.minPolarAngle = 0.035;
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.minDistance = 9.5;
    this.controls.maxDistance = 64;

    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    this.handleControlStart = () => {
      this.transition = null;
    };
    this.controls.addEventListener('start', this.handleControlStart);

    this.applyPresetImmediately('3d');
  }

  private computePresetPose(mode: CameraViewMode): {
    position: THREE.Vector3;
    target: THREE.Vector3;
    maxDistance: number;
  } {
    const aspect = this.viewportWidth / this.viewportHeight;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;
    const isPortrait = aspect < 0.85;
    const isShortLandscapePhone = !isPortrait && this.viewportHeight < 500;

    // Căn chỉnh target dịch về +Z để nâng trọn bàn cờ VÀ khay xúc xắc nằm hoàn toàn phía trên thanh HUD đáy
    const neededHalfWidth = isPortrait ? 9.8 : 10.9;
    const neededHalfHeight = isPortrait
      ? 14.2
      : isShortLandscapePhone
        ? 16.4
        : 15.6;

    const distForWidth = neededHalfWidth / tanHalfH;
    const distForHeight = neededHalfHeight / tanHalfV;
    const baseDist = Math.max(distForWidth, distForHeight);

    const targetZ = isPortrait ? 2.0 : isShortLandscapePhone ? 2.85 : 2.55;
    const target = new THREE.Vector3(0, 0, targetZ);

    if (mode === '2d') {
      const dist2d = Math.max(27.5, baseDist * 1.08);
      const position = new THREE.Vector3(0, dist2d, targetZ + 0.9);
      return {
        position,
        target,
        maxDistance: Math.max(54, dist2d * 1.45),
      };
    }

    // Góc nhìn 3D mặc định có độ cao nghiêng ~43° so với mặt bàn (polar = 47°) và xoay chéo nhẹ 4.5° (0°–6°):
    // lộ rõ độ dày thân bàn cờ, gạch nổi 0.12 và dáng đứng 4 chân của các chú ngựa
    const dist3d = Math.max(24.5, baseDist * (isPortrait ? 0.98 : 0.92));
    const polar = isPortrait
      ? THREE.MathUtils.degToRad(45)
      : THREE.MathUtils.degToRad(47.5);
    const theta = THREE.MathUtils.degToRad(4.5);
    const horizDist = Math.sin(polar) * dist3d;
    const y = Math.cos(polar) * dist3d;
    const x = Math.sin(theta) * horizDist;
    const zOffset = Math.cos(theta) * horizDist;
    const position = new THREE.Vector3(x, y, targetZ + zOffset);

    return {
      position,
      target,
      maxDistance: Math.max(54, dist3d * 1.5),
    };
  }

  private applyPresetImmediately(mode: CameraViewMode): void {
    this.viewMode = mode;
    const { position, target, maxDistance } = this.computePresetPose(mode);
    this.controls.maxDistance = maxDistance;
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.controls.update();
  }

  /**
   * Trượt camera mượt theo quỹ đạo cầu (spherical lerp + easeInOutCubic) khi đổi 3D <-> 2D.
   */
  setViewMode(mode: CameraViewMode, animate = true): void {
    this.viewMode = mode;
    const { position, target, maxDistance } = this.computePresetPose(mode);
    this.controls.maxDistance = maxDistance;

    if (!animate) {
      this.transition = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }

    const fromSpherical = new THREE.Spherical().setFromVector3(
      this.camera.position.clone().sub(this.controls.target),
    );
    const toSpherical = new THREE.Spherical().setFromVector3(
      position.clone().sub(target),
    );

    this.transition = {
      elapsed: 0,
      duration: 0.65,
      fromRadius: fromSpherical.radius,
      toRadius: toSpherical.radius,
      fromPhi: fromSpherical.phi,
      toPhi: toSpherical.phi,
      fromTheta: fromSpherical.theta,
      toTheta: toSpherical.theta,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
    };
  }

  getViewMode(): CameraViewMode {
    return this.viewMode;
  }

  resize(width: number, height: number): void {
    const prevAspect = this.viewportWidth / this.viewportHeight;
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    const nextAspect = this.viewportWidth / this.viewportHeight;

    this.camera.aspect = nextAspect;
    this.camera.updateProjectionMatrix();

    if ((prevAspect < 0.85) !== (nextAspect < 0.85)) {
      this.setViewMode(this.viewMode, false);
    } else {
      const { maxDistance } = this.computePresetPose(this.viewMode);
      this.controls.maxDistance = maxDistance;
    }
  }

  update(dt: number): void {
    if (this.transition) {
      this.transition.elapsed += dt;
      const t = Math.min(1, this.transition.elapsed / this.transition.duration);
      const ease =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.controls.target.lerpVectors(
        this.transition.fromTarget,
        this.transition.toTarget,
        ease,
      );

      this.tmpSpherical.set(
        THREE.MathUtils.lerp(this.transition.fromRadius, this.transition.toRadius, ease),
        THREE.MathUtils.lerp(this.transition.fromPhi, this.transition.toPhi, ease),
        lerpShortestAngle(this.transition.fromTheta, this.transition.toTheta, ease),
      );
      this.tmpOffset.setFromSpherical(this.tmpSpherical);
      this.camera.position.copy(this.controls.target).add(this.tmpOffset);

      if (t >= 1) {
        this.transition = null;
      }
    }

    this.controls.update();

    this.controls.target.y = 0;
    this.controls.target.x = THREE.MathUtils.clamp(
      this.controls.target.x,
      -PAN_LIMIT,
      PAN_LIMIT,
    );
    this.controls.target.z = THREE.MathUtils.clamp(
      this.controls.target.z,
      -PAN_LIMIT + 0.8,
      PAN_LIMIT + 1.8,
    );
  }

  dispose(): void {
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.dispose();
  }
}
