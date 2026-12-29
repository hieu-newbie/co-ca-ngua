import type { LocalPlayerIdentity } from '../types';

const KEY_PLAYER_ID = 'cocangua_player_id_v1';
const KEY_DISPLAY_NAME = 'cocangua_display_name_v1';
const KEY_ACTIVE_PIN = 'cocangua_active_pin_v1';

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage ở chế độ riêng tư nghiêm ngặt
  }
}

function safeRemoveStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Bỏ qua
  }
}

function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreatePlayerId(): string {
  const existing = safeGetStorage(KEY_PLAYER_ID);
  if (existing && existing.length >= 6) {
    return existing;
  }
  const created = generatePlayerId();
  safeSetStorage(KEY_PLAYER_ID, created);
  return created;
}

export function getSavedDisplayName(): string {
  return safeGetStorage(KEY_DISPLAY_NAME) ?? '';
}

export function saveDisplayName(name: string): string {
  const trimmed = name.trim().slice(0, 24);
  safeSetStorage(KEY_DISPLAY_NAME, trimmed);
  return trimmed;
}

export function getLocalPlayerIdentity(displayName: string): LocalPlayerIdentity {
  return {
    playerId: getOrCreatePlayerId(),
    displayName: saveDisplayName(displayName),
  };
}

export function getSavedActivePin(): string | null {
  const pin = safeGetStorage(KEY_ACTIVE_PIN);
  return pin && /^\d{6}$/.test(pin) ? pin : null;
}

export function saveActivePin(pinCode: string): void {
  if (/^\d{6}$/.test(pinCode)) {
    safeSetStorage(KEY_ACTIVE_PIN, pinCode);
  }
}

export function clearSavedActivePin(): void {
  safeRemoveStorage(KEY_ACTIVE_PIN);
}

export function getInvitePinFromUrl(): string | null {
  try {
    const url = new URL(window.location.href);
    const queryPin = url.searchParams.get('pin')?.trim() ?? '';
    if (/^\d{6}$/.test(queryPin)) {
      return queryPin;
    }
    // Hỗ trợ cả đường dẫn đẹp dạng /room/123456 khi deploy SPA trên Vercel
    const pathMatch = url.pathname.match(/\/room\/(\d{6})\/?$/);
    return pathMatch ? pathMatch[1] : null;
  } catch {
    return null;
  }
}

export function buildInviteUrl(pinCode: string): string {
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/\/room\/\d{6}\/?$/, '/');
  url.search = '';
  url.hash = '';
  url.searchParams.set('pin', pinCode);
  return url.toString();
}

export function clearInvitePinFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    const hasQueryPin = url.searchParams.has('pin');
    const hasRoomPath = /\/room\/\d{6}\/?$/.test(url.pathname);
    if (hasQueryPin || hasRoomPath) {
      url.searchParams.delete('pin');
      if (hasRoomPath) {
        url.pathname = url.pathname.replace(/\/room\/\d{6}\/?$/, '/');
      }
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Bỏ qua nếu không sửa được history
  }
}
