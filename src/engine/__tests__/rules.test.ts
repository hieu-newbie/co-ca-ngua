import { describe, expect, it } from 'vitest';
import type { DiceValue, GameConfig, GameMatchState, PieceLocation } from '../../types';
import {
  advanceAfterNoMoves,
  applyDiceRoll,
  applyMove,
  chooseBestBotMove,
  computeMatchStandings,
  createDiceRollResult,
  createMatchState,
  getAllLegalMoves,
  getCurrentPlayerColor,
  getLegalMovesForPieceId,
  hasPlayerWon,
} from '../index';

function withPieceLocations(
  state: GameMatchState,
  overrides: Record<string, PieceLocation>,
): GameMatchState {
  return {
    ...state,
    pieces: state.pieces.map((p) =>
      overrides[p.id] ? { ...p, location: overrides[p.id] } : p,
    ),
  };
}

function rollFixed(
  state: GameMatchState,
  ...values: DiceValue[]
): GameMatchState {
  const roll = createDiceRollResult(state.config.diceCount, values);
  return applyDiceRoll(state, roll);
}

describe('Cấu hình người chơi (2–4 người)', () => {
  it('tạo đúng danh sách màu và số quân cho 2, 3 và 4 người chơi', () => {
    const s2 = createMatchState({ playerCount: 2, diceCount: 1, enableBlocking: true });
    expect(s2.activePlayers).toEqual(['red', 'yellow']);
    expect(s2.pieces).toHaveLength(8);

    const s3 = createMatchState({ playerCount: 3, diceCount: 2, enableBlocking: true });
    expect(s3.activePlayers).toEqual(['red', 'blue', 'yellow']);
    expect(s3.pieces).toHaveLength(12);

    const s4 = createMatchState({ playerCount: 4, diceCount: 2, enableBlocking: false });
    expect(s4.activePlayers).toEqual(['red', 'blue', 'yellow', 'green']);
    expect(s4.pieces).toHaveLength(16);
  });
});

describe('Luật ra quân & thêm lượt (1 xúc xắc)', () => {
  const cfg1: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: true };

  it('ra quân được khi đổ 1 hoặc 6 và được thưởng thêm lượt', () => {
    const initial = createMatchState(cfg1);
    const rolled = rollFixed(initial, 6);

    expect(rolled.phase).toBe('selecting_move');
    expect(rolled.bonusTurnEarned).toBe(true);

    const moves = getLegalMovesForPieceId(rolled, 'red-0');
    expect(moves).toHaveLength(1);
    expect(moves[0].kind).toBe('spawn');
    expect(moves[0].to).toEqual({ zone: 'track', trackIndex: 0 });

    const { nextState } = applyMove(rolled, moves[0]);
    expect(nextState.phase).toBe('waiting_roll');
    expect(getCurrentPlayerColor(nextState)).toBe('red'); // thêm lượt
    expect(nextState.pieces.find((p) => p.id === 'red-0')?.location).toEqual({
      zone: 'track',
      trackIndex: 0,
    });
  });

  it('tự động chuyển sang no_moves_passing khi đổ 2–5 và toàn bộ quân ở chuồng', () => {
    const initial = createMatchState(cfg1);
    const rolled = rollFixed(initial, 4);

    expect(rolled.phase).toBe('no_moves_passing');
    expect(getAllLegalMoves(rolled)).toHaveLength(0);

    const passed = advanceAfterNoMoves(rolled);
    expect(passed.phase).toBe('waiting_roll');
    expect(getCurrentPlayerColor(passed)).toBe('yellow');
  });

  it('không cho ra quân nếu ô xuất phát có quân mình, nhưng đá được quân địch tại ô xuất phát', () => {
    const base = createMatchState(cfg1);

    // Quân mình đang đứng ở ô 0 -> không được xuất quân red-1
    const blockedByOwn = withPieceLocations(base, {
      'red-0': { zone: 'track', trackIndex: 0 },
    });
    const rolledOwn = rollFixed(blockedByOwn, 1);
    expect(getLegalMovesForPieceId(rolledOwn, 'red-1')).toHaveLength(0);

    // Quân địch đang đứng ở ô 0 -> xuất quân red-0 và ĐÁ quân vàng về chuồng
    const enemyAtStart = withPieceLocations(base, {
      'yellow-2': { zone: 'track', trackIndex: 0 },
    });
    const rolledEnemy = rollFixed(enemyAtStart, 1);
    const spawnMoves = getLegalMovesForPieceId(rolledEnemy, 'red-0');
    expect(spawnMoves).toHaveLength(1);
    expect(spawnMoves[0].capturedPieceId).toBe('yellow-2');

    const { nextState, capturedPiece } = applyMove(rolledEnemy, spawnMoves[0]);
    expect(capturedPiece?.id).toBe('yellow-2');
    expect(nextState.pieces.find((p) => p.id === 'yellow-2')?.location).toEqual({
      zone: 'stable',
      slotIndex: 2,
    });
  });
});

