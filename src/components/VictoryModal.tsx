import type { PlayerColor, RoomPlayerRecord } from '../types';
import type { PlayerStanding } from '../engine';
import { PLAYER_BOARD_CONFIG } from '../scene/boardCoords';
import { IconTrophy } from './Icons';

interface VictoryModalProps {
  winner: PlayerColor;
  standings: readonly PlayerStanding[];
  roomPlayers: readonly RoomPlayerRecord[];
  turnNumber: number;
  roomPin: string | null;
  isOnline: boolean;
  isHost: boolean;
  isBusy: boolean;
  onRematchSameRoom: () => void;
  onBackToLobbyOrSetup: () => void;
  onLeaveRoom?: () => void;
}

const RANK_BADGES = ['🥇', '🥈', '🥉', '4'];

export function VictoryModal({
  winner,
  standings,
  roomPlayers,
  turnNumber,
  roomPin,
  isOnline,
  isHost,
  isBusy,
  onRematchSameRoom,
  onBackToLobbyOrSetup,
  onLeaveRoom,
}: VictoryModalProps) {
  const winnerPalette = PLAYER_BOARD_CONFIG[winner].palette;
  const winnerSeat = isOnline
    ? roomPlayers.find((p) => p.color === winner)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng xếp hạng và chúc mừng chiến thắng"
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/75 bg-[#fcf7ee]/95 text-stone-800 shadow-[0_24px_60px_rgba(68,42,20,0.28)] backdrop-blur-xl">
        <div className="border-b border-stone-900/10 px-5 py-4 text-center">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ring-4 ring-white/70"
            style={{ backgroundColor: winnerPalette.cssHex }}
          >
            <IconTrophy className="h-8 w-8 text-amber-50" />
          </div>

          <p className="mt-2.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-700">
            Kết thúc ván đấu • {turnNumber} lượt
            {isOnline && roomPin ? ` • PIN ${roomPin}` : ''}
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-stone-900 sm:text-2xl">
            {winnerSeat
              ? `${winnerSeat.display_name} (${winnerPalette.labelVi}) thắng!`
              : `Đội ${winnerPalette.labelVi} chiến thắng!`}
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3.5">
          <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-stone-500">
            Bảng xếp hạng cuối ván
          </div>
          <div className="space-y-2">
            {standings.map((entry) => {
              const p = PLAYER_BOARD_CONFIG[entry.color].palette;
              const seat = isOnline
                ? roomPlayers.find((rp) => rp.color === entry.color)
                : undefined;
              const badge = RANK_BADGES[entry.rank - 1] ?? String(entry.rank);
              const detailText =
                entry.homeCount > 0
                  ? `${entry.homeCount}/4 về đích (bậc ${entry.homeSteps.join('-')})`
                  : `${entry.trackPiecesCount}/4 trên đường • ${entry.trackProgressSum} bước`;

              return (
                <div
                  key={entry.color}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 shadow-xs ${
                    entry.rank === 1
                      ? 'border-amber-400 bg-amber-100/80'
                      : 'border-stone-900/10 bg-white/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-900/8 text-sm font-black text-amber-800">
                      {badge}
                    </span>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-black/10"
                      style={{ backgroundColor: p.cssHex }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-stone-900">
                        {seat ? seat.display_name : `Đội ${p.labelVi}`}
                        {seat?.is_bot && (
                          <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-800">
                            Bot
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-stone-500">
                        {detailText}
                      </div>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full bg-stone-900/8 px-2 py-0.5 text-[10px] font-extrabold text-stone-700">
                    Hạng {entry.rank}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-stone-900/10 px-5 py-3.5">
          {!isOnline || isHost ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRematchSameRoom}
              className="min-h-12 w-full rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-stone-900 shadow-[0_6px_18px_rgba(217,119,6,0.34)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.98] disabled:opacity-50"
            >
              {isOnline
                ? 'Chơi ván mới (Giữ nguyên phòng)'
                : 'Chơi ván mới ngay'}
            </button>
          ) : (
            <div className="flex min-h-11 items-center justify-center rounded-2xl border border-amber-300 bg-amber-100/80 px-3 py-2 text-xs font-bold text-amber-900">
              Đang chờ chủ phòng bấm &quot;Chơi ván mới&quot;...
            </div>
          )}

          <div className="flex gap-2">
            {(!isOnline || isHost) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onBackToLobbyOrSetup}
                className="min-h-11 flex-1 rounded-2xl border border-stone-900/12 bg-white/80 px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-white disabled:opacity-45"
              >
                {isOnline ? 'Về sảnh đổi luật' : 'Đổi cấu hình'}
              </button>
            )}

            {isOnline && onLeaveRoom && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onLeaveRoom}
                className="min-h-11 flex-1 rounded-2xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-45"
              >
                Rời phòng
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
