import type {
  GridPoint,
  LegalMove,
  MoveStep,
  PieceLocation,
  PlayerBoardConfig,
  PlayerColor,
  TileCoord,
  Vec3,
} from '../types';

/**
 * Hệ quy chiếu bàn cờ Cờ Cá Ngựa Việt Nam chuẩn 15x15 ô:
 * - Tâm bàn cờ đặt tại (0, 0, 0).
 * - Trục +X hướng Đông (phải), -X hướng Tây (trái).
 * - Trục +Z hướng Nam (dưới / phía người xem), -Z hướng Bắc (trên).
 * - Trục +Y hướng lên trời.
 * - Đường đi vòng ngoài gồm đúng 56 ô (chỉ số 0..55), chạy ngược chiều kim đồng hồ.
 * - Mỗi màu có 4 vị trí chuồng chờ (slot 0..3) và 6 bậc thang về đích (step 1..6).
 */
export const GRID_SIZE = 15;
export const GRID_HALF = 7;
export const CELL_SIZE = 1.0;

export const TRACK_LENGTH = 56;
export const HOME_STAIR_COUNT = 6;
export const STABLE_SLOTS_PER_PLAYER = 4;

export const BOARD_SIZE = GRID_SIZE * CELL_SIZE;
export const BOARD_FRAME_THICKNESS = 0.92;
export const BOARD_OUTER_SIZE = BOARD_SIZE + BOARD_FRAME_THICKNESS * 2;
export const BOARD_THICKNESS = 0.54;

export const TABLE_TOP_Y = -BOARD_THICKNESS;
export const BOARD_SURFACE_Y = 0.0;

/**
 * Hệ phân tầng cao độ Y tách biệt rõ ràng giữa mọi lớp phẳng để triệt tiêu 100% Z-fighting:
 * - Mặt rãnh khe gạch (#d6c7b0):      y =  0.000
 * - Đỉnh 56 viên gạch nổi dày (0.12): y =  0.120
 * - Vòng sáng / Preview / Số ô:       y =  0.137 (+0.017 trên mặt gạch, kèm polygonOffset -2)
 * - Chân quân ngựa trên đường:        y =  0.152 (+0.015 trên vòng sáng)
 * - Đáy 4 hốc tròn lõm trong chuồng:  y = -0.025 (lõm sâu 0.085 dưới mặt chuồng +0.060!)
 * - Vòng sáng bên trong hốc lõm:      y = -0.008 (+0.017 trên đáy hốc)
 * - Chân quân ngựa trong hốc chuồng:  y = +0.007 (+0.015 trên vòng sáng)
 */
export const TRACK_TILE_SURFACE_Y = 0.12;
export const TRACK_HIGHLIGHT_Y = 0.137;
export const TRACK_TILE_TOP_Y = 0.152;

export const STABLE_YARD_SURFACE_Y = 0.06;
export const STABLE_PAD_SURFACE_Y = -0.025;
export const STABLE_PAD_TOP_Y = 0.007;

export const HOME_STAIR_BASE_Y = 0.105;
export const HOME_STAIR_STEP_RISE = 0.055;
export const HOME_STAIR_PIECE_OFFSET = 0.032;
export const CENTER_CROWN_TOP_Y =
  HOME_STAIR_BASE_Y + (HOME_STAIR_COUNT + 1) * HOME_STAIR_STEP_RISE;

export const DICE_TRAY_CENTER: Vec3 = {
  x: 0,
  y: TABLE_TOP_Y + 0.14,
  z: BOARD_OUTER_SIZE / 2 + 1.15,
};
export const DICE_TRAY_INNER_WIDTH = 4.3;
export const DICE_TRAY_INNER_DEPTH = 1.88;

