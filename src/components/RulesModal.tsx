import type { GameConfig } from '../types';
import { VIETNAM_RULES_GUIDE } from '../engine';
import { IconClose } from './Icons';

interface RulesModalProps {
  activeConfig: GameConfig;
  onClose: () => void;
}

export function RulesModal({ activeConfig, onClose }: RulesModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Hướng dẫn luật Cờ Cá Ngựa Việt Nam"
    >
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-3xl border border-white/75 bg-[#fcf7ee]/95 text-stone-800 shadow-[0_24px_60px_rgba(68,42,20,0.26)] backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-stone-900/10 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-stone-900 sm:text-lg">
              Luật Cờ Cá Ngựa Việt Nam
            </h2>
            <p className="text-[11px] font-medium text-stone-500">
              Cấu hình hiện tại: {activeConfig.playerCount} người •{' '}
              {activeConfig.diceCount} xúc xắc • Cản đường:{' '}
              {activeConfig.enableBlocking ? 'BẬT' : 'TẮT'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng luật"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900/8 text-stone-600 transition hover:bg-stone-900/15"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {VIETNAM_RULES_GUIDE.map((item, idx) => (
            <div
              key={item.title}
              className="rounded-2xl border border-stone-900/8 bg-white/80 p-3 shadow-xs"
            >
              <h3 className="text-xs font-extrabold text-amber-800">
                {idx + 1}. {item.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="border-t border-stone-900/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 w-full rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 py-2.5 text-xs font-extrabold text-stone-900 shadow-sm transition hover:brightness-105"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
