import type { GameMatchState, LegalMove } from '../types';
import { getStepsFromStart } from './boardTopology';
import { applyMove } from './gameState';
import { getAllLegalMoves } from './rules';

/**
 * Chọn nước đi tối ưu cho Bot AI (hàm thuần, dùng khi chủ phòng thêm Bot vào phòng online):
 * Thứ tự ưu tiên:
 * 1. Nước đi giành chiến thắng ngay lập tức.
 * 2. Đá quân đối thủ về chuồng.
 * 3. Lên bậc thang về đích / leo bậc cao hơn.
 * 4. Ra quân khỏi chuồng chờ.
 * 5. Đẩy quân gần cửa chuồng nhất tiến xa hơn.
 */
export function chooseBestBotMove(state: GameMatchState): LegalMove | null {
  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) {
    return null;
  }

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;

  for (const move of legalMoves) {
    let score = 0;

    // 1. Ưu tiên tuyệt đối nước thắng cuộc
    const simulated = applyMove(state, move);
    if (simulated.winner !== null) {
      return move;
    }

    // 2. Ưu tiên đá quân đối thủ
    if (move.capturedPieceId !== null) {
      score += 320;
    }

    // 3. Ưu tiên lên bậc hoặc leo bậc cao hơn
    if (move.kind === 'enter_home' && move.to.zone === 'home') {
      score += 220 + move.to.step * 24;
    } else if (move.kind === 'climb_home' && move.to.zone === 'home') {
      score += 180 + move.to.step * 22;
    } else if (move.kind === 'spawn') {
      score += 170;
    } else if (move.kind === 'track' && move.to.zone === 'track') {
      const dist = getStepsFromStart(move.color, move.to.trackIndex);
      score += 40 + dist * 2.2 + move.diceValueUsed * 3;
      // Ưu tiên nhẹ dừng đúng ô cửa chuồng (dist = 55)
      if (dist === 55) {
        score += 90;
      }
    }

    // Ưu tiên nhẹ dùng tổng 2 viên khi cùng mức điểm để giảm bị chặn
    if (move.usedDieIndices.length === 2) {
      score += 8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove;
}
