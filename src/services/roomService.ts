import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  GameConfig,
  LocalPlayerIdentity,
  OnlineGameSnapshot,
  PlayerColor,
  PlayerCount,
  RealtimeConnectionStatus,
  RoomConfigPayload,
  RoomMessageRecord,
  RoomPlayerRecord,
  RoomRecord,
  RoomStatus,
} from '../types';
import { createMatchState } from '../engine';
import {
  SUPABASE_CONFIG_ERROR_VI,
  getSupabaseClient,
  isSupabaseConfigured,
} from './supabaseClient';

export type RoomServiceErrorCode =
  | 'NOT_CONFIGURED'
  | 'INVALID_INPUT'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_ALREADY_PLAYING'
  | 'COLOR_TAKEN'
  | 'VERSION_CONFLICT'
  | 'NETWORK_ERROR';

export class RoomServiceError extends Error {
  readonly code: RoomServiceErrorCode;

  constructor(code: RoomServiceErrorCode, message: string) {
    super(message);
    this.name = 'RoomServiceError';
    this.code = code;
  }
}

export interface RoomBundle {
  readonly room: RoomRecord;
  readonly players: readonly RoomPlayerRecord[];
  readonly messages: readonly RoomMessageRecord[];
}

export interface JoinRoomResult extends RoomBundle {
  readonly reconnected: boolean;
}

/**
 * Thứ tự ưu tiên chọn màu tự động để 2 người chơi ngồi đối diện nhau (Đỏ <-> Vàng).
 */
const AUTO_COLOR_PRIORITY: readonly PlayerColor[] = [
  'red',
  'yellow',
  'blue',
  'green',
];

function assertConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new RoomServiceError('NOT_CONFIGURED', SUPABASE_CONFIG_ERROR_VI);
  }
}

function generatePinCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function pickNextFreeColor(
  players: readonly RoomPlayerRecord[],
): PlayerColor | null {
  const taken = new Set(players.map((p) => p.color));
  return AUTO_COLOR_PRIORITY.find((c) => !taken.has(c)) ?? null;
}

function mapSupabaseError(err: { message?: string; code?: string }): RoomServiceError {
  const msg = err.message ?? '';
  if (msg.includes('ROOM_FULL')) {
    return new RoomServiceError(
      'ROOM_FULL',
      'Phòng đã đầy (tối đa 4 người chơi).',
    );
  }
  if (msg.includes('ROOM_ALREADY_PLAYING')) {
    return new RoomServiceError(
      'ROOM_ALREADY_PLAYING',
      'Phòng này đang trong trận hoặc đã kết thúc, không thể vào thêm.',
    );
  }
  if (msg.includes('ROOM_NOT_FOUND')) {
    return new RoomServiceError(
      'ROOM_NOT_FOUND',
      'Không tìm thấy phòng chơi tương ứng.',
    );
  }
  if (err.code === '23505' && msg.includes('uq_room_players_room_color')) {
    return new RoomServiceError(
      'COLOR_TAKEN',
      'Màu quân này vừa có người chọn, hãy chọn màu khác.',
    );
  }
  if (msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')) {
    return new RoomServiceError(
      'NETWORK_ERROR',
      'Mất kết nối mạng tới Supabase. Vui lòng kiểm tra Internet và thử lại.',
    );
  }
  return new RoomServiceError(
    'NETWORK_ERROR',
    msg || 'Không thể kết nối tới máy chủ phòng chơi.',
  );
}

