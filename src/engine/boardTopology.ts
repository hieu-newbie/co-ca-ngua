import type { PlayerColor, PlayerCount } from '../types';

/**
 * Thông số cấu trúc bàn cờ Cờ Cá Ngựa Việt Nam (thuần TypeScript, không phụ thuộc Three.js).
 */
export const TRACK_LENGTH = 56;
export const HOME_STAIR_COUNT = 6;
export const STABLE_SLOTS_PER_PLAYER = 4;

/**
 * 4 bậc đích hợp lệ cần lấp đầy để thắng cuộc: bậc 3, 4, 5, 6.
 */
export const WINNING_HOME_STEPS: readonly number[] = [3, 4, 5, 6] as const;

export interface PlayerTopology {
  readonly color: PlayerColor;
  readonly startIndex: number;
  readonly homeEntryIndex: number;
  readonly labelVi: string;
}

export const PLAYER_TOPOLOGY: Record<PlayerColor, PlayerTopology> = {
  red: {
    color: 'red',
    startIndex: 0,
    homeEntryIndex: 55,
    labelVi: 'Đỏ',
  },
  blue: {
    color: 'blue',
    startIndex: 14,
    homeEntryIndex: 13,
    labelVi: 'Xanh dương',
  },
  yellow: {
    color: 'yellow',
    startIndex: 28,
    homeEntryIndex: 27,
    labelVi: 'Vàng',
  },
  green: {
    color: 'green',
    startIndex: 42,
    homeEntryIndex: 41,
    labelVi: 'Xanh lá',
  },
};

/**
 * Danh sách màu tham gia theo số người chơi:
 * - 2 người: Đỏ & Vàng (2 góc đối diện nhau cân bằng).
 * - 3 người: Đỏ, Xanh dương, Vàng (ngược chiều kim đồng hồ).
 * - 4 người: đủ 4 góc Đỏ, Xanh dương, Vàng, Xanh lá.
 */
export function getActiveColorsForPlayerCount(
  playerCount: PlayerCount,
): readonly PlayerColor[] {
  switch (playerCount) {
    case 2:
      return ['red', 'yellow'];
    case 3:
      return ['red', 'blue', 'yellow'];
    case 4:
      return ['red', 'blue', 'yellow', 'green'];
  }
}

export function normalizeTrackIndex(index: number): number {
  return ((index % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

/**
 * Khoảng cách theo bước đi từ ô xuất quân của màu `color` tới `trackIndex` (0..55).
 * - 0 = đang đứng ngay tại ô xuất quân.
 * - 55 = đang đứng đúng tại ô cửa chuồng về đích.
 */
export function getStepsFromStart(
  color: PlayerColor,
  trackIndex: number,
): number {
  const start = PLAYER_TOPOLOGY[color].startIndex;
  return (normalizeTrackIndex(trackIndex) - start + TRACK_LENGTH) % TRACK_LENGTH;
}

/**
 * Số bước còn lại để tới đúng ô cửa chuồng về đích (0..55).
 */
export function getStepsToHomeEntry(
  color: PlayerColor,
  trackIndex: number,
): number {
  return TRACK_LENGTH - 1 - getStepsFromStart(color, trackIndex);
}
