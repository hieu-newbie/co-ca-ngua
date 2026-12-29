import { useState } from 'react';
import type { DiceCount, RoomConfigPayload } from '../types';
import { isSupabaseConfigured, SUPABASE_CONFIG_ERROR_VI } from '../services';
import { IconBook, IconGlobe } from './Icons';

interface OnlineHomeModalProps {
  initialName: string;
  initialPin: string;
  isReconnecting: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onCreateRoom: (displayName: string, config: RoomConfigPayload) => void;
  onJoinRoom: (displayName: string, pinCode: string) => void;
  onPlayOffline: () => void;
  onOpenRules: () => void;
}

export function OnlineHomeModal({
  initialName,
  initialPin,
  isReconnecting,
  isLoading,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onPlayOffline,
  onOpenRules,
}: OnlineHomeModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(
    initialPin.length === 6 ? 'join' : 'create',
  );
  const [displayName, setDisplayName] = useState(initialName);
  const [pinCode, setPinCode] = useState(initialPin);
  const [diceCount, setDiceCount] = useState<DiceCount>(2);
  const [enableBlocking, setEnableBlocking] = useState(true);

  const supabaseReady = isSupabaseConfigured();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseReady || isLoading) {
      return;
    }
    if (tab === 'create') {
      onCreateRoom(displayName, { diceCount, enableBlocking });
    } else {
      onJoinRoom(displayName, pinCode);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-stone-900/30 p-3 backdrop-blur-[3px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sảnh chính Cờ Cá Ngựa 3D Online"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/75 bg-[#fcf7ee]/92 p-4 text-stone-800 shadow-[0_24px_60px_rgba(68,42,20,0.24)] backdrop-blur-xl sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-700">
              <IconGlobe className="h-3.5 w-3.5" />
              <span>Cờ Cá Ngựa 3D Online</span>
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-stone-900">
              Chơi Online bằng mã PIN
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenRules}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-900/12 bg-white/80 px-3 py-1.5 text-xs font-bold text-stone-700 shadow-xs transition hover:bg-white"
          >
            <IconBook className="h-4 w-4 text-amber-700" />
            <span>Luật</span>
          </button>
        </div>

        {isReconnecting && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-100/80 px-3 py-2 text-xs font-bold text-amber-900">
            <span className="h-2 w-2 animate-ping rounded-full bg-amber-600" />
            <span>Đang khôi phục phiên chơi gần nhất...</span>
          </div>
        )}

        {!supabaseReady && (
          <div className="mb-3 rounded-2xl border border-amber-400/50 bg-amber-100/80 p-3 text-[11px] leading-relaxed text-amber-950">
            <div className="font-extrabold text-amber-900">
              Chưa cấu hình Supabase (.env)
            </div>
            <p className="mt-1 text-stone-700">{SUPABASE_CONFIG_ERROR_VI}</p>
            <p className="mt-1 text-stone-600">
              Bạn vẫn có thể bấm <strong>&quot;Chơi Offline (Cùng máy)&quot;</strong> bên dưới ngay bây giờ.
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="mb-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="player-display-name"
              className="mb-1 block text-xs font-bold text-stone-700"
            >
              Tên hiển thị của bạn
            </label>
            <input
              id="player-display-name"
              type="text"
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ví dụ: Minh, Linh, Tuấn..."
              className="min-h-11 w-full rounded-xl border border-stone-900/15 bg-white/85 px-3.5 py-2.5 text-sm font-semibold text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl border border-stone-900/10 bg-stone-900/6 p-1">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`min-h-10 rounded-lg py-2 text-xs font-extrabold transition ${
                tab === 'create'
                  ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Tạo phòng mới
            </button>
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`min-h-10 rounded-lg py-2 text-xs font-extrabold transition ${
                tab === 'join'
                  ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Vào bằng mã PIN
            </button>
          </div>

          {tab === 'create' ? (
            <div className="space-y-2.5 rounded-2xl border border-stone-900/10 bg-white/65 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-700">
                  Số xúc xắc
                </span>
                <div className="flex gap-1.5">
                  {([1, 2] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setDiceCount(cnt)}
                      className={`min-h-9 rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                        diceCount === cnt
                          ? 'bg-amber-400 text-stone-900 shadow-xs'
                          : 'bg-stone-900/8 text-stone-600 hover:bg-stone-900/14'
                      }`}
                    >
                      {cnt} viên
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-stone-700">
                    Luật cản đường
                  </div>
                  <div className="text-[10px] text-stone-500">
                    Cấm nhảy xuyên qua đầu quân khác
                  </div>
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
            </div>
          ) : (
            <div>
              <label
                htmlFor="room-pin-input"
                className="mb-1 block text-xs font-bold text-stone-700"
              >
                Nhập mã PIN phòng (6 chữ số)
              </label>
              <input
                id="room-pin-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinCode}
                onChange={(e) =>
                  setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="000000"
                className="w-full rounded-xl border border-stone-900/15 bg-white/90 px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.35em] text-amber-800 placeholder:text-stone-300 focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={!supabaseReady || isLoading}
            className="min-h-12 w-full rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-3 text-sm font-extrabold text-stone-900 shadow-[0_6px_18px_rgba(217,119,6,0.34)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:opacity-45"
          >
            {isLoading
              ? 'Đang xử lý...'
              : tab === 'create'
                ? 'Tạo phòng Online'
                : 'Vào phòng ngay'}
          </button>
        </form>

        <div className="my-3.5 flex items-center gap-3">
          <div className="h-px flex-1 bg-stone-900/12" />
          <span className="text-[11px] font-semibold text-stone-400">hoặc</span>
          <div className="h-px flex-1 bg-stone-900/12" />
        </div>

        <button
          type="button"
          onClick={onPlayOffline}
          className="min-h-11 w-full rounded-2xl border border-emerald-600/30 bg-emerald-600/12 px-4 py-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-600/20 active:scale-[0.98]"
        >
          Chơi Offline (2–4 người trên cùng máy)
        </button>
      </div>
    </div>
  );
}