export const PLAYER_BOARD_CONFIG: Record<PlayerColor, PlayerBoardConfig> = {
  red: {
    color: 'red',
    startIndex: 0,
    homeEntryIndex: 55,
    cornerSignX: 1,
    cornerSignZ: 1,
    homeAxis: 'z',
    homeSign: 1,
    palette: {
      labelVi: 'Đỏ',
      shortVi: 'Đỏ',
      primaryHex: 0xd92d27,
      darkHex: 0x7d1718,
      lightHex: 0xffcec6,
      cssHex: '#e63b32',
      cssLight: '#ffb3ab',
      cssRing: '#f2584e',
    },
  },
  blue: {
    color: 'blue',
    startIndex: 14,
    homeEntryIndex: 13,
    cornerSignX: 1,
    cornerSignZ: -1,
    homeAxis: 'x',
    homeSign: 1,
    palette: {
      labelVi: 'Xanh dương',
      shortVi: 'X.Dương',
      primaryHex: 0x1968db,
      darkHex: 0x103573,
      lightHex: 0xd2eaff,
      cssHex: '#2579eb',
      cssLight: '#9fd2ff',
      cssRing: '#4295f7',
    },
  },
  yellow: {
    color: 'yellow',
    startIndex: 28,
    homeEntryIndex: 27,
    cornerSignX: -1,
    cornerSignZ: -1,
    homeAxis: 'z',
    homeSign: -1,
    palette: {
      labelVi: 'Vàng',
      shortVi: 'Vàng',
      primaryHex: 0xe69500,
      darkHex: 0x82440c,
      lightHex: 0xfff0c2,
      cssHex: '#f0a800',
      cssLight: '#ffe994',
      cssRing: '#ffc426',
    },
  },
  green: {
    color: 'green',
    startIndex: 42,
    homeEntryIndex: 41,
    cornerSignX: -1,
    cornerSignZ: 1,
    homeAxis: 'x',
    homeSign: -1,
    palette: {
      labelVi: 'Xanh lá',
      shortVi: 'X.Lá',
      primaryHex: 0x189643,
      darkHex: 0x114d26,
      lightHex: 0xcff7dc,
      cssHex: '#24ad52',
      cssLight: '#9ceab3',
      cssRing: '#3ac96a',
    },
  },
};

export function gridToWorldXZ(gx: number, gz: number): { x: number; z: number } {
  return {
    x: gx * CELL_SIZE,
    z: gz * CELL_SIZE,
  };
}

function makeTileCoord(gx: number, gz: number, y: number): TileCoord {
  const { x, z } = gridToWorldXZ(gx, gz);
  return { gx, gz, x, y, z };
}

/**
 * 14 ô gốc cho góc phần tư đầu tiên (xuất phát Đỏ -> cửa chuồng Xanh dương).
 * Xoay 90° ngược chiều kim đồng hồ bằng phép biến đổi (gx, gz) -> (gz, -gx)
 * để sinh đủ 4 góc phần tư = 56 ô liên tiếp với khoảng cách giữa 2 ô kề nhau luôn đúng bằng 1.
 */
const BASE_QUADRANT_TRACK: readonly GridPoint[] = [
  { gx: 1, gz: 7 }, // 0: Ô xuất quân Đỏ
  { gx: 1, gz: 6 }, // 1
  { gx: 1, gz: 5 }, // 2
  { gx: 1, gz: 4 }, // 3
  { gx: 1, gz: 3 }, // 4
  { gx: 1, gz: 2 }, // 5
  { gx: 1, gz: 1 }, // 6: Góc trong Đông Nam
  { gx: 2, gz: 1 }, // 7
  { gx: 3, gz: 1 }, // 8
  { gx: 4, gz: 1 }, // 9
  { gx: 5, gz: 1 }, // 10
  { gx: 6, gz: 1 }, // 11
  { gx: 7, gz: 1 }, // 12
  { gx: 7, gz: 0 }, // 13: Cửa về đích Xanh dương
];

function rotatePointCCW(point: GridPoint, quarterTurns: number): GridPoint {
  let { gx, gz } = point;
  const turns = ((quarterTurns % 4) + 4) % 4;
  for (let i = 0; i < turns; i += 1) {
    const nextX = gz;
    const nextZ = -gx;
    gx = nextX;
    gz = nextZ;
  }
  return { gx, gz };
}

export const TRACK_COORDS: readonly TileCoord[] = Array.from(
  { length: 4 },
  (_, quadrant) =>
    BASE_QUADRANT_TRACK.map((pt) => {
      const rotated = rotatePointCCW(pt, quadrant);
      return makeTileCoord(rotated.gx, rotated.gz, TRACK_TILE_TOP_Y);
    }),
).flat();

/**
 * 4 vị trí bệ đứng quân ngựa trong mỗi chuồng góc 6x6 (tâm ở ±4.5, ±4.5).
 */
const STABLE_SLOT_OFFSETS: readonly GridPoint[] = [
  { gx: -1.35, gz: -1.35 },
  { gx: 1.35, gz: -1.35 },
  { gx: -1.35, gz: 1.35 },
  { gx: 1.35, gz: 1.35 },
];

export const STABLE_COORDS: Record<PlayerColor, readonly TileCoord[]> = {
  red: buildStableCoords('red'),
  blue: buildStableCoords('blue'),
  yellow: buildStableCoords('yellow'),
  green: buildStableCoords('green'),
};

function buildStableCoords(color: PlayerColor): readonly TileCoord[] {
  const cfg = PLAYER_BOARD_CONFIG[color];
  const centerX = cfg.cornerSignX * 4.5;
  const centerZ = cfg.cornerSignZ * 4.5;
  return STABLE_SLOT_OFFSETS.map((offset) =>
    makeTileCoord(centerX + offset.gx, centerZ + offset.gz, STABLE_PAD_TOP_Y),
  );
}

