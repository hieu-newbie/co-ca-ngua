import {
  PLAYER_COLORS,
  type DiceCount,
  type DiceRollResult,
  type DiceValue,
  type DieToken,
  type GameConfig,
  type GameMatchState,
  type LegalMove,
  type PieceState,
  type PlayerColor,
  type PlayerCount,
} from '../types';
import {
  PLAYER_TOPOLOGY,
  STABLE_SLOTS_PER_PLAYER,
  getActiveColorsForPlayerCount,
} from './boardTopology';
import { DEFAULT_GAME_CONFIG } from './gameConfig';
import {
  getAllLegalMoves,
  getMovablePieceIds,
  hasPlayerWon,
  isBonusRoll,
} from './rules';

export interface MoveApplicationResult {
  readonly nextState: GameMatchState;
  readonly move: LegalMove;
  readonly capturedPiece: PieceState | null;
  readonly winner: PlayerColor | null;
}

export function createPieceId(color: PlayerColor, pieceIndex: number): string {
  return `${color}-${pieceIndex}`;
}

export function createInitialPiecesForPlayers(
  activePlayers: readonly PlayerColor[],
): PieceState[] {
  const pieces: PieceState[] = [];
  for (const color of activePlayers) {
    for (let i = 0; i < STABLE_SLOTS_PER_PLAYER; i += 1) {
      pieces.push({
        id: createPieceId(color, i),
        color,
        pieceIndex: i,
        location: { zone: 'stable', slotIndex: i },
      });
    }
  }
  return pieces;
}

export function getCurrentPlayerColor(state: GameMatchState): PlayerColor {
  return state.activePlayers[state.currentPlayerIndex];
}

export function getPieceById(
  pieces: readonly PieceState[],
  pieceId: string | null,
): PieceState | undefined {
  if (!pieceId) {
    return undefined;
  }
  return pieces.find((p) => p.id === pieceId);
}

export function getPiecesByColor(
  pieces: readonly PieceState[],
  color: PlayerColor,
): PieceState[] {
  return pieces.filter((p) => p.color === color);
}

export function rollRandomDiceValue(): DiceValue {
  return (Math.floor(Math.random() * 6) + 1) as DiceValue;
}

export function createDiceRollResult(
  diceCount: DiceCount,
  fixedValues?: readonly (DiceValue | null)[],
): DiceRollResult {
  const d1 = fixedValues?.[0] ?? rollRandomDiceValue();
  if (diceCount === 1) {
    return {
      values: [d1],
      total: d1,
      diceCount: 1,
    };
  }
  const d2 = fixedValues?.[1] ?? rollRandomDiceValue();
  return {
    values: [d1, d2],
    total: d1 + d2,
    diceCount: 2,
  };
}

/**
 * Khởi tạo trạng thái ván chơi mới từ cấu hình `GameConfig`.
 * - Nếu truyền `customColors` (chế độ Online khi người chơi tự chọn màu), sắp xếp chuẩn ngược chiều kim đồng hồ.
 * - Nếu bỏ trống (chế độ Offline), tự chọn màu mặc định theo `config.playerCount`.
 */
export function createMatchState(
  config: GameConfig = DEFAULT_GAME_CONFIG,
  customColors?: readonly PlayerColor[],
): GameMatchState {
  const uniqueOrderedColors: readonly PlayerColor[] =
    customColors && customColors.length >= 2
      ? PLAYER_COLORS.filter((c) => customColors.includes(c))
      : getActiveColorsForPlayerCount(config.playerCount);

  const normalizedConfig: GameConfig = {
    ...config,
    playerCount: Math.max(
      2,
      Math.min(4, uniqueOrderedColors.length),
    ) as PlayerCount,
  };

  const pieces = createInitialPiecesForPlayers(uniqueOrderedColors);
  const firstLabel = PLAYER_TOPOLOGY[uniqueOrderedColors[0]].labelVi;

  return {
    config: normalizedConfig,
    activePlayers: uniqueOrderedColors,
    currentPlayerIndex: 0,
    pieces,
    diceTokens: [],
    lastRoll: null,
    bonusTurnEarned: false,
    selectedPieceId: null,
    phase: 'waiting_roll',
    winner: null,
    turnNumber: 1,
    lastEventMessage: `Lượt đội ${firstLabel} — bấm "Tung xúc xắc" để bắt đầu`,
  };
}

function getNextPlayerIndex(state: GameMatchState): number {
  return (state.currentPlayerIndex + 1) % state.activePlayers.length;
}

/**
 * Áp dụng kết quả tung xúc xắc (hàm thuần):
 * - Sinh các token xúc xắc chưa sử dụng.
 * - Kiểm tra thưởng thêm lượt (1/6 ở chế độ 1 viên, bộ đôi ở chế độ 2 viên).
 * - Tính ngay các quân đi được; nếu KHÔNG có nước đi hợp lệ -> chuyển sang `no_moves_passing`
 *   để UI thông báo rồi tự chuyển lượt sau 1,5 giây (chống kẹt lượt tuyệt đối).
 */