export async function fetchRoomBundle(roomId: string): Promise<RoomBundle> {
  assertConfigured();
  const sb = getSupabaseClient();

  const [roomRes, playersRes, messagesRes] = await Promise.all([
    sb.from('rooms').select('*').eq('id', roomId).maybeSingle(),
    sb
      .from('room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true }),
    sb
      .from('room_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .limit(80),
  ]);

  if (roomRes.error) {
    throw mapSupabaseError(roomRes.error);
  }
  if (!roomRes.data) {
    throw new RoomServiceError(
      'ROOM_NOT_FOUND',
      'Phòng chơi không còn tồn tại hoặc đã bị giải tán.',
    );
  }
  if (playersRes.error) {
    throw mapSupabaseError(playersRes.error);
  }
  if (messagesRes.error) {
    throw mapSupabaseError(messagesRes.error);
  }

  return {
    room: roomRes.data as RoomRecord,
    players: (playersRes.data ?? []) as RoomPlayerRecord[],
    messages: (messagesRes.data ?? []) as RoomMessageRecord[],
  };
}

/**
 * Tạo phòng mới với mã PIN 6 chữ số duy nhất và đặt người tạo làm chủ phòng.
 */
export async function createOnlineRoom(
  identity: LocalPlayerIdentity,
  config: RoomConfigPayload,
): Promise<RoomBundle> {
  assertConfigured();
  const name = identity.displayName.trim();
  if (name.length < 1) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Vui lòng nhập tên hiển thị trước khi tạo phòng.',
    );
  }

  const sb = getSupabaseClient();
  let createdRoom: RoomRecord | null = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const pinCode = generatePinCode();
    const { data, error } = await sb
      .from('rooms')
      .insert({
        pin_code: pinCode,
        host_id: identity.playerId,
        status: 'waiting',
        config,
        game_state: null,
        state_version: 0,
      })
      .select('*')
      .single();

    if (!error && data) {
      createdRoom = data as RoomRecord;
      break;
    }

    // Nếu trùng mã PIN (23505) thì thử sinh mã mới
    if (error?.code === '23505') {
      continue;
    }
    throw mapSupabaseError(error ?? {});
  }

  if (!createdRoom) {
    throw new RoomServiceError(
      'NETWORK_ERROR',
      'Không thể tạo mã PIN mới lúc này. Vui lòng thử lại.',
    );
  }

  const { error: playerError } = await sb.from('room_players').insert({
    room_id: createdRoom.id,
    player_id: identity.playerId,
    display_name: name,
    color: 'red',
    is_ready: true,
    is_host: true,
    is_bot: false,
  });

  if (playerError) {
    // Dọn phòng trống nếu không thêm được chủ phòng
    await sb.from('rooms').delete().eq('id', createdRoom.id);
    throw mapSupabaseError(playerError);
  }

  return fetchRoomBundle(createdRoom.id);
}

/**
 * Vào phòng bằng mã PIN 6 số:
 * - Nếu người chơi đã từng có ghế trong phòng (F5/rớt mạng) -> tự động khôi phục đúng ghế.
 * - Nếu là người mới -> kiểm tra phòng tồn tại, chưa bắt đầu và chưa đủ 4 người.
 */
export async function joinRoomByPin(
  rawPin: string,
  identity: LocalPlayerIdentity,
): Promise<JoinRoomResult> {
  assertConfigured();
  const pinCode = rawPin.replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(pinCode)) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Mã PIN phải gồm đúng 6 chữ số.',
    );
  }

  const name = identity.displayName.trim();
  if (name.length < 1) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Vui lòng nhập tên hiển thị trước khi vào phòng.',
    );
  }

  const sb = getSupabaseClient();
  const { data: roomData, error: roomErr } = await sb
    .from('rooms')
    .select('*')
    .eq('pin_code', pinCode)
    .maybeSingle();

  if (roomErr) {
    throw mapSupabaseError(roomErr);
  }
  if (!roomData) {
    throw new RoomServiceError(
      'ROOM_NOT_FOUND',
      `Không tìm thấy phòng với mã PIN ${pinCode}. Hãy kiểm tra lại mã mời.`,
    );
  }

  const room = roomData as RoomRecord;
  const bundle = await fetchRoomBundle(room.id);

  // Kiểm tra người chơi đã có ghế sẵn trong phòng chưa (khôi phục phiên sau F5 / mất mạng)
  const existingSeat = bundle.players.find(
    (p) => p.player_id === identity.playerId,
  );
  if (existingSeat) {
    if (room.status === 'waiting' && existingSeat.display_name !== name) {
      await sb
        .from('room_players')
        .update({ display_name: name })
        .eq('id', existingSeat.id);
      const refreshed = await fetchRoomBundle(room.id);
      return { ...refreshed, reconnected: true };
    }
    return { ...bundle, reconnected: true };
  }

  if (room.status !== 'waiting') {
    throw new RoomServiceError(
      'ROOM_ALREADY_PLAYING',
      room.status === 'playing'
        ? `Phòng ${pinCode} đã bắt đầu chơi, không thể vào thêm.`
        : `Phòng ${pinCode} đã kết thúc ván đấu.`,
    );
  }

  if (bundle.players.length >= 4) {
    throw new RoomServiceError(
      'ROOM_FULL',
      `Phòng ${pinCode} đã đầy (4/4 người chơi).`,
    );
  }

  const nextColor = pickNextFreeColor(bundle.players);
  if (!nextColor) {
    throw new RoomServiceError(
      'ROOM_FULL',
      `Phòng ${pinCode} đã hết màu trống.`,
    );
  }

  const { error: insertErr } = await sb.from('room_players').insert({
    room_id: room.id,
    player_id: identity.playerId,
    display_name: name,
    color: nextColor,
    is_ready: false,
    is_host: false,
    is_bot: false,
  });

  if (insertErr) {
    throw mapSupabaseError(insertErr);
  }

  const updated = await fetchRoomBundle(room.id);
  return { ...updated, reconnected: false };
}

