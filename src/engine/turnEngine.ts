import type { GameMatchState, LegalMove, MovePreviewMarker } from '../types';
import { getLegalMovesForPieceId } from './rules';

/**
 * Chuyển danh sách nước đi hợp lệ của quân đang chọn thành danh sách điểm đánh dấu
 * ô đích dự kiến để lớp 3D (`src/scene/`) hiển thị mà không cần biết luật chơi.
 */
export function buildMovePreviewMarkers(
  state: GameMatchState,
  pieceId: string | null,
): MovePreviewMarker[] {
  const moves = getLegalMovesForPieceId(state, pieceId);
  return moves.map((move: LegalMove) => ({
    moveId: move.id,
    color: move.color,
    location: move.to,
    isCapture: move.capturedPieceId !== null,
    label: move.labelVi,
  }));
}
