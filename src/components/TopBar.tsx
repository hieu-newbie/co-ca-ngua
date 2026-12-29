import type {
  AppMode,
  CameraViewMode,
  GameConfig,
  PlayerColor,
  RealtimeConnectionStatus,
} from '../types';
import { PLAYER_BOARD_CONFIG } from '../scene/boardCoords';
import {
  IconBook,
  IconCrownStar,
  IconCube3D,
  IconGlobe,
  IconHash,
  IconLeave,
  IconReset,
  IconTopDown2D,
  IconVolumeOff,
  IconVolumeOn,
} from './Icons';

interface TopBarProps {
  appMode: AppMode;
  config: GameConfig;
  activeTurnColor: PlayerColor;
  roomPin: string | null;
  connectionStatus: RealtimeConnectionStatus;
  cameraViewMode: CameraViewMode;
  showIndexLabels: boolean;
  soundEnabled: boolean;
  statusMessage: string | null;
  onChangeCameraView: (mode: CameraViewMode) => void;
  onToggleIndexLabels: () => void;
  onToggleSound: () => void;
  onOpenRules: () => void;
  onOpenSetupOrHome: () => void;
  onLeaveOnlineRoom: () => void;
  onRefreshSync: () => void;
}

const CREAM_PILL_BTN =
  'toy-btn flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#f2dec0] bg-[#fffaf0]/95 px-3 text-xs font-extrabold text-amber-950 shadow-[0_3px_0_#dcc39c,0_8px_18px_rgba(128,84,32,0.14)] backdrop-blur-md active:shadow-[0_1px_0_#dcc39c]';

