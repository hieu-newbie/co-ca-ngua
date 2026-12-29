import type {
  DiceCount,
  DiceRollResult,
  GameMatchState,
  LegalMove,
  PieceState,
  PlayerColor,
} from './board';

export type AppMode = 'home' | 'offline' | 'online_lobby' | 'online_game';

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export type RealtimeConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export interface RoomConfigPayload {
  readonly diceCount: DiceCount;
  readonly enableBlocking: boolean;
}

export interface OnlineSyncAction {
  readonly seq: number;
  readonly type: 'start' | 'roll' | 'move' | 'auto_pass';
  readonly actorPlayerId: string;
  readonly actorColor: PlayerColor;
  readonly roll?: DiceRollResult;
  readonly move?: LegalMove;
  readonly capturedPiece?: PieceState | null;
  readonly timestamp: number;
}

export interface OnlineGameSnapshot {
  readonly matchState: GameMatchState;
  readonly lastAction: OnlineSyncAction;
}

export interface RoomRecord {
  readonly id: string;
  readonly pin_code: string;
  readonly host_id: string;
  readonly status: RoomStatus;
  readonly config: RoomConfigPayload;
  readonly game_state: OnlineGameSnapshot | null;
  readonly state_version: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface RoomPlayerRecord {
  readonly id: string;
  readonly room_id: string;
  readonly player_id: string;
  readonly display_name: string;
  readonly color: PlayerColor;
  readonly is_ready: boolean;
  readonly is_host: boolean;
  readonly is_bot: boolean;
  readonly joined_at: string;
}

export interface RoomMessageRecord {
  readonly id: string;
  readonly room_id: string;
  readonly player_id: string;
  readonly display_name: string;
  readonly color: PlayerColor | null;
  readonly content: string;
  readonly created_at: string;
}

export interface LocalPlayerIdentity {
  readonly playerId: string;
  readonly displayName: string;
}
