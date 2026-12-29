import { useState } from 'react';
import type {
  DiceValue,
  GameMatchState,
  LegalMove,
  PieceState,
  PlayerColor,
  RoomPlayerRecord,
} from '../types';
import { countHomePieces, getCurrentPlayerColor } from '../engine';
import { PLAYER_BOARD_CONFIG, formatLocationVi } from '../scene/boardCoords';
import { IconDice, IconHorseJump, IconSliders } from './Icons';

interface OnlineControlContext {
  readonly players: readonly RoomPlayerRecord[];
  readonly myPlayerId: string;
  readonly isMyTurn: boolean;
  readonly isSubmitting: boolean;
}

interface ControlDockProps {
  matchState: GameMatchState;
  movablePieceIds: readonly string[];
  selectedPiece: PieceState | undefined;
  selectedPieceMoves: readonly LegalMove[];
  fixedDiceValues: readonly [DiceValue | null, DiceValue | null];
  onlineContext: OnlineControlContext | null;
  onRollDice: () => void;
  onSelectPiece: (pieceId: string) => void;
  onExecuteMove: (move: LegalMove) => void;
  onChangeFixedDie: (dieIndex: 0 | 1, value: DiceValue | null) => void;
}

const DICE_FACES: readonly DiceValue[] = [1, 2, 3, 4, 5, 6];