/**
 * Thử tự động kết nối lại phòng gần nhất sau khi F5 (trả về null nếu phiên không còn hợp lệ).
 */
export async function tryReconnectRoom(
  pinCode: string,
  playerId: string,
): Promise<RoomBundle | null> {
  if (!isSupabaseConfigured() || !/^\d{6}$/.test(pinCode)) {
    return null;
  }
  const sb = getSupabaseClient();
  const { data: roomData, error } = await sb
    .from('rooms')
    .select('*')
    .eq('pin_code', pinCode)
    .maybeSingle();

  if (error || !roomData) {
    return null;
  }

  const bundle = await fetchRoomBundle((roomData as RoomRecord).id);
  const seated = bundle.players.some((p) => p.player_id === playerId);
  return seated ? bundle : null;
}

export async function updateRoomConfig(
  roomId: string,
  config: RoomConfigPayload,
): Promise<void> {
  assertConfigured();
  const sb = getSupabaseClient();
  const { error } = await sb
    .from('rooms')
    .update({ config })
    .eq('id', roomId)
    .eq('status', 'waiting');
  if (error) {
    throw mapSupabaseError(error);
  }
}

export async function updatePlayerColor(
  roomId: string,
  playerId: string,
  color: PlayerColor,
): Promise<void> {
  assertConfigured();
  const sb = getSupabaseClient();
  const { error } = await sb
    .from('room_players')
    .update({ color })
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) {
    throw mapSupabaseError(error);
  }
}

export async function updatePlayerReady(
  roomId: string,
  playerId: string,
  isReady: boolean,
): Promise<void> {
  assertConfigured();
  const sb = getSupabaseClient();
  const { error } = await sb
    .from('room_players')
    .update({ is_ready: isReady })
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) {
    throw mapSupabaseError(error);
  }
}

export async function addBotToRoom(
  roomId: string,
  currentPlayers: readonly RoomPlayerRecord[],
): Promise<void> {
  assertConfigured();
  if (currentPlayers.length >= 4) {
    throw new RoomServiceError('ROOM_FULL', 'Phòng đã đủ 4 ghế.');
  }
  const color = pickNextFreeColor(currentPlayers);
  if (!color) {
    throw new RoomServiceError('ROOM_FULL', 'Phòng đã hết màu trống.');
  }

  const botNumber = currentPlayers.filter((p) => p.is_bot).length + 1;
  const botId = `bot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const sb = getSupabaseClient();
  const { error } = await sb.from('room_players').insert({
    room_id: roomId,
    player_id: botId,
    display_name: `Bot AI #${botNumber}`,
    color,
    is_ready: true,
    is_host: false,
    is_bot: true,
  });
  if (error) {
    throw mapSupabaseError(error);
  }
}

