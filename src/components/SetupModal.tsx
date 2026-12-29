import { useState } from 'react';
import type { DiceCount, GameConfig, PlayerCount } from '../types';
import { getActiveColorsForPlayerCount } from '../engine';
import { PLAYER_BOARD_CONFIG } from '../scene/boardCoords';
import { IconBook, IconClose, IconGlobe } from './Icons';

interface SetupModalProps {
  initialConfig: GameConfig;
  canCancel: boolean;
  onStartMatch: (config: GameConfig) => void;
  onClose?: () => void;
  onOpenRules: () => void;
  onBackToOnline: () => void;
}

const PLAYER_OPTIONS: readonly PlayerCount[] = [2, 3, 4];
const DICE_OPTIONS: readonly DiceCount[] = [1, 2];

export function SetupModal({
  initialConfig,
  canCancel,
  onStartMatch,
  onClose,
  onOpenRules,
  onBackToOnline,
}: SetupModalProps) {
  const [playerCount, setPlayerCount] = useState<PlayerCount>(
    initialConfig.playerCount,
  );
  const [diceCount, setDiceCount] = useState<DiceCount>(
    initialConfig.diceCount,
  );
  const [enableBlocking, setEnableBlocking] = useState<boolean>(
    initialConfig.enableBlocking,
  );

  const previewColors = getActiveColorsForPlayerCount(playerCount);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-stone-900/30 p-3 backdrop-blur-[3px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cấu hình ván chơi Cờ Cá Ngựa 3D Offline"
    >
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/75 bg-[#fcf7ee]/94 p-4 text-stone-800 shadow-[0_24px_60px_rgba(68,42,20,0.24)] backdrop-blur-xl sm:p-5">
        {canCancel && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900/8 text-stone-600 transition hover:bg-stone-900/15"
          >
            <IconClose className="h-4 w-4" />
          </button>
        )}

        <div className="mb-4">
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-700">
            Cờ Cá Ngựa 3D • Chơi Offline
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-stone-900">
            Cấu hình ván đấu cùng máy
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Tùy chỉnh số người chơi, chế độ xúc xắc và luật cản đường trước khi vào ván.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-stone-700">
              Số người chơi
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PLAYER_OPTIONS.map((count) => {
                const selected = playerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPlayerCount(count)}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-center text-xs font-extrabold transition ${
                      selected
                        ? 'border-amber-500 bg-amber-100/90 text-amber-900 shadow-xs'
                        : 'border-stone-900/10 bg-white/70 text-stone-600 hover:bg-white'
                    }`}
                  >
                    {count} người
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {previewColors.map((color) => {
                const p = PLAYER_BOARD_CONFIG[color].palette;
                return (
                  <span
                    key={color}
                    className="inline-flex items-center gap-1.5 rounded-full border border-stone-900/10 bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-stone-700"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: p.cssHex }}
                    />
                    {p.labelVi}
                  </span>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-extrabold text-stone-700">
              Chế độ xúc xắc
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DICE_OPTIONS.map((count) => {
                const selected = diceCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setDiceCount(count)}
                    className={`rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-amber-500 bg-amber-100/85 text-stone-900 shadow-xs'
                        : 'border-stone-900/10 bg-white/70 text-stone-600 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{count} xúc xắc</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-stone-500">
                      {count === 1
                        ? 'Ra quân & thêm lượt khi đổ 1 hoặc 6'
                        : 'Có 1 hoặc 6 để ra quân • Đi tổng hoặc tách 2 viên • Đổ đôi thêm lượt'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone-900/10 bg-white/70 px-3.5 py-3">
            <div>
              <div className="text-xs font-extrabold text-stone-800">
                Luật cản đường
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-stone-500">
                {enableBlocking
                  ? 'Đang BẬT: không được nhảy qua đầu quân bất kỳ đang đứng trên đường đi.'
                  : 'Đang TẮT: được phép nhảy vượt qua các quân đứng giữa đường vòng ngoài.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enableBlocking}
              onClick={() => setEnableBlocking((prev) => !prev)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                enableBlocking ? 'bg-emerald-600' : 'bg-stone-300'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  enableBlocking ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenRules}
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border border-stone-900/12 bg-white/80 px-3.5 py-3 text-xs font-bold text-stone-700 transition hover:bg-white"
            >
              <IconBook className="h-4 w-4 text-amber-700" />
              <span>Luật</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onStartMatch({ playerCount, diceCount, enableBlocking })
              }
              className="min-h-12 flex-1 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-3 text-sm font-extrabold text-stone-900 shadow-[0_6px_18px_rgba(217,119,6,0.34)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.98]"
            >
              Bắt đầu ván Offline
            </button>
          </div>

          <button
            type="button"
            onClick={onBackToOnline}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-amber-500/35 bg-amber-100/70 py-2 text-xs font-extrabold text-amber-900 transition hover:bg-amber-200/70"
          >
            <IconGlobe className="h-4 w-4" />
            <span>Quay lại sảnh Online (Mã PIN)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