export function ControlDock({
  matchState,
  movablePieceIds,
  selectedPiece,
  selectedPieceMoves,
  fixedDiceValues,
  onlineContext,
  onRollDice,
  onSelectPiece,
  onExecuteMove,
  onChangeFixedDie,
}: ControlDockProps) {
  const [showTestDice, setShowTestDice] = useState(false);

  const currentColor: PlayerColor = getCurrentPlayerColor(matchState);
  const currentPalette = PLAYER_BOARD_CONFIG[currentColor].palette;
  const { phase, diceTokens, config } = matchState;

  const isOnline = onlineContext !== null;
  const canActThisTurn = isOnline
    ? onlineContext.isMyTurn && !onlineContext.isSubmitting
    : true;

  const currentSeat = isOnline
    ? onlineContext.players.find((p) => p.color === currentColor)
    : undefined;
  const currentTurnDisplayName = currentSeat
    ? `${currentSeat.display_name} (${currentPalette.shortVi})`
    : `Đội ${currentPalette.labelVi}`;

  const isWaitingRoll = phase === 'waiting_roll';
  const isRolling = phase === 'rolling';
  const isSelectingMove = phase === 'selecting_move';
  const isAnimating = phase === 'animating_move';
  const isNoMovesPassing = phase === 'no_moves_passing';
  const isFinished = phase === 'finished';

  const hasFixedOverride =
    !isOnline &&
    (fixedDiceValues[0] !== null ||
      (config.diceCount === 2 && fixedDiceValues[1] !== null));

  return (
    <section className="pointer-events-none fixed inset-x-0 bottom-0 z-20 safe-bottom safe-x">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
        {/* Khay chọn trước số xúc xắc (chế độ test Offline — thẻ kem sữa bo tròn mập) */}
        {!isOnline && showTestDice && (
          <div className="pointer-events-auto rounded-[24px] border-2 border-[#f2dec0] bg-[#fffaf0]/96 p-3.5 text-xs text-amber-950 shadow-[0_5px_0_#dcc39c,0_14px_30px_rgba(128,84,32,0.18)] backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-toy text-sm font-extrabold text-amber-950">
                Chọn trước số xúc xắc (Test Offline)
              </span>
              <button
                type="button"
                onClick={() => {
                  onChangeFixedDie(0, null);
                  onChangeFixedDie(1, null);
                }}
                className="min-h-9 rounded-full bg-amber-100 px-3 text-[11px] font-extrabold text-amber-800 hover:bg-amber-200"
              >
                Về ngẫu nhiên
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <DieFacePickerRow
                label="Viên 1"
                value={fixedDiceValues[0]}
                onChange={(val) => onChangeFixedDie(0, val)}
              />
              {config.diceCount === 2 && (
                <DieFacePickerRow
                  label="Viên 2"
                  value={fixedDiceValues[1]}
                  onChange={(val) => onChangeFixedDie(1, val)}
                />
              )}
            </div>
          </div>
        )}

        {/* Bottom Panel: Thẻ đồ chơi bo tròn lớn màu kem sữa ấm áp kiểu Nintendo */}
        <div className="pointer-events-auto rounded-[30px] border-2 border-white/90 bg-[#fff9ee]/92 p-3 shadow-[0_6px_0_#dfc8a4,0_18px_38px_rgba(128,82,28,0.2)] backdrop-blur-md sm:p-3.5">
          {/* Hàng 1: Các thẻ đội bo tròn (icon tròn + điểm 0/4) & kết quả xúc xắc */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {matchState.activePlayers.map((color) => {
                const p = PLAYER_BOARD_CONFIG[color].palette;
                const isTurn = color === currentColor && !isFinished;
                const homeCount = countHomePieces(matchState.pieces, color);
                const seat = isOnline
                  ? onlineContext.players.find((rp) => rp.color === color)
                  : undefined;
                const isMe = Boolean(
                  isOnline &&
                    seat &&
                    seat.player_id === onlineContext.myPlayerId,
                );
                const seatLabel = seat
                  ? seat.display_name.slice(0, 10)
                  : p.shortVi;

                return (
                  <div
                    key={color}
                    style={
                      isTurn
                        ? {
                            borderColor: p.cssHex,
                            boxShadow: `0 2px 0 ${p.cssHex}38, 0 4px 12px ${p.cssHex}28`,
                          }
                        : undefined
                    }
                    className={`flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-extrabold transition ${
                      isTurn
                        ? 'bg-white text-amber-950'
                        : 'border-[#efe0c4] bg-[#f8eedb] text-amber-900/80'
                    }`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border-2 border-white shadow-sm"
                      style={{ backgroundColor: p.cssHex }}
                    />
                    <span className="max-w-[76px] truncate">{seatLabel}</span>
                    {isMe && (
                      <span className="text-[10px] font-black text-amber-600">
                        (Bạn)
                      </span>
                    )}
                    <span className="rounded-full bg-amber-950/8 px-1.5 py-0.2 text-[11px] font-black text-amber-900/75">
                      {homeCount}/4
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {matchState.bonusTurnEarned && !isFinished && (
                <span className="rounded-full border-2 border-amber-300 bg-[#ffea8a] px-2.5 py-0.5 text-[11px] font-black text-amber-950 shadow-sm">
                  +1 lượt
                </span>
              )}
              {diceTokens.length > 0 && (
                <div className="flex items-center gap-1 rounded-full border-2 border-[#efe0c4] bg-[#f8eedb] px-2 py-0.5">
                  {diceTokens.map((token) => (
                    <span
                      key={token.index}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-lg border text-xs font-black shadow-sm transition ${
                        token.used
                          ? 'border-amber-200/70 bg-amber-100/50 text-amber-800/40 line-through'
                          : 'border-amber-200 bg-white text-amber-950'
                      }`}
                    >
                      {token.value}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Hàng 2: Khu vực nút hành động chính mập, nẩy nhẹ kiểu Nintendo */}
          {isWaitingRoll || isRolling ? (
            isOnline && !onlineContext.isMyTurn ? (
              <div className="flex min-h-13 items-center justify-center gap-2 rounded-[22px] border-2 border-[#efe0c4] bg-[#fdf4e3] px-4 py-2 text-xs font-extrabold text-amber-900">
                <span
                  className="h-3 w-3 animate-pulse rounded-full border-2 border-white shadow-sm"
                  style={{ backgroundColor: currentPalette.cssHex }}
                />
                <span className="truncate">
                  {isRolling
                    ? `${currentTurnDisplayName} đang tung xúc xắc...`
                    : currentSeat?.is_bot
                      ? `${currentSeat.display_name} đang chuẩn bị tung...`
                      : `Đang chờ ${currentTurnDisplayName} tung xúc xắc...`}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRolling || !canActThisTurn}
                  onClick={onRollDice}
                  className="toy-btn font-toy flex min-h-13 flex-1 items-center justify-center gap-2 rounded-[22px] border-2 border-[#ffe985] bg-gradient-to-b from-[#ffe259] via-[#ffb703] to-[#f48c06] px-4 py-2.5 text-[15px] font-extrabold text-amber-950 shadow-[0_5px_0_#c76b00,0_12px_26px_rgba(244,140,6,0.36)] active:shadow-[0_1px_0_#c76b00] disabled:opacity-55 sm:text-base"
                >
                  <IconDice className="h-5 w-5 shrink-0" />
                  <span className="truncate">
                    {isRolling || onlineContext?.isSubmitting
                      ? 'Đang tung xúc xắc...'
                      : isOnline
                        ? 'Đến lượt bạn! Tung xúc xắc'
                        : `Tung xúc xắc — Đội ${currentPalette.labelVi}`}
                  </span>
                  {hasFixedOverride && !isRolling && (
                    <span className="rounded-full bg-amber-950/15 px-2 py-0.5 text-[10px] font-black">
                      Test
                    </span>
                  )}
                </button>

                {!isOnline && (
                  <button
                    type="button"
                    onClick={() => setShowTestDice((prev) => !prev)}
                    aria-expanded={showTestDice}
                    aria-label="Chọn trước số xúc xắc để kiểm thử"
                    title="Chọn trước số xúc xắc để kiểm thử"
                    className={`toy-btn flex h-13 w-13 shrink-0 items-center justify-center rounded-[20px] border-2 ${
                      showTestDice || hasFixedOverride
                        ? 'border-amber-400 bg-gradient-to-b from-[#ffe26a] to-[#ffb703] text-amber-950 shadow-[0_4px_0_#c76b00] active:shadow-[0_1px_0_#c76b00]'
                        : 'border-[#ecd8b8] bg-[#fff5e2] text-amber-900 shadow-[0_4px_0_#d8be96] active:shadow-[0_1px_0_#d8be96]'
                    }`}
                  >
                    <IconSliders className="h-5 w-5" />
                  </button>
                )}
              </div>
            )
          ) : isSelectingMove ? (
            isOnline && !onlineContext.isMyTurn ? (
              <div className="flex min-h-13 items-center justify-center gap-2 rounded-[22px] border-2 border-[#efe0c4] bg-[#fdf4e3] px-4 py-2 text-xs font-extrabold text-amber-900">
                <span
                  className="h-3 w-3 animate-pulse rounded-full border-2 border-white shadow-sm"
                  style={{ backgroundColor: currentPalette.cssHex }}
                />
                <span className="truncate">
                  {currentSeat?.is_bot
                    ? `${currentSeat.display_name} đang chọn nước đi...`
                    : `Đang chờ ${currentTurnDisplayName} chọn quân...`}
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-amber-900">
                      Quân:
                    </span>
                    {movablePieceIds.map((pieceId) => {
                      const piece = matchState.pieces.find(
                        (p) => p.id === pieceId,
                      );
                      if (!piece) {
                        return null;
                      }
                      const selected = piece.id === selectedPiece?.id;
                      return (
                        <button
                          key={piece.id}
                          type="button"
                          disabled={!canActThisTurn}
                          onClick={() => onSelectPiece(piece.id)}
                          className={`toy-btn flex h-11 min-w-11 items-center justify-center rounded-2xl border-2 px-3 text-xs font-black ${
                            selected
                              ? 'border-[#ffe473] bg-gradient-to-b from-[#ffe259] to-[#ffb703] text-amber-950 shadow-[0_3px_0_#cc7d00] active:shadow-[0_1px_0_#cc7d00]'
                              : 'border-[#ecd8b8] bg-[#fff5e2] text-amber-900 shadow-[0_3px_0_#d8be96] active:shadow-[0_1px_0_#d8be96]'
                          }`}
                        >
                          #{piece.pieceIndex + 1}
                        </button>
                      );
                    })}
                  </div>

                  {selectedPiece && (
                    <span className="rounded-full border border-[#efe0c4] bg-white px-3 py-1 text-[11px] font-extrabold text-amber-900 shadow-xs">
                      {formatLocationVi(selectedPiece.location)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedPieceMoves.map((move) => {
                    const isCapture = move.capturedPieceId !== null;
                    return (
                      <button
                        key={move.id}
                        type="button"
                        disabled={!canActThisTurn}
                        onClick={() => onExecuteMove(move)}
                        className={`toy-btn font-toy flex min-h-12 flex-1 min-w-[124px] items-center justify-center gap-1.5 rounded-[20px] border-2 px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-45 sm:text-sm ${
                          isCapture
                            ? 'border-rose-300 bg-gradient-to-b from-[#ff6b6b] to-[#e03131] shadow-[0_4px_0_#a61e24,0_10px_20px_rgba(224,49,49,0.28)] active:shadow-[0_1px_0_#a61e24]'
                            : 'border-emerald-300 bg-gradient-to-b from-[#40d97c] to-[#1ca350] shadow-[0_4px_0_#137538,0_10px_20px_rgba(28,163,80,0.28)] active:shadow-[0_1px_0_#137538]'
                        }`}
                      >
                        <IconHorseJump className="h-4 w-4 shrink-0" />
                        <span>{move.labelVi}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          ) : isNoMovesPassing ? (
            <div className="flex min-h-13 items-center justify-center gap-2 rounded-[22px] border-2 border-amber-300 bg-[#fff5d6] px-4 py-2 text-xs font-extrabold text-amber-900">
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-amber-500" />
              <span>Không có nước đi hợp lệ — tự chuyển lượt sau 1,5 giây...</span>
            </div>
          ) : isAnimating ? (
            <div className="flex min-h-13 items-center justify-center gap-2 rounded-[22px] border-2 border-[#efe0c4] bg-[#fdf4e3] px-4 py-2 text-xs font-extrabold text-amber-900">
              <span>Chú ngựa đang tung tăng di chuyển...</span>
            </div>
          ) : (
            <div className="font-toy flex min-h-12 items-center justify-center rounded-[22px] border-2 border-amber-300 bg-[#fff5d6] px-4 py-2 text-sm font-extrabold text-amber-900">
              Ván đấu đã kết thúc!
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface DieFacePickerRowProps {
  label: string;
  value: DiceValue | null;
  onChange: (value: DiceValue | null) => void;
}

function DieFacePickerRow({ label, value, onChange }: DieFacePickerRowProps) {
  return (
    <div className="flex items-center justify-between gap-1.5">
      <span className="w-11 shrink-0 text-[11px] font-extrabold text-amber-900/75">
        {label}:
      </span>
      <div className="flex flex-1 items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`min-h-9 rounded-xl px-2.5 text-[11px] font-extrabold transition ${
            value === null
              ? 'bg-[#ffb703] text-amber-950 shadow-[0_2px_0_#cc7d00]'
              : 'bg-[#f4e6ce] text-amber-900 hover:bg-[#ecd8b8]'
          }`}
        >
          Auto
        </button>
        {DICE_FACES.map((face) => (
          <button
            key={face}
            type="button"
            onClick={() => onChange(face)}
            className={`min-h-9 flex-1 rounded-xl text-center text-xs font-black transition ${
              value === face
                ? 'bg-[#ffb703] text-amber-950 shadow-[0_2px_0_#cc7d00]'
                : 'bg-[#f4e6ce] text-amber-900 hover:bg-[#ecd8b8]'
            }`}
          >
            {face}
          </button>
        ))}
      </div>
    </div>
  );
}
