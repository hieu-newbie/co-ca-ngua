import { useEffect, useRef, useState } from 'react';
import type { RoomMessageRecord } from '../types';
import { PLAYER_BOARD_CONFIG } from '../scene/boardCoords';
import { IconChat, IconClose, IconSend } from './Icons';

interface QuickChatDrawerProps {
  messages: readonly RoomMessageRecord[];
  myPlayerId: string;
  onSendMessage: (content: string) => Promise<void>;
}

const QUICK_PHRASES: readonly string[] = [
  'Chơi hay quá! 👏',
  'Đá nhẹ thôi nha 😅',
  'Hên thế! 🎲',
  'Tới lượt bạn kìa!',
];

export function QuickChatDrawer({
  messages,
  myPlayerId,
  onSendMessage,
}: QuickChatDrawerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [seenCount, setSeenCount] = useState(messages.length);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = open ? 0 : Math.max(0, messages.length - seenCount);

  useEffect(() => {
    if (open) {
      setSeenCount(messages.length);
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, [open, messages.length]);

  const sendText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) {
      return;
    }
    setSending(true);
    try {
      await onSendMessage(trimmed);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(draft);
  };

  return (
    <aside className="pointer-events-none fixed right-3 top-24 z-40 flex flex-col items-end sm:right-5 sm:top-20">
      {/* Nút mở/đóng chat dạng kính mờ ấm (chuẩn 44x44px) */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Đóng khung chat' : 'Mở khung chat phòng'}
        className="pointer-events-auto relative flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-2xl border border-white/35 bg-stone-900/35 px-3 text-xs font-bold text-white shadow-[0_8px_22px_rgba(62,40,20,0.18)] backdrop-blur-md transition hover:bg-stone-900/45 active:scale-95"
      >
        {open ? (
          <IconClose className="h-4 w-4 text-amber-200" />
        ) : (
          <IconChat className="h-4 w-4 text-amber-200" />
        )}
        <span className="hidden sm:inline">{open ? 'Đóng chat' : 'Chat'}</span>
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="pointer-events-auto mt-2 flex h-72 max-h-[56dvh] w-72 max-w-[calc(100vw-1.5rem)] flex-col rounded-3xl border border-white/70 bg-[#fcf7ee]/92 text-xs text-stone-800 shadow-[0_20px_50px_rgba(54,34,16,0.24)] backdrop-blur-xl sm:h-80 sm:w-80">
          <div className="border-b border-stone-900/10 px-3.5 py-2.5 font-extrabold text-stone-800">
            Chat nhanh trong phòng
          </div>

          <div
            ref={scrollRef}
            className="flex-1 space-y-2 overflow-y-auto px-3 py-2"
          >
            {messages.length === 0 ? (
              <p className="py-6 text-center text-[11px] text-stone-500">
                Chưa có tin nhắn. Gửi lời chào tới mọi người!
              </p>
            ) : (
              messages.map((msg) => {
                const isMine = msg.player_id === myPlayerId;
                const dotColor = msg.color
                  ? PLAYER_BOARD_CONFIG[msg.color].palette.cssHex
                  : '#cfa026';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1 text-[10px] text-stone-500">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="font-bold">{msg.display_name}</span>
                    </div>
                    <div
                      className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-[11px] font-medium leading-snug shadow-xs ${
                        isMine
                          ? 'bg-amber-400/35 text-stone-900'
                          : 'bg-white/90 text-stone-800'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto border-t border-stone-900/10 px-2.5 py-1.5">
            {QUICK_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={sending}
                onClick={() => void sendText(phrase)}
                className="min-h-8 shrink-0 rounded-full border border-stone-900/10 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-amber-200/70"
              >
                {phrase}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-stone-900/10 p-2"
          >
            <input
              type="text"
              maxLength={200}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Nhắn tin..."
              className="min-h-11 flex-1 rounded-xl border border-stone-900/15 bg-white/85 px-3 py-1.5 text-xs font-medium text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Gửi tin nhắn"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 shadow-sm transition hover:brightness-105 disabled:opacity-40"
            >
              <IconSend className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