export function applyDiceRoll(
  state: GameMatchState,
  roll: DiceRollResult,
): GameMatchState {
  if (state.phase === 'finished') {
    return state;
  }

  const diceTokens: DieToken[] = roll.values.map((value, idx) => ({
    index: idx as 0 | 1,
    value,
    used: false,
  }));

  const bonus = isBonusRoll(roll.values, state.config.diceCount);
  const currentColor = getCurrentPlayerColor(state);
  const teamLabel = PLAYER_TOPOLOGY[currentColor].labelVi;

  const rolledState: GameMatchState = {
    ...state,
    diceTokens,
    lastRoll: roll,
    bonusTurnEarned: bonus,
    selectedPieceId: null,
    phase: 'selecting_move',
  };

  const movableIds = getMovablePieceIds(rolledState);
  const rollText =
    roll.values.length === 2
      ? `${roll.values[0]} + ${roll.values[1]} = ${roll.total}`
      : `${roll.values[0]}`;

  if (movableIds.length === 0) {
    return {
      ...rolledState,
      // Không có nước đi nào ngay sau khi tung -> hủy bonus để đảm bảo không bao giờ kẹt lượt
      bonusTurnEarned: false,
      phase: 'no_moves_passing',
      lastEventMessage: `Đội ${teamLabel} đổ [${rollText}] — không có nước đi hợp lệ, tự chuyển lượt...`,
    };
  }

  const bonusNote = bonus ? ' (Được thêm lượt!)' : '';
  return {
    ...rolledState,
    selectedPieceId: movableIds[0],
    phase: 'selecting_move',
    lastEventMessage: `Đội ${teamLabel} đổ [${rollText}]${bonusNote} — chọn quân sáng vòng để đi`,
  };
}

/**
 * Chọn một quân trong danh sách quân có nước đi hợp lệ để hiển thị ô đích dự kiến.
 */
export function selectPieceInState(
  state: GameMatchState,
  pieceId: string,
): GameMatchState {
  if (state.phase !== 'selecting_move') {
    return state;
  }
  const movableIds = getMovablePieceIds(state);
  if (!movableIds.includes(pieceId)) {
    return state;
  }
  return {
    ...state,
    selectedPieceId: pieceId,
  };
}

/**
 * Thực thi một nước đi hợp lệ (hàm thuần):
 * - Cập nhật vị trí quân di chuyển.
 * - Nếu có quân đối thủ bị đá -> trả quân đối thủ về đúng ô chuồng chờ ban đầu của nó.
 * - Đánh dấu các viên xúc xắc đã dùng.
 * - Kiểm tra thắng cuộc (4 quân ở bậc 3, 4, 5, 6).
 * - Nếu còn viên xúc xắc chưa dùng (chế độ tách 2 viên):
 *   + Nếu còn nước đi hợp lệ -> giữ `selecting_move` để người chơi đi tiếp viên còn lại.
 *   + Nếu không còn nước đi hợp lệ -> chuyển sang `no_moves_passing` để tự xử lý sau 1,5 giây.
 * - Nếu đã dùng hết xúc xắc -> thưởng thêm lượt (nếu có) hoặc chuyển sang người chơi kế tiếp.
 */