export function TopBar({
  appMode,
  config,
  activeTurnColor,
  roomPin,
  connectionStatus,
  cameraViewMode,
  showIndexLabels,
  soundEnabled,
  statusMessage,
  onChangeCameraView,
  onToggleIndexLabels,
  onToggleSound,
  onOpenRules,
  onOpenSetupOrHome,
  onLeaveOnlineRoom,
  onRefreshSync,
}: TopBarProps) {
  const isOnline = appMode === 'online_game' || appMode === 'online_lobby';
  const activePalette = PLAYER_BOARD_CONFIG[activeTurnColor].palette;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 safe-top safe-x">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-1.5 sm:gap-2.5">
        {/* Top-Left: Thẻ bo góc tròn kem sữa vui tươi */}
        <div className="pointer-events-auto flex min-h-11 min-w-0 items-center gap-2.5 rounded-[24px] border-2 border-[#f2dec0] bg-[#fffaf0]/95 px-3 py-1.5 text-amber-950 shadow-[0_4px_0_#dcc39c,0_10px_22px_rgba(128,84,32,0.14)] backdrop-blur-md sm:px-3.5">
          <span
            className={`inline-block h-3 w-3 shrink-0 rounded-full border-2 border-white shadow-sm ${
              isOnline
                ? connectionStatus === 'connected'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                  : 'animate-pulse bg-amber-400'
                : 'bg-[#ffbc1f] shadow-[0_0_8px_rgba(255,188,31,0.85)]'
            }`}
          />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <h1 className="font-toy truncate text-sm font-extrabold tracking-tight text-amber-950 sm:text-[15px]">
                Cờ Cá Ngựa
              </h1>
              {isOnline && roomPin && (
                <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-black text-amber-900">
                  {roomPin}
                </span>
              )}
            </div>
            <p className="hidden text-[11px] font-bold text-amber-800/80 sm:block">
              {isOnline ? 'Online Realtime' : 'Offline'} • {config.playerCount}{' '}
              người • {config.diceCount} xúc xắc •{' '}
              {config.enableBlocking ? 'Cản đường: Bật' : 'Cản đường: Tắt'}
            </p>
          </div>
        </div>

        {/* Top-Right: Các nút tròn mập kiểu Nintendo */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            aria-label={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            aria-pressed={soundEnabled}
            className={`toy-btn flex h-11 w-11 items-center justify-center rounded-full border-2 backdrop-blur-md ${
              soundEnabled
                ? 'border-[#f2dec0] bg-[#fffaf0]/95 text-amber-900 shadow-[0_3px_0_#dcc39c,0_8px_18px_rgba(128,84,32,0.14)] active:shadow-[0_1px_0_#dcc39c]'
                : 'border-[#ebd8bc] bg-[#f7ecdc]/85 text-amber-700/50 shadow-[0_2px_0_#dcc39c]'
            }`}
          >
            {soundEnabled ? (
              <IconVolumeOn className="h-4 w-4" />
            ) : (
              <IconVolumeOff className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            title="Xem luật chơi"
            aria-label="Xem luật chơi"
            className={CREAM_PILL_BTN}
          >
            <IconBook className="h-4 w-4 shrink-0 text-amber-600" />
            <span className="hidden md:inline">Luật</span>
          </button>

          {appMode === 'offline' && (
            <button
              type="button"
              onClick={onOpenSetupOrHome}
              title="Cấu hình ván / Chuyển sang Online"
              aria-label="Cấu hình ván mới"
              className={CREAM_PILL_BTN}
            >
              <IconReset className="h-4 w-4 shrink-0 text-sky-600" />
              <span className="hidden md:inline">Ván mới</span>
            </button>
          )}

          {appMode === 'online_game' && (
            <button
              type="button"
              onClick={onLeaveOnlineRoom}
              title="Rời phòng về sảnh chính"
              aria-label="Rời phòng"
              className="toy-btn flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 border-rose-300 bg-rose-50/95 px-3 text-xs font-extrabold text-rose-700 shadow-[0_3px_0_#f4a6b1,0_8px_18px_rgba(190,40,60,0.14)] backdrop-blur-md active:shadow-[0_1px_0_#f4a6b1]"
            >
              <IconLeave className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">Rời phòng</span>
            </button>
          )}

          {appMode === 'home' && (
            <button
              type="button"
              onClick={onOpenSetupOrHome}
              title="Mở sảnh Online"
              aria-label="Mở sảnh Online"
              className={`hidden sm:flex ${CREAM_PILL_BTN}`}
            >
              <IconGlobe className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="hidden md:inline">Sảnh</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleIndexLabels}
            title="Hiện/ẩn chỉ số 56 ô đường đi (0–55)"
            aria-label="Hiện hoặc ẩn số ô"
            className={`toy-btn hidden h-11 min-w-11 items-center justify-center gap-1 rounded-full border-2 px-3 text-xs font-extrabold backdrop-blur-md sm:flex ${
              showIndexLabels
                ? 'border-amber-400 bg-gradient-to-b from-[#ffe26a] to-[#ffb703] text-amber-950 shadow-[0_3px_0_#d48600] active:shadow-[0_1px_0_#d48600]'
                : 'border-[#f2dec0] bg-[#fffaf0]/95 text-amber-900 shadow-[0_3px_0_#dcc39c,0_8px_18px_rgba(128,84,32,0.14)] active:shadow-[0_1px_0_#dcc39c]'
            }`}
          >
            <IconHash className="h-4 w-4 shrink-0" />
            <span className="hidden lg:inline">Số ô</span>
          </button>

          {/* Nút đổi góc 3D / 2D gọn trên mobile */}
          <button
            type="button"
            onClick={() =>
              onChangeCameraView(cameraViewMode === '3d' ? '2d' : '3d')
            }
            title={
              cameraViewMode === '3d'
                ? 'Chuyển sang góc nhìn 2D từ trên xuống'
                : 'Chuyển sang góc nhìn nghiêng 3D'
            }
            aria-label="Đổi góc camera 3D và 2D"
            className="toy-btn flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#f4b400] bg-gradient-to-b from-[#ffe26a] to-[#ffb703] px-3 text-xs font-black text-amber-950 shadow-[0_3px_0_#d48600,0_8px_18px_rgba(217,119,6,0.28)] active:shadow-[0_1px_0_#d48600] sm:hidden"
          >
            {cameraViewMode === '3d' ? (
              <>
                <IconCube3D className="h-4 w-4 shrink-0" />
                <span>3D</span>
              </>
            ) : (
              <>
                <IconTopDown2D className="h-4 w-4 shrink-0" />
                <span>2D</span>
              </>
            )}
          </button>

          {/* Cụm nút 3D (nổi bật vàng nắng) / 2D bo tròn mập */}
          <div
            className="hidden items-center gap-1 rounded-full border-2 border-[#f2dec0] bg-[#fffaf0]/95 p-1 shadow-[0_3px_0_#dcc39c,0_8px_18px_rgba(128,84,32,0.14)] backdrop-blur-md sm:flex"
            role="group"
            aria-label="Chuyển góc nhìn camera"
          >
            <button
              type="button"
              onClick={() => onChangeCameraView('3d')}
              className={`toy-btn flex h-9 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-xs font-black ${
                cameraViewMode === '3d'
                  ? 'border border-[#efb000] bg-gradient-to-b from-[#ffe473] to-[#ffb703] text-amber-950 shadow-[0_2px_0_#cc7d00]'
                  : 'text-amber-800/80 hover:bg-amber-100/70 hover:text-amber-950'
              }`}
            >
              <IconCube3D className="h-3.5 w-3.5" />
              <span>3D</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeCameraView('2d')}
              className={`toy-btn flex h-9 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-xs font-black ${
                cameraViewMode === '2d'
                  ? 'border border-[#efb000] bg-gradient-to-b from-[#ffe473] to-[#ffb703] text-amber-950 shadow-[0_2px_0_#cc7d00]'
                  : 'text-amber-800/80 hover:bg-amber-100/70 hover:text-amber-950'
              }`}
            >
              <IconTopDown2D className="h-3.5 w-3.5" />
              <span>2D</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cảnh báo mất kết nối Realtime */}
      {appMode === 'online_game' &&
        (connectionStatus === 'reconnecting' ||
          connectionStatus === 'disconnected') && (
          <div className="pointer-events-auto mt-2 flex justify-center">
            <button
              type="button"
              onClick={onRefreshSync}
              className="toy-btn flex min-h-11 items-center gap-2 rounded-full border-2 border-rose-300 bg-[#fff5f6]/95 px-4 py-1.5 text-xs font-extrabold text-rose-700 shadow-[0_3px_0_#f4a6b1,0_8px_18px_rgba(190,40,60,0.18)] backdrop-blur-md"
            >
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
              <span>Mất kết nối Realtime — Bấm để đồng bộ lại</span>
            </button>
          </div>
        )}

      {/* Top-Center: Banner vương miện/ngôi sao dễ thương màu vàng kem ấm */}
      {statusMessage && (
        <div className="mt-2 flex justify-center">
          <div
            style={{
              borderColor: activePalette.cssHex,
              boxShadow: `0 4px 0 ${activePalette.cssHex}44, 0 8px 20px ${activePalette.cssHex}30`,
            }}
            className="flex max-w-[92vw] items-center gap-2 rounded-full border-2 bg-[#fff9e6]/95 px-4 py-1.5 text-xs font-extrabold text-amber-950 backdrop-blur-md transition-colors duration-300 sm:max-w-xl sm:text-[13px]"
          >
            <IconCrownStar
              className="h-4 w-4 shrink-0"
              style={{ color: activePalette.cssHex }}
            />
            <span
              className="h-3 w-3 shrink-0 rounded-full border-2 border-white shadow-sm"
              style={{ backgroundColor: activePalette.cssHex }}
            />
            <span className="font-toy truncate">{statusMessage}</span>
          </div>
        </div>
      )}
    </header>
  );
}