export async function removePlayerFromRoom(
  room: RoomRecord,
  players: readonly RoomPlayerRecord[],
  targetPlayerId: string,
): Promise<void> {
  assertConfigured();
  const sb = getSupabaseClient();

  if (room.status !== 'waiting') {
    // Trong lúc đang chơi không xóa ghế trong DB để người chơi còn có thể F5 quay lại
    return;
  }

  const { error: delErr } = await sb
    .from('room_players')
    .delete()
    .eq('room_id', room.id)
    .eq('player_id', targetPlayerId);
  if (delErr) {
    throw mapSupabaseError(delErr);
  }

  // Nếu chủ phòng rời đi -> chuyển quyền chủ phòng cho người thật kế tiếp, hoặc xóa phòng trống
  if (targetPlayerId === room.host_id) {
    const remainingHumans = players.filter(
      (p) => !p.is_bot && p.player_id !== targetPlayerId,
    );
    if (remainingHumans.length === 0) {
      await sb.from('rooms').delete().eq('id', room.id);
    } else {
      const nextHost = remainingHumans[0];
      await Promise.all([
        sb
          .from('rooms')
          .update({ host_id: nextHost.player_id })
          .eq('id', room.id),
        sb
          .from('room_players')
          .update({ is_host: true, is_ready: true })
          .eq('id', nextHost.id),
      ]);
    }
  }
}

/**
 * Chủ phòng bắt đầu trận đấu online: tạo `GameMatchState` khớp chính xác các màu đã chọn.
 */
export async function startOnlineMatch(
  room: RoomRecord,
  players: readonly RoomPlayerRecord[],
): Promise<RoomRecord> {
  assertConfigured();
  if (players.length < 2) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Cần tối thiểu 2 người (hoặc thêm Bot AI) để bắt đầu ván đấu.',
    );
  }

  const unready = players.filter((p) => !p.is_host && !p.is_bot && !p.is_ready);
  if (unready.length > 0) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Vẫn còn người chơi chưa bấm "Sẵn sàng".',
    );
  }

  const seatedColors = players.map((p) => p.color);
  const fullConfig: GameConfig = {
    playerCount: players.length as PlayerCount,
    diceCount: room.config.diceCount,
    enableBlocking: room.config.enableBlocking,
  };
  const initialMatchState = createMatchState(fullConfig, seatedColors);
  const firstColor = initialMatchState.activePlayers[0];
  const firstSeat = players.find((p) => p.color === firstColor);

  const snapshot: OnlineGameSnapshot = {
    matchState: {
      ...initialMatchState,
      lastEventMessage: `Trận đấu bắt đầu! Lượt của ${firstSeat?.display_name ?? firstColor}`,
    },
    lastAction: {
      seq: 1,
      type: 'start',
      actorPlayerId: room.host_id,
      actorColor: firstColor,
      timestamp: Date.now(),
    },
  };

  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from('rooms')
    .update({
      status: 'playing',
      game_state: snapshot,
      state_version: room.state_version + 1,
    })
    .eq('id', room.id)
    .eq('state_version', room.state_version)
    .select('*')
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!data) {
    throw new RoomServiceError(
      'VERSION_CONFLICT',
      'Trạng thái phòng vừa thay đổi, vui lòng thử lại.',
    );
  }
  return data as RoomRecord;
}

/**
 * Ghi trạng thái trận đấu lên Supabase với khóa lạc quan `state_version`
 * để chặn bấm đúp và tránh ghi đè chéo giữa các thiết bị.
 */
export async function commitOnlineSnapshot(
  roomId: string,
  expectedVersion: number,
  snapshot: OnlineGameSnapshot,
  status: RoomStatus,
): Promise<{ committed: boolean; room?: RoomRecord }> {
  assertConfigured();
  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from('rooms')
    .update({
      game_state: snapshot,
      status,
      state_version: expectedVersion + 1,
    })
    .eq('id', roomId)
    .eq('state_version', expectedVersion)
    .select('*')
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!data) {
    return { committed: false };
  }
  return { committed: true, room: data as RoomRecord };
}

export async function resetOnlineRoomToLobby(
  room: RoomRecord,
): Promise<void> {
  assertConfigured();
  const sb = getSupabaseClient();
  const { error } = await sb
    .from('rooms')
    .update({
      status: 'waiting',
      game_state: null,
      state_version: room.state_version + 1,
    })
    .eq('id', room.id);
  if (error) {
    throw mapSupabaseError(error);
  }

  await sb
    .from('room_players')
    .update({ is_ready: false })
    .eq('room_id', room.id)
    .eq('is_host', false)
    .eq('is_bot', false);
}