/**
 * 4 dãy bậc thang về đích, mỗi dãy gồm 6 bậc đánh số 1 -> 6 (chỉ số mảng 0 -> 5).
 * Bậc 1 nằm sát cửa vào vòng ngoài (±6), bậc 6 sát vương miện trung tâm (±1).
 */
export const HOME_STAIR_COORDS: Record<PlayerColor, readonly TileCoord[]> = {
  red: buildHomeStairCoords('red'),
  blue: buildHomeStairCoords('blue'),
  yellow: buildHomeStairCoords('yellow'),
  green: buildHomeStairCoords('green'),
};

function buildHomeStairCoords(color: PlayerColor): readonly TileCoord[] {
  const cfg = PLAYER_BOARD_CONFIG[color];
  return Array.from({ length: HOME_STAIR_COUNT }, (_, idx) => {
    const step = idx + 1; // 1..6
    const distanceFromCenter = HOME_STAIR_COUNT + 1 - step; // 6..1
    const gx = cfg.homeAxis === 'x' ? cfg.homeSign * distanceFromCenter : 0;
    const gz = cfg.homeAxis === 'z' ? cfg.homeSign * distanceFromCenter : 0;
    const stairSurfaceY = HOME_STAIR_BASE_Y + step * HOME_STAIR_STEP_RISE;
    // Tọa độ y trả về là cao độ an toàn cho chân quân cờ (cao hơn mặt bậc + decal số)
    return makeTileCoord(gx, gz, stairSurfaceY + HOME_STAIR_PIECE_OFFSET);
  });
}

