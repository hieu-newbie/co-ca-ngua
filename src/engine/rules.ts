import type {
  DiceCount,
  DiceValue,
  DieToken,
  GameMatchState,
  LegalMove,
  PieceLocation,
  PieceState,
  PlayerColor,
} from '../types';
import {
  HOME_STAIR_COUNT,
  PLAYER_TOPOLOGY,
  WINNING_HOME_STEPS,
  getStepsFromStart,
  getStepsToHomeEntry,
  normalizeTrackIndex,
} from './boardTopology';
import { SPAWN_DIE_VALUES } from './gameConfig';

/**
 * Kiểm tra một giá trị xúc xắc có cho phép xuất quân từ chuồng chờ hay không (1 hoặc 6).
 */
export function canSpawnWithDie(value: DiceValue): boolean {
  return SPAWN_DIE_VALUES.includes(value);
}

/**
 * Kiểm tra lượt tung có được thưởng thêm lượt hay không:
 * - Chế độ 1 xúc xắc: đổ được 1 hoặc 6.
 * - Chế độ 2 xúc xắc: đổ được bộ đôi (ví dụ 1-1, 2-2, ..., 6-6).
 */
export function isBonusRoll(
  values: readonly DiceValue[],
  diceCount: DiceCount,
): boolean {
  if (diceCount === 1) {
    return values.length >= 1 && (values[0] === 1 || values[0] === 6);
  }
  return values.length >= 2 && values[0] === values[1];
}

/**
 * Tìm quân đang đứng tại một ô đường vòng ngoài (nếu có).
 */
export function findPieceAtTrackIndex(
  pieces: readonly PieceState[],
  trackIndex: number,
  excludePieceId?: string,
): PieceState | undefined {
  const normalized = normalizeTrackIndex(trackIndex);
  return pieces.find(
    (p) =>
      p.id !== excludePieceId &&
      p.location.zone === 'track' &&
      normalizeTrackIndex(p.location.trackIndex) === normalized,
  );
}

/**
 * Tìm quân cùng màu đang đứng tại một bậc thang về đích (1..6).
 */
export function findPieceAtHomeStep(
  pieces: readonly PieceState[],
  color: PlayerColor,
  step: number,
  excludePieceId?: string,
): PieceState | undefined {
  return pieces.find(
    (p) =>
      p.id !== excludePieceId &&
      p.color === color &&
      p.location.zone === 'home' &&
      p.location.step === step,
  );
}

/**
 * Kiểm tra đường đi trên vòng ngoài có bị cản hay không.
 * - Chỉ kiểm tra các ô TRUNG GIAN từ bước 1 đến (steps - 1); ô đích xử lý riêng (đè quân mình hay đá địch).
 * - Khi `enableBlocking = true`, bất kỳ quân nào (quân mình hoặc quân địch) ở ô trung gian đều cản đường.
 */
export function isTrackPathBlocked(
  pieces: readonly PieceState[],
  pieceId: string,
  fromTrackIndex: number,
  steps: number,
  enableBlocking: boolean,
): boolean {
  if (!enableBlocking || steps <= 1) {
    return false;
  }

  for (let offset = 1; offset < steps; offset += 1) {
    const checkIndex = normalizeTrackIndex(fromTrackIndex + offset);
    if (findPieceAtTrackIndex(pieces, checkIndex, pieceId)) {
      return true;
    }
  }
  return false;
}

/**
 * Kiểm tra đường leo trên dãy bậc thang về đích (1..6) có thông thoáng hay không.
 * - Từ cửa chuồng (fromStep = 0) hoặc bậc hiện tại (fromStep = 1..5) lên `targetStep`:
 * - KHÔNG được nhảy qua quân mình ở các bậc trung gian (fromStep + 1 .. targetStep - 1)
 *   và KHÔNG được đứng trùng bậc đích `targetStep`.
 */
export function isHomeStairPathClear(
  pieces: readonly PieceState[],
  color: PlayerColor,
  pieceId: string,
  fromStep: number,
  targetStep: number,
): boolean {
  if (targetStep <= fromStep || targetStep > HOME_STAIR_COUNT) {
    return false;
  }

  for (let step = fromStep + 1; step <= targetStep; step += 1) {
    if (findPieceAtHomeStep(pieces, color, step, pieceId)) {
      return false;
    }
  }
  return true;
}

/**
 * Kiểm tra điều kiện thắng cuộc:
 * Người chơi sở hữu đủ 4 quân nằm trọn tại 4 bậc đích hợp lệ {3, 4, 5, 6}.
 */