/**
 * Chủ phòng bấm "Chơi ván mới" ngay sau khi kết thúc: giữ nguyên phòng, mã PIN,
 * danh sách người chơi, màu quân, cấu hình luật và lịch sử chat.
 */
export async function startRematchInSameRoom(
  room: RoomRecord,
  players: readonly RoomPlayerRecord[],
): Promise<RoomRecord> {
  assertConfigured();
  if (players.length < 2) {
    throw new RoomServiceError(
      'INVALID_INPUT',
      'Cần tối thiểu 2 người chơi trong phòng để bắt đầu ván mới.',
    );
  }

  const seatedColors = players.map((p) => p.color);
  const fullConfig: GameConfig = {
    playerCount: players.length as PlayerCount,
    diceCount: room.config.diceCount,
    enableBlocking: room.config.enableBlocking,
  };
  const freshMatch = createMatchState(fullConfig, seatedColors);
  const firstColor = freshMatch.activePlayers[0];
  const firstSeat = players.find((p) => p.color === firstColor);
  const nextSeq = (room.game_state?.lastAction.seq ?? 0) + 1;

  const snapshot: OnlineGameSnapshot = {
    matchState: {
      ...freshMatch,
      lastEventMessage: `Ván mới bắt đầu! Lượt của ${firstSeat?.display_name ?? firstColor}`,
    },
    lastAction: {
      seq: nextSeq,
      type: 'start',
      actorPlayerId: room.host_id,
      actorColor: firstColor,
      timestamp: Date.now(),
    },
  };

  const sb = getSupabaseClient();
  const { data, error } = await sb
    .from('rooms')
    .update({
      status: 'playing',
      game_state: snapshot,
      state_version: room.state_version + 1,
    })
    .eq('id', room.id)
    .eq('state_version', room.state_version)
    .select('*')
    .maybeSingle();

  if (error) {
    throw mapSupabaseError(error);
  }
  if (!data) {
    throw new RoomServiceError(
      'VERSION_CONFLICT',
      'Trạng thái phòng vừa thay đổi, vui lòng thử lại.',
    );
  }
  return data as RoomRecord;
}

export async function sendRoomChatMessage(
  roomId: string,
  playerId: string,
  displayName: string,
  color: PlayerColor | null,
  rawContent: string,
): Promise<void> {
  assertConfigured();
  const content = rawContent.trim().slice(0, 200);
  if (!content) {
    return;
  }
  const sb = getSupabaseClient();
  const { error } = await sb.from('room_messages').insert({
    room_id: roomId,
    player_id: playerId,
    display_name: displayName,
    color,
    content,
  });
  if (error) {
    throw mapSupabaseError(error);
  }
}

export interface RoomSubscriptionCallbacks {
  onRoomUpdate: (room: RoomRecord) => void;
  onRoomDeleted: () => void;
  onPlayersChanged: () => void;
  onNewMessage: (message: RoomMessageRecord) => void;
  onStatusChange: (status: RealtimeConnectionStatus) => void;
}

/**
 * Đăng ký kênh Supabase Realtime theo phòng:
 * - Cập nhật ngay lập tức khi có người vào/rời phòng, đổi màu, sẵn sàng, tung xúc xắc, đi quân hoặc nhắn chat.
 */
export function subscribeToOnlineRoom(
  roomId: string,
  callbacks: RoomSubscriptionCallbacks,
): () => void {
  const sb = getSupabaseClient();
  callbacks.onStatusChange('connecting');

  const channel: RealtimeChannel = sb
    .channel(`room_sync:${roomId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`,
      },
      (payload) => {
        if (payload.new) {
          callbacks.onRoomUpdate(payload.new as RoomRecord);
        }
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`,
      },
      () => {
        callbacks.onRoomDeleted();
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_players',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        callbacks.onPlayersChanged();
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'room_messages',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        if (payload.new) {
          callbacks.onNewMessage(payload.new as RoomMessageRecord);
        }
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onStatusChange('connected');
      } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') {
        callbacks.onStatusChange('reconnecting');
      } else if (status === 'CLOSED') {
        callbacks.onStatusChange('disconnected');
      }
    });

  return () => {
    void sb.removeChannel(channel);
  };
}