describe('Luật chế độ 2 xúc xắc (ra quân, đi tổng, tách 2 quân, đổ đôi thêm lượt)', () => {
  const cfg2: GameConfig = { playerCount: 2, diceCount: 2, enableBlocking: true };

  it('đổ (1, 4) cho phép ra quân bằng viên 1 rồi dùng viên 4 đi tiếp', () => {
    const initial = createMatchState(cfg2);
    const rolled = rollFixed(initial, 1, 4);

    expect(rolled.phase).toBe('selecting_move');
    expect(rolled.bonusTurnEarned).toBe(false);

    const spawnMoves = getLegalMovesForPieceId(rolled, 'red-0');
    expect(spawnMoves).toHaveLength(1);
    expect(spawnMoves[0].kind).toBe('spawn');

    const step1 = applyMove(rolled, spawnMoves[0]).nextState;
    expect(step1.phase).toBe('selecting_move');
    expect(step1.diceTokens.filter((t) => !t.used).map((t) => t.value)).toEqual([4]);

    const followMoves = getLegalMovesForPieceId(step1, 'red-0');
    expect(followMoves).toHaveLength(1);
    expect(followMoves[0].to).toEqual({ zone: 'track', trackIndex: 4 });

    const step2 = applyMove(step1, followMoves[0]).nextState;
    expect(step2.phase).toBe('waiting_roll');
    expect(getCurrentPlayerColor(step2)).toBe('yellow');
  });

  it('cho phép chọn đi tổng 2 viên cho 1 quân HOẶC tách từng viên cho 2 quân khác nhau', () => {
    const base = withPieceLocations(createMatchState(cfg2), {
      'red-0': { zone: 'track', trackIndex: 5 },
      'red-1': { zone: 'track', trackIndex: 20 },
    });
    const rolled = rollFixed(base, 3, 5);

    const red0Moves = getLegalMovesForPieceId(rolled, 'red-0');
    // Có đủ 3 phương án: +3 (ô 8), +5 (ô 10), và tổng +8 (ô 13)
    expect(red0Moves.map((m) => m.diceValueUsed).sort((a, b) => a - b)).toEqual([3, 5, 8]);

    // Nhánh A: đi tổng 8 ô cho riêng red-0 -> hết lượt chuyển sang vàng
    const sumMove = red0Moves.find((m) => m.diceValueUsed === 8)!;
    const afterSum = applyMove(rolled, sumMove).nextState;
    expect(afterSum.pieces.find((p) => p.id === 'red-0')?.location).toEqual({
      zone: 'track',
      trackIndex: 13,
    });
    expect(getCurrentPlayerColor(afterSum)).toBe('yellow');

    // Nhánh B: tách viên 3 cho red-0, rồi viên 5 cho red-1
    const die3Move = red0Moves.find((m) => m.diceValueUsed === 3)!;
    const afterDie3 = applyMove(rolled, die3Move).nextState;
    expect(afterDie3.phase).toBe('selecting_move');

    const red1Moves = getLegalMovesForPieceId(afterDie3, 'red-1');
    expect(red1Moves).toHaveLength(1);
    expect(red1Moves[0].to).toEqual({ zone: 'track', trackIndex: 25 });

    const afterDie5 = applyMove(afterDie3, red1Moves[0]).nextState;
    expect(afterDie5.pieces.find((p) => p.id === 'red-0')?.location).toEqual({
      zone: 'track',
      trackIndex: 8,
    });
    expect(afterDie5.pieces.find((p) => p.id === 'red-1')?.location).toEqual({
      zone: 'track',
      trackIndex: 25,
    });
    expect(getCurrentPlayerColor(afterDie5)).toBe('yellow');
  });

  it('đổ đôi (4, 4) khử nước trùng và thưởng thêm lượt sau khi đi xong', () => {
    const base = withPieceLocations(createMatchState(cfg2), {
      'red-0': { zone: 'track', trackIndex: 10 },
    });
    const rolled = rollFixed(base, 4, 4);

    expect(rolled.bonusTurnEarned).toBe(true);
    const moves = getLegalMovesForPieceId(rolled, 'red-0');
    // Chỉ có +4 và tổng +8 (không bị lặp 2 nút +4)
    expect(moves.map((m) => m.diceValueUsed).sort((a, b) => a - b)).toEqual([4, 8]);

    const sum8 = moves.find((m) => m.diceValueUsed === 8)!;
    const after = applyMove(rolled, sum8).nextState;
    expect(after.phase).toBe('waiting_roll');
    expect(getCurrentPlayerColor(after)).toBe('red'); // được thêm lượt
  });
});