export function hasPlayerWon(
  pieces: readonly PieceState[],
  color: PlayerColor,
): boolean {
  const playerPieces = pieces.filter((p) => p.color === color);
  if (playerPieces.length !== WINNING_HOME_STEPS.length) {
    return false;
  }

  const occupiedSteps = playerPieces
    .filter((p): p is PieceState & { location: { zone: 'home'; step: number } } =>
      p.location.zone === 'home',
    )
    .map((p) => p.location.step)
    .sort((a, b) => a - b);

  if (occupiedSteps.length !== WINNING_HOME_STEPS.length) {
    return false;
  }

  return WINNING_HOME_STEPS.every((step, idx) => occupiedSteps[idx] === step);
}

/**
 * Đếm số quân của một màu đã vào dãy bậc thang về đích (1..6).
 */
export function countHomePieces(
  pieces: readonly PieceState[],
  color: PlayerColor,
): number {
  return pieces.filter((p) => p.color === color && p.location.zone === 'home')
    .length;
}

export interface PlayerStanding {
  readonly rank: number;
  readonly color: PlayerColor;
  readonly isWinner: boolean;
  readonly homeCount: number;
  readonly homeSteps: readonly number[];
  readonly homeStepsSum: number;
  readonly trackPiecesCount: number;
  readonly trackProgressSum: number;
}

/**
 * Tính bảng xếp hạng cuối ván cho tất cả người chơi tham gia:
 * - Hạng 1: người thắng (hoặc có nhiều quân về đích nhất).
 * - Tiếp theo sắp xếp theo: số quân đã lên chuồng -> tổng số bậc đích -> tổng quãng đường đã chạy.
 */
