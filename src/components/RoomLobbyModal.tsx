import { useState } from 'react';
import {
  PLAYER_COLORS,
  type DiceCount,
  type PlayerColor,
  type RealtimeConnectionStatus,
  type RoomConfigPayload,
  type RoomPlayerRecord,
  type RoomRecord,
} from '../types';
import { PLAYER_BOARD_CONFIG } from '../scene/boardCoords';
import { buildInviteUrl } from '../services';
import {
  IconBot,
  IconCheck,
  IconClose,
  IconCopy,
  IconLeave,
  IconLink,
} from './Icons';

interface RoomLobbyModalProps {
  room: RoomRecord;
  players: readonly RoomPlayerRecord[];
  myPlayerId: string;
  connectionStatus: RealtimeConnectionStatus;
  isBusy: boolean;
  errorMessage: string | null;
  onUpdateConfig: (config: RoomConfigPayload) => void;
  onSelectColor: (color: PlayerColor) => void;
  onToggleReady: () => void;
  onAddBot: () => void;
  onRemoveBot: (botPlayerId: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onRefreshSync: () => void;
}

export function RoomLobbyModal({
  room,
  players,
  myPlayerId,
  connectionStatus,
  isBusy,
  errorMessage,
  onUpdateConfig,
  onSelectColor,
  onToggleReady,
  onAddBot,
  onRemoveBot,
  onStartMatch,
  onLeaveRoom,
  onRefreshSync,
}: RoomLobbyModalProps) {
  const [copiedType, setCopiedType] = useState<'pin' | 'link' | null>(null);

  const me = players.find((p) => p.player_id === myPlayerId);
  const isHost = room.host_id === myPlayerId;
  const takenColorMap = new Map<PlayerColor, RoomPlayerRecord>();
  players.forEach((p) => takenColorMap.set(p.color, p));

  const allGuestsReady = players
    .filter((p) => !p.is_host && !p.is_bot)
    .every((p) => p.is_ready);
  const canStart = isHost && players.length >= 2 && allGuestsReady && !isBusy;

  const copyText = async (text: string, kind: 'pin' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-stone-900/30 p-3 backdrop-blur-[3px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sảnh chờ phòng chơi"
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-3xl border border-white/75 bg-[#fcf7ee]/94 text-stone-800 shadow-[0_24px_60px_rgba(68,42,20,0.24)] backdrop-blur-xl">
        {/* Header mã PIN + Copy */}
        <div className="border-b border-stone-900/10 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-700">
                  Sảnh chờ phòng
                </span>
                <ConnectionDot status={connectionStatus} onRefresh={onRefreshSync} />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xs font-semibold text-stone-500">
                  Mã PIN:
                </span>
                <span className="font-mono text-2xl font-black tracking-[0.22em] text-amber-800">
                  {room.pin_code}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:flex-row">
              <button
                type="button"
                onClick={() => void copyText(room.pin_code, 'pin')}
                className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-amber-400/50 bg-amber-100/90 px-3 py-1.5 text-[11px] font-extrabold text-amber-900 transition hover:bg-amber-200/80"
              >
                {copiedType === 'pin' ? (
                  <IconCheck className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'pin' ? 'Đã copy' : 'Copy PIN'}</span>
              </button>

              <button
                type="button"
                onClick={() => void copyText(buildInviteUrl(room.pin_code), 'link')}
                className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-stone-900/12 bg-white/85 px-3 py-1.5 text-[11px] font-bold text-stone-700 transition hover:bg-white"
              >
                {copiedType === 'link' ? (
                  <IconCheck className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <IconLink className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'link' ? 'Đã copy' : 'Link mời'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMessage && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              {errorMessage}
            </div>
          )}

          {/* 4 vị trí màu quân */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-stone-700">
                Người chơi trong phòng ({players.length}/4)
              </span>
              {isHost && players.length < 4 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onAddBot}
                  className="flex min-h-9 items-center gap-1 rounded-xl border border-sky-500/35 bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-800 transition hover:bg-sky-100 disabled:opacity-40"
                >
                  <IconBot className="h-3.5 w-3.5" />
                  <span>+ Thêm Bot AI</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PLAYER_COLORS.map((color) => {
                const occupant = takenColorMap.get(color);
                const palette = PLAYER_BOARD_CONFIG[color].palette;
                const isMine = occupant?.player_id === myPlayerId;

                if (occupant) {
                  return (
                    <div
                      key={color}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 shadow-xs ${
                        isMine
                          ? 'border-amber-400 bg-amber-50/90'
                          : 'border-stone-900/10 bg-white/80'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-7 w-7 shrink-0 rounded-xl shadow-inner ring-2 ring-black/10"
                          style={{ backgroundColor: palette.cssHex }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-extrabold text-stone-900">
                            <span className="truncate">{occupant.display_name}</span>
                            {isMine && (
                              <span className="text-[10px] font-bold text-amber-700">
                                (Bạn)
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="font-semibold text-stone-500">
                              {palette.labelVi}
                            </span>
                            {occupant.is_host && (
                              <span className="rounded bg-amber-200/80 px-1.5 py-0.2 font-bold text-amber-900">
                                Chủ phòng
                              </span>
                            )}
                            {occupant.is_bot && (
                              <span className="rounded bg-sky-100 px-1.5 py-0.2 font-bold text-sky-800">
                                Bot AI
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {occupant.is_ready || occupant.is_host ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            Sẵn sàng
                          </span>
                        ) : (
                          <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                            Đang chờ
                          </span>
                        )}

                        {isHost && occupant.is_bot && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRemoveBot(occupant.player_id)}
                            title="Xóa Bot khỏi phòng"
                            className="rounded-lg bg-rose-100 p-1 text-rose-700 hover:bg-rose-200"
                          >
                            <IconClose className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={color}
                    type="button"
                    disabled={isBusy || !me}
                    onClick={() => onSelectColor(color)}
                    className="flex min-h-14 items-center justify-between rounded-2xl border border-dashed border-stone-900/20 bg-white/45 p-2.5 text-left transition hover:border-amber-500 hover:bg-white/80 disabled:opacity-45"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-7 w-7 rounded-xl opacity-60"
                        style={{ backgroundColor: palette.cssHex }}
                      />
                      <div>
                        <div className="text-xs font-bold text-stone-700">
                          Màu {palette.labelVi}
                        </div>
                        <div className="text-[10px] text-stone-500">
                          Chạm để chọn màu này
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold text-amber-700">
                      Trống
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cấu hình luật phòng */}
          <div className="rounded-2xl border border-stone-900/10 bg-white/70 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-stone-700">
                Cấu hình luật phòng
              </span>
              {!isHost && (
                <span className="text-[10px] font-medium text-stone-500">
                  Do chủ phòng điều chỉnh
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-stone-600">
                  Xúc xắc:
                </span>
                {([1, 2] as readonly DiceCount[]).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={!isHost || isBusy}
                    onClick={() =>
                      onUpdateConfig({ ...room.config, diceCount: cnt })
                    }
                    className={`min-h-9 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                      room.config.diceCount === cnt
                        ? 'bg-amber-400 text-stone-900 shadow-xs'
                        : 'bg-stone-900/8 text-stone-600'
                    } disabled:cursor-default`}
                  >
                    {cnt} viên
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!isHost || isBusy}
                onClick={() =>
                  onUpdateConfig({
                    ...room.config,
                    enableBlocking: !room.config.enableBlocking,
                  })
                }
                className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition ${
                  room.config.enableBlocking
                    ? 'border-emerald-500/40 bg-emerald-100 text-emerald-800'
                    : 'border-stone-900/12 bg-stone-900/6 text-stone-600'
                } disabled:cursor-default`}
              >
                Cản đường: {room.config.enableBlocking ? 'BẬT' : 'TẮT'}
              </button>
            </div>
          </div>
        </div>

        {/* Footer hành động */}
        <div className="flex items-center gap-2 border-t border-stone-900/10 px-5 py-3.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onLeaveRoom}
            className="flex min-h-11 items-center gap-1.5 rounded-2xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-45"
          >
            <IconLeave className="h-4 w-4" />
            <span>Rời phòng</span>
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartMatch}
              className="min-h-12 flex-1 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-stone-900 shadow-[0_6px_18px_rgba(217,119,6,0.34)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:opacity-45"
            >
              {players.length < 2
                ? 'Cần ít nhất 2 người / Bot'
                : !allGuestsReady
                  ? 'Chờ mọi người Sẵn sàng...'
                  : 'Bắt đầu trận đấu'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy || !me}
              onClick={onToggleReady}
              className={`min-h-12 flex-1 rounded-2xl px-4 py-2.5 text-sm font-extrabold shadow-md transition active:scale-[0.98] disabled:opacity-45 ${
                me?.is_ready
                  ? 'border border-emerald-500/45 bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80'
                  : 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white hover:brightness-105'
              }`}
            >
              {me?.is_ready ? 'Đã sẵn sàng (Bấm để hủy)' : 'Bấm Sẵn sàng'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ConnectionDot({
  status,
  onRefresh,
}: {
  status: RealtimeConnectionStatus;
  onRefresh: () => void;
}) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Online
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onRefresh}
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 underline"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
      {status === 'connecting' ? 'Đang kết nối...' : 'Mất kết nối • Tải lại'}
    </button>
  );
}