describe('Luật cản đường & Đá quân (bật/tắt enableBlocking + biên cửa chuồng)', () => {
  it('chặn nhảy qua quân địch/quân mình khi bật cản đường, và cho vượt qua khi tắt cản đường', () => {
    const cfgBlock: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: true };
    const cfgNoBlock: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: false };

    const sBlock = withPieceLocations(createMatchState(cfgBlock), {
      'red-0': { zone: 'track', trackIndex: 10 },
      'yellow-0': { zone: 'track', trackIndex: 12 }, // đứng chắn giữa 10 -> 15
    });
    const rolledBlock = rollFixed(sBlock, 5);
    expect(getLegalMovesForPieceId(rolledBlock, 'red-0')).toHaveLength(0);
    expect(rolledBlock.phase).toBe('no_moves_passing');

    const sNoBlock = withPieceLocations(createMatchState(cfgNoBlock), {
      'red-0': { zone: 'track', trackIndex: 10 },
      'yellow-0': { zone: 'track', trackIndex: 12 },
    });
    const rolledNoBlock = rollFixed(sNoBlock, 5);
    const moves = getLegalMovesForPieceId(rolledNoBlock, 'red-0');
    expect(moves).toHaveLength(1);
    expect(moves[0].to).toEqual({ zone: 'track', trackIndex: 15 });
  });

  it('xử lý chuẩn biên sát ô cuối (ô 55 của Đỏ): chặn giữa, không vượt quá, đá địch ngay tại ô 55', () => {
    const cfgBlock: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: true };

    // Đứng ở ô 53, có quân chặn ở ô 54 -> đổ 2 bị cản không thể nhảy tới ô 55
    const blockedAt54 = withPieceLocations(createMatchState(cfgBlock), {
      'red-0': { zone: 'track', trackIndex: 53 },
      'red-1': { zone: 'track', trackIndex: 54 },
    });
    expect(getLegalMovesForPieceId(rollFixed(blockedAt54, 2), 'red-0')).toHaveLength(0);

    // Đứng ở ô 54, đổ 2 (vượt quá cửa chuồng 55) -> không hợp lệ
    const overshoot = withPieceLocations(createMatchState(cfgBlock), {
      'red-0': { zone: 'track', trackIndex: 54 },
    });
    expect(getLegalMovesForPieceId(rollFixed(overshoot, 2), 'red-0')).toHaveLength(0);

    // Đứng ở ô 54, địch đứng tại đúng ô 55, đổ 1 -> đá địch về chuồng!
    const captureAtGate = withPieceLocations(createMatchState(cfgBlock), {
      'red-0': { zone: 'track', trackIndex: 54 },
      'yellow-1': { zone: 'track', trackIndex: 55 },
    });
    const rolled = rollFixed(captureAtGate, 1);
    const moves = getLegalMovesForPieceId(rolled, 'red-0');
    expect(moves).toHaveLength(1);
    expect(moves[0].capturedPieceId).toBe('yellow-1');
    const res = applyMove(rolled, moves[0]);
    expect(res.nextState.pieces.find((p) => p.id === 'yellow-1')?.location).toEqual({
      zone: 'stable',
      slotIndex: 1,
    });
  });

  it('kiểm tra cản đường đúng qua điểm nối vòng 55 -> 0 cho đội Xanh dương', () => {
    const cfg3: GameConfig = { playerCount: 3, diceCount: 1, enableBlocking: true };
    const state = withPieceLocations(
      { ...createMatchState(cfg3), currentPlayerIndex: 1 }, // lượt Xanh dương
      {
        'blue-0': { zone: 'track', trackIndex: 54 },
        'red-0': { zone: 'track', trackIndex: 0 }, // chắn ngang mốc 55 -> 0 -> 1 -> 2
      },
    );
    const rolled = rollFixed(state, 4);
    expect(getLegalMovesForPieceId(rolled, 'blue-0')).toHaveLength(0);
  });
});