export function applyMove(
  state: GameMatchState,
  move: LegalMove,
): MoveApplicationResult {
  const legalMoves = getAllLegalMoves(state);
  const verified = legalMoves.find((m) => m.id === move.id);
  if (!verified) {
    throw new Error(`Nước đi không hợp lệ: ${move.id}`);
  }

  const capturedPiece = verified.capturedPieceId
    ? (getPieceById(state.pieces, verified.capturedPieceId) ?? null)
    : null;

  const updatedPieces: PieceState[] = state.pieces.map((piece) => {
    if (piece.id === verified.pieceId) {
      return { ...piece, location: verified.to };
    }
    if (capturedPiece && piece.id === capturedPiece.id) {
      return {
        ...piece,
        location: { zone: 'stable', slotIndex: piece.pieceIndex },
      };
    }
    return piece;
  });

  const updatedTokens: DieToken[] = state.diceTokens.map((token) =>
    verified.usedDieIndices.includes(token.index)
      ? { ...token, used: true }
      : token,
  );

  const currentColor = getCurrentPlayerColor(state);
  const teamLabel = PLAYER_TOPOLOGY[currentColor].labelVi;
  const captureNote = capturedPiece
    ? ` — đá quân ${PLAYER_TOPOLOGY[capturedPiece.color].labelVi} về chuồng!`
    : '';

  // 1. Kiểm tra thắng cuộc ngay sau nước đi
  if (hasPlayerWon(updatedPieces, currentColor)) {
    const wonState: GameMatchState = {
      ...state,
      pieces: updatedPieces,
      diceTokens: updatedTokens,
      selectedPieceId: null,
      phase: 'finished',
      winner: currentColor,
      lastEventMessage: `Đội ${teamLabel} đã đưa đủ 4 quân về bậc 6-5-4-3 và CHIẾN THẮNG!`,
    };
    return {
      nextState: wonState,
      move: verified,
      capturedPiece,
      winner: currentColor,
    };
  }

  // 2. Kiểm tra còn viên xúc xắc nào chưa dùng trong lượt hiện tại không (chế độ 2 xúc xắc tách lẻ)
  const remainingUnused = updatedTokens.filter((t) => !t.used);
  if (remainingUnused.length > 0) {
    const intermediateState: GameMatchState = {
      ...state,
      pieces: updatedPieces,
      diceTokens: updatedTokens,
      selectedPieceId: null,
      phase: 'selecting_move',
    };
    const nextMovableIds = getMovablePieceIds(intermediateState);

    if (nextMovableIds.length > 0) {
      const remVal = remainingUnused[0].value;
      return {
        nextState: {
          ...intermediateState,
          selectedPieceId: nextMovableIds[0],
          lastEventMessage: `Đội ${teamLabel} đi xong${captureNote} • Còn viên [${remVal}], chọn quân đi tiếp`,
        },
        move: verified,
        capturedPiece,
        winner: null,
      };
    }

    // Viên xúc xắc còn lại không thể đi nước nào -> thông báo ngắn rồi tự chuyển sau 1,5 giây
    const remVal = remainingUnused[0].value;
    const passHint = state.bonusTurnEarned
      ? 'chuẩn bị tung thêm lượt (đổ đôi)...'
      : 'tự chuyển lượt...';

    return {
      nextState: {
        ...intermediateState,
        phase: 'no_moves_passing',
        lastEventMessage: `Không còn nước đi cho viên [${remVal}]${captureNote} — ${passHint}`,
      },
      move: verified,
      capturedPiece,
      winner: null,
    };
  }

  // 3. Đã dùng hết xúc xắc của lượt này -> thưởng thêm lượt hoặc sang người chơi tiếp theo
  if (state.bonusTurnEarned) {
    return {
      nextState: {
        ...state,
        pieces: updatedPieces,
        diceTokens: [],
        bonusTurnEarned: false,
        selectedPieceId: null,
        phase: 'waiting_roll',
        lastEventMessage: `Đội ${teamLabel} được tung THÊM LƯỢT!${captureNote}`,
      },
      move: verified,
      capturedPiece,
      winner: null,
    };
  }

  const nextPlayerIndex = getNextPlayerIndex(state);
  const nextColor = state.activePlayers[nextPlayerIndex];
  const nextLabel = PLAYER_TOPOLOGY[nextColor].labelVi;

  return {
    nextState: {
      ...state,
      currentPlayerIndex: nextPlayerIndex,
      pieces: updatedPieces,
      diceTokens: [],
      bonusTurnEarned: false,
      selectedPieceId: null,
      phase: 'waiting_roll',
      turnNumber: state.turnNumber + 1,
      lastEventMessage: `Đến lượt đội ${nextLabel}${captureNote}`,
    },
    move: verified,
    capturedPiece,
    winner: null,
  };
}

/**
 * Tự động hoàn tất pha `no_moves_passing` sau 1,5 giây:
 * - Nếu đã đi 1 viên của bộ đôi và chỉ viên thứ 2 bị bí -> cho đội hiện tại tung thêm lượt.
 * - Ngược lại -> chuyển sang đội kế tiếp.
 */
export function advanceAfterNoMoves(state: GameMatchState): GameMatchState {
  if (state.phase !== 'no_moves_passing') {
    return state;
  }

  const currentColor = getCurrentPlayerColor(state);
  const usedAnyDie = state.diceTokens.some((t) => t.used);

  if (usedAnyDie && state.bonusTurnEarned) {
    const teamLabel = PLAYER_TOPOLOGY[currentColor].labelVi;
    return {
      ...state,
      diceTokens: [],
      bonusTurnEarned: false,
      selectedPieceId: null,
      phase: 'waiting_roll',
      lastEventMessage: `Đội ${teamLabel} được tung THÊM LƯỢT (đổ đôi)!`,
    };
  }

  const nextPlayerIndex = getNextPlayerIndex(state);
  const nextColor = state.activePlayers[nextPlayerIndex];
  const nextLabel = PLAYER_TOPOLOGY[nextColor].labelVi;

  return {
    ...state,
    currentPlayerIndex: nextPlayerIndex,
    diceTokens: [],
    bonusTurnEarned: false,
    selectedPieceId: null,
    phase: 'waiting_roll',
    turnNumber: state.turnNumber + 1,
    lastEventMessage: `Đến lượt đội ${nextLabel} — bấm "Tung xúc xắc"`,
  };
}