export function normalizeTrackIndex(index: number): number {
  return ((index % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

export function getTrackCoord(trackIndex: number): TileCoord {
  return TRACK_COORDS[normalizeTrackIndex(trackIndex)];
}

export function getStableCoord(color: PlayerColor, slotIndex: number): TileCoord {
  const clamped = Math.max(0, Math.min(STABLE_SLOTS_PER_PLAYER - 1, slotIndex));
  return STABLE_COORDS[color][clamped];
}

export function getHomeStairCoord(color: PlayerColor, step: number): TileCoord {
  const clamped = Math.max(1, Math.min(HOME_STAIR_COUNT, step));
  return HOME_STAIR_COORDS[color][clamped - 1];
}

export function getLocationCoord(
  color: PlayerColor,
  location: PieceLocation,
): TileCoord {
  switch (location.zone) {
    case 'stable':
      return getStableCoord(color, location.slotIndex);
    case 'track':
      return getTrackCoord(location.trackIndex);
    case 'home':
      return getHomeStairCoord(color, location.step);
  }
}

/**
 * Độ lệch nhỏ (x, z) giúp các quân không đè lên nhau nếu cùng đứng tạm trên 1 ô.
 */
export function getStackOffset(
  stackIndex: number,
  stackTotal: number,
): { dx: number; dz: number } {
  if (stackTotal <= 1) {
    return { dx: 0, dz: 0 };
  }
  const radius = stackTotal === 2 ? 0.2 : 0.23;
  const angle = (stackIndex / stackTotal) * Math.PI * 2 + Math.PI / 4;
  return {
    dx: Math.cos(angle) * radius,
    dz: Math.sin(angle) * radius,
  };
}

export function getPieceWorldPosition(
  color: PlayerColor,
  location: PieceLocation,
  stackIndex = 0,
  stackTotal = 1,
): Vec3 {
  const tile = getLocationCoord(color, location);
  const { dx, dz } = getStackOffset(stackIndex, stackTotal);
  return {
    x: tile.x + dx,
    y: tile.y,
    z: tile.z + dz,
  };
}

/**
 * Góc quay quanh trục Y (radian) để đầu ngựa hướng theo chiều di chuyển.
 * Mô hình quân ngựa cục bộ hướng mặt về trục +Z.
 */
export function getPieceFacingYaw(
  color: PlayerColor,
  location: PieceLocation,
): number {
  const current = getLocationCoord(color, location);
  if (location.zone === 'stable') {
    return Math.atan2(-current.x, -current.z);
  }
  if (location.zone === 'home') {
    return Math.atan2(-current.x, -current.z);
  }

  const cfg = PLAYER_BOARD_CONFIG[color];
  const target =
    normalizeTrackIndex(location.trackIndex) === cfg.homeEntryIndex
      ? getHomeStairCoord(color, 1)
      : getTrackCoord(location.trackIndex + 1);

  return Math.atan2(target.x - current.x, target.z - current.z);
}

/**
 * Tìm chủ sở hữu nếu ô đường ngoài là ô xuất quân hoặc cửa về đích.
 */
export function getTrackSpecialInfo(trackIndex: number): {
  startOf?: PlayerColor;
  homeEntryOf?: PlayerColor;
} {
  const normalized = normalizeTrackIndex(trackIndex);
  for (const cfg of Object.values(PLAYER_BOARD_CONFIG)) {
    if (cfg.startIndex === normalized) {
      return { startOf: cfg.color };
    }
    if (cfg.homeEntryIndex === normalized) {
      return { homeEntryOf: cfg.color };
    }
  }
  return {};
}

/**
 * Tính danh sách từng bước nhảy cho quân ngựa theo đúng đường đi Cờ Cá Ngựa Việt Nam:
 * - Nếu ở chuồng chờ: bước 1 ra ô xuất quân của màu đó, các bước còn lại đi tiếp trên vòng ngoài.
 * - Nếu ở vòng ngoài: đi từng ô ngược chiều kim đồng hồ, đến ô cửa đích của chính mình thì rẽ lên bậc thang 1..6.
 * - Nếu ở bậc thang: leo tiếp từng bậc tối đa đến bậc 6.
 */
export function computePieceHopPath(
  color: PlayerColor,
  from: PieceLocation,
  steps: number,
): MoveStep[] {
  const count = Math.max(1, Math.floor(steps));
  const cfg = PLAYER_BOARD_CONFIG[color];
  const path: MoveStep[] = [];
  let cursor: PieceLocation = from;

  for (let i = 0; i < count; i += 1) {
    let next: PieceLocation | null = null;

    if (cursor.zone === 'stable') {
      next = { zone: 'track', trackIndex: cfg.startIndex };
    } else if (cursor.zone === 'track') {
      const normalized = normalizeTrackIndex(cursor.trackIndex);
      if (normalized === cfg.homeEntryIndex) {
        next = { zone: 'home', step: 1 };
      } else {
        next = {
          zone: 'track',
          trackIndex: normalizeTrackIndex(normalized + 1),
        };
      }
    } else if (cursor.zone === 'home') {
      if (cursor.step < HOME_STAIR_COUNT) {
        next = { zone: 'home', step: cursor.step + 1 };
      } else {
        next = null;
      }
    }

    if (!next) {
      break;
    }

    const pos = getPieceWorldPosition(color, next);
    const yaw = getPieceFacingYaw(color, next);
    path.push({
      location: next,
      position: pos,
      facingYaw: yaw,
    });
    cursor = next;
  }

  return path;
}

/**
 * Chuyển một `LegalMove` thuần từ engine thành chuỗi bước nhảy 3D chi tiết từng ô
 * (bao gồm nhảy ra chuồng, chạy từng ô vòng ngoài, và leo từng bậc thang về đích).
 */
export function buildAnimationStepsForLegalMove(move: LegalMove): MoveStep[] {
  const { color, kind, from, to, diceValueUsed } = move;
  const steps: MoveStep[] = [];

  if (kind === 'spawn' && to.zone === 'track') {
    steps.push({
      location: to,
      position: getPieceWorldPosition(color, to),
      facingYaw: getPieceFacingYaw(color, to),
    });
    return steps;
  }

  if (kind === 'track' && from.zone === 'track') {
    for (let i = 1; i <= diceValueUsed; i += 1) {
      const loc: PieceLocation = {
        zone: 'track',
        trackIndex: normalizeTrackIndex(from.trackIndex + i),
      };
      steps.push({
        location: loc,
        position: getPieceWorldPosition(color, loc),
        facingYaw: getPieceFacingYaw(color, loc),
      });
    }
    return steps;
  }

  if (kind === 'enter_home' && to.zone === 'home') {
    for (let s = 1; s <= to.step; s += 1) {
      const loc: PieceLocation = { zone: 'home', step: s };
      steps.push({
        location: loc,
        position: getPieceWorldPosition(color, loc),
        facingYaw: getPieceFacingYaw(color, loc),
      });
    }
    return steps;
  }

  if (kind === 'climb_home' && from.zone === 'home' && to.zone === 'home') {
    for (let s = from.step + 1; s <= to.step; s += 1) {
      const loc: PieceLocation = { zone: 'home', step: s };
      steps.push({
        location: loc,
        position: getPieceWorldPosition(color, loc),
        facingYaw: getPieceFacingYaw(color, loc),
      });
    }
    return steps;
  }

  steps.push({
    location: to,
    position: getPieceWorldPosition(color, to),
    facingYaw: getPieceFacingYaw(color, to),
  });
  return steps;
}

export function formatLocationVi(location: PieceLocation): string {
  switch (location.zone) {
    case 'stable':
      return `Chuồng chờ #${location.slotIndex + 1}`;
    case 'track':
      return `Ô đường ${location.trackIndex}`;
    case 'home':
      return `Bậc đích ${location.step}/${HOME_STAIR_COUNT}`;
  }
}