describe('Luật lên chuồng (bậc 1–6) & Thắng cuộc (6, 5, 4, 3)', () => {
  const cfg1: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: true };

  it('từ cửa chuồng (ô 55) lên thẳng bậc N và không nhảy qua quân mình ở bậc dưới', () => {
    const base = withPieceLocations(createMatchState(cfg1), {
      'red-0': { zone: 'track', trackIndex: 55 },
      'red-1': { zone: 'home', step: 3 },
    });

    // Đổ 2 -> bậc 1, 2 trống -> lên thẳng bậc 2
    const roll2 = rollFixed(base, 2);
    const m2 = getLegalMovesForPieceId(roll2, 'red-0');
    expect(m2).toHaveLength(1);
    expect(m2[0].kind).toBe('enter_home');
    expect(m2[0].to).toEqual({ zone: 'home', step: 2 });

    // Đổ 5 -> bậc 3 đang có red-1 cản -> red-0 KHÔNG được nhảy qua bậc 3 để lên bậc 5
    const roll5 = rollFixed(base, 5);
    expect(getLegalMovesForPieceId(roll5, 'red-0')).toHaveLength(0);
    // Nhưng red-1 đang ở bậc 3 thì leo được lên bậc 5!
    const m5Red1 = getLegalMovesForPieceId(roll5, 'red-1');
    expect(m5Red1).toHaveLength(1);
    expect(m5Red1[0].kind).toBe('climb_home');
    expect(m5Red1[0].to).toEqual({ zone: 'home', step: 5 });
  });

  it('công nhận thắng cuộc ngay khi đủ 4 quân ở các bậc (6, 5, 4, 3)', () => {
    const almostWon = withPieceLocations(createMatchState(cfg1), {
      'red-0': { zone: 'home', step: 6 },
      'red-1': { zone: 'home', step: 5 },
      'red-2': { zone: 'home', step: 4 },
      'red-3': { zone: 'home', step: 2 },
    });

    expect(hasPlayerWon(almostWon.pieces, 'red')).toBe(false);

    const rolled3 = rollFixed(almostWon, 3);
    const winMove = getLegalMovesForPieceId(rolled3, 'red-3')[0];
    expect(winMove).toBeDefined();
    expect(winMove.to).toEqual({ zone: 'home', step: 3 });

    const { nextState, winner } = applyMove(rolled3, winMove);
    expect(winner).toBe('red');
    expect(nextState.phase).toBe('finished');
    expect(nextState.winner).toBe('red');
  });

  it('chế độ 2 xúc xắc: cho phép đi tổng (2+3=5) vào bậc 5 từ cửa chuồng và không kẹt lượt khi viên thứ 2 bí', () => {
    const cfg2: GameConfig = { playerCount: 2, diceCount: 2, enableBlocking: true };

    // Từ cửa chuồng 55, đổ (2, 3) -> được chọn đi tổng 5 vào thẳng bậc 5
    const atGate = withPieceLocations(createMatchState(cfg2), {
      'red-0': { zone: 'track', trackIndex: 55 },
    });
    const roll23 = rollFixed(atGate, 2, 3);
    const gateMoves = getLegalMovesForPieceId(roll23, 'red-0');
    expect(gateMoves.map((m) => m.diceValueUsed).sort((a, b) => a - b)).toEqual([2, 3, 5]);
    const enter5 = gateMoves.find((m) => m.diceValueUsed === 5)!;
    expect(enter5.to).toEqual({ zone: 'home', step: 5 });

    // Đổ đôi (6, 6): chỉ đi được viên đầu để red-0 lên bậc 6, viên thứ 2 bị bí (red-1 ở ô 0 chặn xuất chuồng, red-2 bị chặn)
    const doubleTrap = withPieceLocations(createMatchState(cfg2), {
      'red-0': { zone: 'home', step: 5 },
      'red-1': { zone: 'track', trackIndex: 0 },
      'yellow-0': { zone: 'track', trackIndex: 3 }, // cản đường red-1 khi đi 6 bước
    });
    const roll66 = rollFixed(doubleTrap, 6, 6);
    const climb6 = getLegalMovesForPieceId(roll66, 'red-0')[0];
    expect(climb6.to).toEqual({ zone: 'home', step: 6 });

    const afterFirst6 = applyMove(roll66, climb6).nextState;
    expect(afterFirst6.phase).toBe('no_moves_passing');

    // Sau 1,5 giây tự giải phóng và vẫn giữ lượt thưởng thêm do đã đi được 1 viên của bộ đôi
    const resumed = advanceAfterNoMoves(afterFirst6);
    expect(resumed.phase).toBe('waiting_roll');
    expect(getCurrentPlayerColor(resumed)).toBe('red');
  });

  it('khi tắt cản đường vẫn cấm dừng đè lên quân cùng màu', () => {
    const cfgNoBlock: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: false };
    const state = withPieceLocations(createMatchState(cfgNoBlock), {
      'red-0': { zone: 'track', trackIndex: 10 },
      'red-1': { zone: 'track', trackIndex: 14 },
    });
    const rolled = rollFixed(state, 4);
    expect(getLegalMovesForPieceId(rolled, 'red-0')).toHaveLength(0);
  });
});

