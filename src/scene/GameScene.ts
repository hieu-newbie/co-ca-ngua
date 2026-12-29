import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraViewMode,
  DiceCount,
  DiceValue,
  MovePreviewMarker,
  MoveStep,
  PieceState,
  Vec3,
} from '../types';
import {
  getLocationCoord,
  getPieceFacingYaw,
  getPieceWorldPosition,
} from './boardCoords';
import { CameraController } from './CameraController';
import { createBoardScene, type BoardBuildResult } from './createBoard';
import { DiceSystem } from './createDice';
import { HorsePieceActor, createSharedHorseAssets } from './createHorse';
import { createMovePreviewTexture } from './textures';

export interface GameSceneCallbacks {
  onPieceSelect?: (pieceId: string) => void;
  onPreviewSelect?: (moveId: string) => void;
}

interface PooledPreviewSlot {
  readonly group: THREE.Group;
  readonly ringMesh: THREE.Mesh;
  readonly beaconMesh: THREE.Mesh;
  baseY: number;
  phaseOffset: number;
  active: boolean;
}

const PREVIEW_POOL_SIZE = 8;

export class GameScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;
  private readonly cameraController: CameraController;
  private readonly board: BoardBuildResult;
  private readonly diceSystem: DiceSystem;
  private readonly sharedHorseAssets: ReturnType<typeof createSharedHorseAssets>;
  private readonly horseActors = new Map<string, HorsePieceActor>();
  private readonly previewRoot = new THREE.Group();
  private readonly previewPool: PooledPreviewSlot[] = [];
  private readonly previewPlaneGeo: THREE.PlaneGeometry;
  private readonly previewBeaconGeo: THREE.OctahedronGeometry;
  private readonly previewSafeTex: THREE.CanvasTexture;
  private readonly previewCaptureTex: THREE.CanvasTexture;
  private readonly previewSafePlaneMat: THREE.MeshBasicMaterial;
  private readonly previewCapturePlaneMat: THREE.MeshBasicMaterial;
  private readonly previewSafeBeaconMat: THREE.MeshLambertMaterial;
  private readonly previewCaptureBeaconMat: THREE.MeshLambertMaterial;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly clock = new THREE.Clock();
  private readonly callbacks: GameSceneCallbacks;

  private animationFrameId: number | null = null;
  private hoveredPieceId: string | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private isTabHidden = false;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialPieces: readonly PieceState[],
    callbacks: GameSceneCallbacks = {},
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    // Nền gỗ sồi vàng mật ong đậm ấm (#c99c68), đẩy fog ra xa (78..175) để xóa sạch cảm giác mù trắng trên bàn cờ!
    this.scene.background = new THREE.Color('#c99c68');
    this.scene.fog = new THREE.Fog('#c99c68', 78, 175);

    // Tối ưu FPS trên cả máy tính và điện thoại (giới hạn pixelRatio <= 2, alpha: false)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    // Ánh sáng môi trường PMREM cường độ thấp (0.22): chỉ phản chiếu nhẹ lên nẹp đồng & ngôi sao;
    // toàn bộ bàn gỗ và mặt bàn cờ dùng MeshLambertMaterial nên hoàn toàn miễn nhiễm chói lóa envMap.
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.22;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Hệ thống ánh sáng cố định tạo bóng đổ mềm rõ nét, không chói lóa
    this.setupLighting();

    // Camera + OrbitControls (near = 1.0, far = 150)
    this.cameraController = new CameraController(
      this.renderer.domElement,
      width,
      height,
    );

    // Bàn cờ 3D + mặt bàn gỗ + khay xúc xắc
    this.board = createBoardScene();
    this.scene.add(this.board.group);

    // Xúc xắc 3D (2 viên, có thể ẩn/hiện viên thứ 2)
    this.diceSystem = new DiceSystem();
    this.scene.add(this.diceSystem.group);

    // Hồ chứa tái sử dụng (Object Pool) cho các ô đích dự kiến: KHÔNG tạo/xóa mesh khi chọn quân
    this.previewRoot.name = 'MovePreviewMarkers';
    this.scene.add(this.previewRoot);

    this.previewPlaneGeo = new THREE.PlaneGeometry(0.96, 0.96);
    this.previewPlaneGeo.rotateX(-Math.PI / 2);
    this.previewBeaconGeo = new THREE.OctahedronGeometry(0.15, 0);

    this.previewSafeTex = createMovePreviewTexture(false);
    this.previewCaptureTex = createMovePreviewTexture(true);

    this.previewSafePlaneMat = new THREE.MeshBasicMaterial({
      map: this.previewSafeTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.previewCapturePlaneMat = new THREE.MeshBasicMaterial({
      map: this.previewCaptureTex,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // MeshLambertMaterial cho beacon -> không có specular glare
    this.previewSafeBeaconMat = new THREE.MeshLambertMaterial({
      color: 0x2eb67d,
      emissive: 0x126644,
      emissiveIntensity: 0.2,
    });
    this.previewCaptureBeaconMat = new THREE.MeshLambertMaterial({
      color: 0xe05245,
      emissive: 0x8f2018,
      emissiveIntensity: 0.24,
    });

    for (let i = 0; i < PREVIEW_POOL_SIZE; i += 1) {
      const group = new THREE.Group();
      group.visible = false;

      const ringMesh = new THREE.Mesh(
        this.previewPlaneGeo,
        this.previewSafePlaneMat,
      );
      const beaconMesh = new THREE.Mesh(
        this.previewBeaconGeo,
        this.previewSafeBeaconMat,
      );
      beaconMesh.scale.set(0.85, 1.25, 0.85);

      group.add(ringMesh, beaconMesh);
      this.previewRoot.add(group);
      this.previewPool.push({
        group,
        ringMesh,
        beaconMesh,
        baseY: 0.42,
        phaseOffset: i * 0.85,
        active: false,
      });
    }

    // Quân ngựa 3D chia sẻ hình học & vật liệu
    this.sharedHorseAssets = createSharedHorseAssets();
    this.resetPieces(initialPieces);

    // Đăng ký sự kiện tương tác chạm/click chọn quân & ô đích
    this.bindEvents();

    // Khởi chạy duy nhất 1 vòng lặp render
    this.clock.start();
    this.tick();
  }

  private setupLighting(): void {
    // Hạ mạnh ánh sáng tản đều (HemisphereLight 0.55, AmbientLight 0.14) để triệt tiêu cảm giác mù trắng, tạo độ sâu nổi khối!
    const hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x8c6d4f, 0.55);
    hemiLight.position.set(0, 24, 0);
    this.scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff4e0, 0.14);
    this.scene.add(ambientLight);

    // Đèn mặt trời chính cường độ 2.0 màu nắng ấm (#fff1d6) chiếu xiên [-10, 14, 9] đổ bóng mềm rõ rệt về góc dưới-phải
    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    sunLight.position.set(-10, 14, 9);
    sunLight.castShadow = true;

    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 3;
    sunLight.shadow.camera.far = 48;
    const shadowBound = 14.5;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.radius = 4;
    this.scene.add(sunLight);
  }

  /**
   * Tạo mới danh sách quân ngựa trên bàn cờ theo cấu hình số người chơi (2, 3 hoặc 4 đội).
   */
  resetPieces(pieces: readonly PieceState[]): void {
    this.hoveredPieceId = null;
    for (const actor of this.horseActors.values()) {
      this.scene.remove(actor.root);
      actor.dispose();
    }
    this.horseActors.clear();

    for (const piece of pieces) {
      const actor = new HorsePieceActor(
        piece.id,
        piece.color,
        piece.pieceIndex,
        this.sharedHorseAssets,
      );
      this.horseActors.set(piece.id, actor);
      this.scene.add(actor.root);
    }

    this.syncPiecesImmediate(pieces);
  }

  /**
   * Đồng bộ vị trí toàn bộ quân ngựa từ state logic sang tọa độ 3D.
   */
  syncPiecesImmediate(pieces: readonly PieceState[]): void {
    const occupancy = new Map<string, PieceState[]>();

    for (const piece of pieces) {
      const key =
        piece.location.zone === 'track'
          ? `track:${piece.location.trackIndex}`
          : piece.location.zone === 'home'
            ? `home:${piece.color}:${piece.location.step}`
            : `stable:${piece.color}:${piece.location.slotIndex}`;
      const list = occupancy.get(key) ?? [];
      list.push(piece);
      occupancy.set(key, list);
    }

    for (const group of occupancy.values()) {
      group.forEach((piece, idx) => {
        const actor = this.horseActors.get(piece.id);
        if (!actor) {
          return;
        }
        const pos = getPieceWorldPosition(
          piece.color,
          piece.location,
          idx,
          group.length,
        );
        const yaw = getPieceFacingYaw(piece.color, piece.location);
        actor.setImmediateTransform(pos, yaw);
      });
    }
  }

  setHighlightState(
    selectableIds: ReadonlySet<string>,
    selectedPieceId: string | null,
  ): void {
    for (const [id, actor] of this.horseActors) {
      actor.setSelectable(selectableIds.has(id));
      actor.setSelected(id === selectedPieceId);
    }
  }

  /**
   * Hiển thị các ô đích dự kiến bằng pool cố định (tái sử dụng mesh, chỉ đổi vị trí & hiển thị,
   * tuyệt đối không tạo/xóa mesh liên tục gây giật khung hình).
   */
  setMovePreviews(markers: readonly MovePreviewMarker[]): void {
    for (let i = 0; i < this.previewPool.length; i += 1) {
      const slot = this.previewPool[i];
      const marker = markers[i];
      if (!marker) {
        slot.active = false;
        slot.group.visible = false;
        slot.group.userData = {};
        slot.ringMesh.userData = {};
        slot.beaconMesh.userData = {};
        continue;
      }

      const coord = getLocationCoord(marker.color, marker.location);
      // Tách rõ ràng -0.016 dưới chân quân (+0.017 trên mặt ô đường đi -> ZERO Z-fighting)
      slot.group.position.set(coord.x, coord.y - 0.016, coord.z);
      slot.group.userData = { previewMoveId: marker.moveId };
      slot.ringMesh.userData = { previewMoveId: marker.moveId };
      slot.beaconMesh.userData = { previewMoveId: marker.moveId };

      slot.ringMesh.material = marker.isCapture
        ? this.previewCapturePlaneMat
        : this.previewSafePlaneMat;
      slot.beaconMesh.material = marker.isCapture
        ? this.previewCaptureBeaconMat
        : this.previewSafeBeaconMat;

      slot.baseY = marker.isCapture ? 1.48 : 0.42;
      slot.beaconMesh.position.y = slot.baseY;
      slot.phaseOffset = i * 0.9;
      slot.active = true;
      slot.group.visible = true;
    }
  }

  animatePieceMove(
    pieceId: string,
    steps: readonly MoveStep[],
    onStepLand?: (step: MoveStep, stepIndex: number) => void,
    onComplete?: () => void,
  ): void {
    const actor = this.horseActors.get(pieceId);
    if (!actor) {
      onComplete?.();
      return;
    }
    actor.animateHopPath(steps, onStepLand, onComplete);
  }

  animateCapturedReturn(
    pieceId: string,
    stablePos: Vec3,
    stableYaw: number,
    onComplete?: () => void,
  ): void {
    const actor = this.horseActors.get(pieceId);
    if (!actor) {
      onComplete?.();
      return;
    }
    actor.animateCapturedReturn(stablePos, stableYaw, onComplete);
  }

  isAnyPieceAnimating(): boolean {
    for (const actor of this.horseActors.values()) {
      if (actor.isAnimating()) {
        return true;
      }
    }
    return false;
  }

  setDiceCount(count: DiceCount): void {
    this.diceSystem.setDiceCount(count);
  }

  rollDice(values: readonly DiceValue[], onComplete?: () => void): void {
    this.diceSystem.roll(values, onComplete);
  }

  isDiceRolling(): boolean {
    return this.diceSystem.isRolling();
  }

  setCameraViewMode(mode: CameraViewMode): void {
    this.cameraController.setViewMode(mode, true);
  }

  setIndexLabelsVisible(visible: boolean): void {
    this.board.setIndexLabelsVisible(visible);
  }

  private pickInteractiveAtClientPoint(
    clientX: number,
    clientY: number,
  ): { pieceId: string | null; previewMoveId: string | null } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { pieceId: null, previewMoveId: null };
    }
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.cameraController.camera);

    // Ưu tiên kiểm tra các ô đích dự kiến đang hiện trước (để bấm thẳng vào ô có địch sẽ đá ngay)
    const activePreviewGroups = this.previewPool
      .filter((slot) => slot.active && slot.group.visible)
      .map((slot) => slot.group);
    if (activePreviewGroups.length > 0) {
      const previewHits = this.raycaster.intersectObjects(
        activePreviewGroups,
        true,
      );
      for (const hit of previewHits) {
        const moveId = hit.object.userData?.previewMoveId;
        if (typeof moveId === 'string') {
          return { pieceId: null, previewMoveId: moveId };
        }
      }
    }

    const roots = Array.from(this.horseActors.values()).map((a) => a.root);
    const pieceHits = this.raycaster.intersectObjects(roots, true);
    for (const hit of pieceHits) {
      const pieceId = hit.object.userData?.pieceId;
      if (typeof pieceId === 'string') {
        return { pieceId, previewMoveId: null };
      }
    }

    return { pieceId: null, previewMoveId: null };
  }

  private readonly onPointerDown = (ev: PointerEvent): void => {
    this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
  };

  private readonly onPointerMove = (ev: PointerEvent): void => {
    if (ev.pointerType !== 'mouse') {
      return;
    }
    const { pieceId, previewMoveId } = this.pickInteractiveAtClientPoint(
      ev.clientX,
      ev.clientY,
    );
    if (pieceId !== this.hoveredPieceId) {
      if (this.hoveredPieceId) {
        this.horseActors.get(this.hoveredPieceId)?.setHovered(false);
      }
      this.hoveredPieceId = pieceId;
      if (pieceId) {
        this.horseActors.get(pieceId)?.setHovered(true);
      }
    }
    this.renderer.domElement.style.cursor =
      previewMoveId || pieceId ? 'pointer' : 'grab';
  };

  private readonly onPointerUp = (ev: PointerEvent): void => {
    if (!this.pointerDownPos) {
      return;
    }
    const dx = ev.clientX - this.pointerDownPos.x;
    const dy = ev.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;

    if (Math.hypot(dx, dy) > 8) {
      return;
    }

    const { pieceId, previewMoveId } = this.pickInteractiveAtClientPoint(
      ev.clientX,
      ev.clientY,
    );
    if (previewMoveId) {
      this.callbacks.onPreviewSelect?.(previewMoveId);
    } else if (pieceId) {
      this.callbacks.onPieceSelect?.(pieceId);
    }
  };

  private readonly onResize = (): void => {
    if (this.disposed) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.cameraController.resize(width, height);
  };

  /**
   * Tạm dừng vòng lặp render WebGL khi người dùng ẩn tab / khóa màn hình điện thoại
   * để tránh nóng máy và tiết kiệm pin tối đa.
   */
  private readonly onVisibilityChange = (): void => {
    if (this.disposed) {
      return;
    }
    this.isTabHidden = document.hidden;
    if (this.isTabHidden) {
      if (this.animationFrameId !== null) {
        window.cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
    } else if (this.animationFrameId === null) {
      this.clock.getDelta();
      this.tick();
    }
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly tick = (): void => {
    if (this.disposed || this.isTabHidden) {
      this.animationFrameId = null;
      return;
    }
    this.animationFrameId = window.requestAnimationFrame(this.tick);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.cameraController.update(dt);
    this.board.update(elapsed);
    this.diceSystem.update(dt);
    for (const actor of this.horseActors.values()) {
      actor.update(dt, elapsed);
    }

    // Nhịp thở nhẹ + xoay chậm các ô đích dự kiến đang hiển thị
    for (const slot of this.previewPool) {
      if (!slot.active) {
        continue;
      }
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + slot.phaseOffset);
      const ringScale = 0.94 + wave * 0.1;
      slot.ringMesh.scale.set(ringScale, 1, ringScale);
      slot.beaconMesh.position.y =
        slot.baseY + Math.sin(elapsed * 4.0 + slot.phaseOffset) * 0.09;
      slot.beaconMesh.rotation.y = elapsed * 1.9 + slot.phaseOffset;
    }

    this.renderer.render(this.scene, this.cameraController.camera);
  };

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    if (this.animationFrameId !== null) {
      window.cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.cameraController.dispose();
    this.board.dispose();
    this.diceSystem.dispose();
    for (const actor of this.horseActors.values()) {
      actor.dispose();
    }
    this.horseActors.clear();
    this.sharedHorseAssets.dispose();

    this.previewPlaneGeo.dispose();
    this.previewBeaconGeo.dispose();
    this.previewSafeTex.dispose();
    this.previewCaptureTex.dispose();
    this.previewSafePlaneMat.dispose();
    this.previewCapturePlaneMat.dispose();
    this.previewSafeBeaconMat.dispose();
    this.previewCaptureBeaconMat.dispose();

    this.scene.environment = null;
    this.envRenderTarget.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