export function computeMatchStandings(
  pieces: readonly PieceState[],
  activePlayers: readonly PlayerColor[],
  winner: PlayerColor | null,
): PlayerStanding[] {
  const raw = activePlayers.map((color) => {
    const owned = pieces.filter((p) => p.color === color);
    const homeSteps = owned
      .filter(
        (p): p is PieceState & { location: { zone: 'home'; step: number } } =>
          p.location.zone === 'home',
      )
      .map((p) => p.location.step)
      .sort((a, b) => b - a);
    const trackPieces = owned.filter(
      (
        p,
      ): p is PieceState & { location: { zone: 'track'; trackIndex: number } } =>
        p.location.zone === 'track',
    );
    const homeStepsSum = homeSteps.reduce((acc, s) => acc + s, 0);
    const trackProgressSum = trackPieces.reduce(
      (acc, p) => acc + getStepsFromStart(color, p.location.trackIndex) + 1,
      0,
    );

    return {
      color,
      isWinner: winner === color || hasPlayerWon(pieces, color),
      homeCount: homeSteps.length,
      homeSteps,
      homeStepsSum,
      trackPiecesCount: trackPieces.length,
      trackProgressSum,
    };
  });

  raw.sort((a, b) => {
    if (a.isWinner !== b.isWinner) {
      return a.isWinner ? -1 : 1;
    }
    if (b.homeCount !== a.homeCount) {
      return b.homeCount - a.homeCount;
    }
    if (b.homeStepsSum !== a.homeStepsSum) {
      return b.homeStepsSum - a.homeStepsSum;
    }
    return b.trackProgressSum - a.trackProgressSum;
  });

  return raw.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

interface CandidateDiceOption {
  readonly usedDieIndices: readonly (0 | 1)[];
  readonly value: number;
  readonly isCombinedSum: boolean;
  readonly labelSuffix: string;
}

/**
 * Tạo danh sách các tổ hợp xúc xắc chưa dùng còn hiệu lực trong lượt:
 * - Chế độ 1 xúc xắc: [viên 0].
 * - Chế độ 2 xúc xắc (cả 2 viên chưa dùng): viên 0, viên 1 (khử trùng nếu 2 viên giống số), và tổng 2 viên.
 * - Chế độ 2 xúc xắc (chỉ còn 1 viên chưa dùng): chỉ viên còn lại.
 */
function buildCandidateDiceOptions(
  diceTokens: readonly DieToken[],
): CandidateDiceOption[] {
  const unused = diceTokens.filter((token) => !token.used);
  if (unused.length === 0) {
    return [];
  }

  if (unused.length === 1) {
    const token = unused[0];
    return [
      {
        usedDieIndices: [token.index],
        value: token.value,
        isCombinedSum: false,
        labelSuffix: diceTokens.length === 2 ? ` (Viên ${token.index + 1})` : '',
      },
    ];
  }

  const [first, second] = unused;
  const options: CandidateDiceOption[] = [
    {
      usedDieIndices: [first.index],
      value: first.value,
      isCombinedSum: false,
      labelSuffix: first.value === second.value ? '' : ' (Viên 1)',
    },
  ];

  // Nếu 2 viên khác số thì thêm lựa chọn tách riêng cho viên 2 (tránh nút trùng khi đổ đôi)
  if (second.value !== first.value) {
    options.push({
      usedDieIndices: [second.index],
      value: second.value,
      isCombinedSum: false,
      labelSuffix: ' (Viên 2)',
    });
  }

  // Cho phép đi tổng 2 viên cho 1 quân
  options.push({
    usedDieIndices: [first.index, second.index],
    value: first.value + second.value,
    isCombinedSum: true,
    labelSuffix: ' (Tổng 2 viên)',
  });

  return options;
}

function buildMoveId(
  pieceId: string,
  usedDieIndices: readonly (0 | 1)[],
  to: PieceLocation,
): string {
  const destKey =
    to.zone === 'track'
      ? `t${to.trackIndex}`
      : to.zone === 'home'
        ? `h${to.step}`
        : `s${to.slotIndex}`;
  return `${pieceId}|d${usedDieIndices.join('+')}|${destKey}`;
}

/**
 * Tính toàn bộ nước đi hợp lệ cho MỘT quân cụ thể dựa trên trạng thái ván chơi hiện tại.
 * - Xử lý đầy đủ: ra quân, chạy vòng ngoài, cản đường, đá quân, dừng đúng cửa chuồng,
 *   lên bậc thang 1–6 (đổ đúng số bậc đích, không nhảy qua quân mình).
 */
export function getLegalMovesForPiece(
  pieces: readonly PieceState[],
  piece: PieceState,
  diceTokens: readonly DieToken[],
  enableBlocking: boolean,
): LegalMove[] {
  const options = buildCandidateDiceOptions(diceTokens);
  if (options.length === 0) {
    return [];
  }

  const moves: LegalMove[] = [];
  const topology = PLAYER_TOPOLOGY[piece.color];

  // Trường hợp 1: Quân đang ở CHUỒNG CHỜ -> chỉ xuất quân bằng 1 viên có giá trị 1 hoặc 6
  if (piece.location.zone === 'stable') {
    for (const opt of options) {
      if (opt.isCombinedSum || !canSpawnWithDie(opt.value as DiceValue)) {
        continue;
      }

      const startOccupant = findPieceAtTrackIndex(
        pieces,
        topology.startIndex,
        piece.id,
      );
      // Không được ra quân nếu ô xuất phát đang có quân cùng màu
      if (startOccupant && startOccupant.color === piece.color) {
        continue;
      }

      const capturedId =
        startOccupant && startOccupant.color !== piece.color
          ? startOccupant.id
          : null;
      const to: PieceLocation = {
        zone: 'track',
        trackIndex: topology.startIndex,
      };
      const captureTag = capturedId
        ? ` • Đá ${PLAYER_TOPOLOGY[startOccupant!.color].labelVi}`
        : '';

      moves.push({
        id: buildMoveId(piece.id, opt.usedDieIndices, to),
        pieceId: piece.id,
        color: piece.color,
        kind: 'spawn',
        from: piece.location,
        to,
        usedDieIndices: opt.usedDieIndices,
        diceValueUsed: opt.value,
        capturedPieceId: capturedId,
        labelVi: `Ra chuồng [${opt.value}]${captureTag}`,
      });
    }
    return moves;
  }

  // Trường hợp 2: Quân đang trên ĐƯỜNG VÒNG NGOÀI (56 ô)
  if (piece.location.zone === 'track') {
    const currentTrackIndex = normalizeTrackIndex(piece.location.trackIndex);
    const stepsToGate = getStepsToHomeEntry(piece.color, currentTrackIndex);

    for (const opt of options) {
      // 2a. Đã đứng ĐÚNG tại ô cửa chuồng (stepsToGate === 0) -> lên bậc thang về đích 1..6
      if (stepsToGate === 0) {
        const targetStep = opt.value;
        if (targetStep < 1 || targetStep > HOME_STAIR_COUNT) {
          continue;
        }
        if (
          !isHomeStairPathClear(pieces, piece.color, piece.id, 0, targetStep)
        ) {
          continue;
        }

        const to: PieceLocation = { zone: 'home', step: targetStep };
        moves.push({
          id: buildMoveId(piece.id, opt.usedDieIndices, to),
          pieceId: piece.id,
          color: piece.color,
          kind: 'enter_home',
          from: piece.location,
          to,
          usedDieIndices: opt.usedDieIndices,
          diceValueUsed: opt.value,
          capturedPieceId: null,
          labelVi: opt.isCombinedSum
            ? `Lên bậc ${targetStep} (Tổng ${opt.value})`
            : `Lên bậc ${targetStep}${opt.labelSuffix}`,
        });
        continue;
      }

      // 2b. Chưa tới ô cửa chuồng -> KHÔNG được đi vượt quá cửa chuồng
      if (opt.value > stepsToGate) {
        continue;
      }

      // Kiểm tra luật cản đường trên các ô trung gian (kể cả khi đứng sát cửa chuồng)
      if (
        isTrackPathBlocked(
          pieces,
          piece.id,
          currentTrackIndex,
          opt.value,
          enableBlocking,
        )
      ) {
        continue;
      }

      const targetTrackIndex = normalizeTrackIndex(
        currentTrackIndex + opt.value,
      );
      const occupant = findPieceAtTrackIndex(pieces, targetTrackIndex, piece.id);

      // Không được dừng lên ô đang có quân cùng màu
      if (occupant && occupant.color === piece.color) {
        continue;
      }

      const capturedId =
        occupant && occupant.color !== piece.color ? occupant.id : null;
      const to: PieceLocation = { zone: 'track', trackIndex: targetTrackIndex };
      const captureTag = capturedId
        ? ` • Đá ${PLAYER_TOPOLOGY[occupant!.color].labelVi}`
        : '';

      moves.push({
        id: buildMoveId(piece.id, opt.usedDieIndices, to),
        pieceId: piece.id,
        color: piece.color,
        kind: 'track',
        from: piece.location,
        to,
        usedDieIndices: opt.usedDieIndices,
        diceValueUsed: opt.value,
        capturedPieceId: capturedId,
        labelVi: opt.isCombinedSum
          ? `Đi tổng ${opt.value} ô${captureTag}`
          : `Đi ${opt.value} ô${opt.labelSuffix}${captureTag}`,
      });
    }

    return moves;
  }

  // Trường hợp 3: Quân đã nằm trên DÃY BẬC THANG VỀ ĐÍCH (bậc 1..6)
  // Quy ước: Đổ ĐÚNG số bậc đích N (với currentStep < N <= 6) và không nhảy qua quân mình ở giữa
  const currentStep = piece.location.step;
  if (currentStep >= HOME_STAIR_COUNT) {
    return [];
  }

  for (const opt of options) {
    const targetStep = opt.value;
    if (targetStep <= currentStep || targetStep > HOME_STAIR_COUNT) {
      continue;
    }

    if (
      !isHomeStairPathClear(
        pieces,
        piece.color,
        piece.id,
        currentStep,
        targetStep,
      )
    ) {
      continue;
    }

    const to: PieceLocation = { zone: 'home', step: targetStep };
    moves.push({
      id: buildMoveId(piece.id, opt.usedDieIndices, to),
      pieceId: piece.id,
      color: piece.color,
      kind: 'climb_home',
      from: piece.location,
      to,
      usedDieIndices: opt.usedDieIndices,
      diceValueUsed: opt.value,
      capturedPieceId: null,
      labelVi: opt.isCombinedSum
        ? `Leo bậc ${targetStep} (Tổng ${opt.value})`
        : `Leo bậc ${targetStep}${opt.labelSuffix}`,
    });
  }

  return moves;
}

/**
 * Tính toàn bộ nước đi hợp lệ của người chơi đang đến lượt trong trạng thái `state`.
 */
export function getAllLegalMoves(state: GameMatchState): LegalMove[] {
  const activeColor = state.activePlayers[state.currentPlayerIndex];
  if (!activeColor) {
    return [];
  }

  const playerPieces = state.pieces.filter((p) => p.color === activeColor);
  const allMoves: LegalMove[] = [];

  for (const piece of playerPieces) {
    const pieceMoves = getLegalMovesForPiece(
      state.pieces,
      piece,
      state.diceTokens,
      state.config.enableBlocking,
    );
    allMoves.push(...pieceMoves);
  }

  return allMoves;
}

/**
 * Danh sách ID các quân ngựa có ít nhất 1 nước đi hợp lệ để bật vòng sáng highlight.
 */
export function getMovablePieceIds(state: GameMatchState): string[] {
  const seen = new Set<string>();
  const moves = getAllLegalMoves(state);
  for (const move of moves) {
    seen.add(move.pieceId);
  }
  return Array.from(seen);
}

/**
 * Lọc danh sách nước đi hợp lệ của riêng một quân (dùng để hiển thị ô đích dự kiến khi chọn quân).
 */
export function getLegalMovesForPieceId(
  state: GameMatchState,
  pieceId: string | null,
): LegalMove[] {
  if (!pieceId) {
    return [];
  }
  return getAllLegalMoves(state).filter((m) => m.pieceId === pieceId);
}