describe('Màu tùy chọn phòng Online & Bot AI', () => {
  it('tạo ván chơi theo đúng các màu người chơi chọn ở sảnh và sắp xếp ngược chiều kim đồng hồ', () => {
    const customState = createMatchState(
      { playerCount: 2, diceCount: 2, enableBlocking: true },
      ['green', 'blue'],
    );
    expect(customState.activePlayers).toEqual(['blue', 'green']);
    expect(customState.pieces).toHaveLength(8);
  });

  it('Bot AI ưu tiên đá quân đối thủ hơn nước đi thường', () => {
    const cfg: GameConfig = { playerCount: 2, diceCount: 1, enableBlocking: true };
    const state = withPieceLocations(createMatchState(cfg), {
      'red-0': { zone: 'track', trackIndex: 5 },
      'red-1': { zone: 'track', trackIndex: 18 },
      'yellow-0': { zone: 'track', trackIndex: 22 }, // red-1 đi 4 sẽ đá được yellow-0
    });
    const rolled = rollFixed(state, 4);
    const chosen = chooseBestBotMove(rolled);
    expect(chosen?.pieceId).toBe('red-1');
    expect(chosen?.capturedPieceId).toBe('yellow-0');
  });

  it('tính bảng xếp hạng cuối ván chính xác theo thứ tự thắng -> số quân về đích -> quãng đường', () => {
    const state = withPieceLocations(
      createMatchState({ playerCount: 3, diceCount: 2, enableBlocking: true }),
      {
        'red-0': { zone: 'home', step: 6 },
        'red-1': { zone: 'home', step: 5 },
        'red-2': { zone: 'home', step: 4 },
        'red-3': { zone: 'home', step: 3 },
        'blue-0': { zone: 'home', step: 5 },
        'blue-1': { zone: 'home', step: 4 },
        'yellow-0': { zone: 'track', trackIndex: 35 },
      },
    );

    const standings = computeMatchStandings(
      state.pieces,
      state.activePlayers,
      'red',
    );
    expect(standings.map((s) => s.color)).toEqual(['red', 'blue', 'yellow']);
    expect(standings[0].rank).toBe(1);
    expect(standings[0].isWinner).toBe(true);
    expect(standings[1].homeCount).toBe(2);
    expect(standings[2].homeCount).toBe(0);
  });
});
