export type PlayerColor = 'red' | 'blue' | 'yellow' | 'green';

export const PLAYER_COLORS: readonly PlayerColor[] = [
  'red',
  'blue',
  'yellow',
  'green',
] as const;

export type PlayerCount = 2 | 3 | 4;

export type DiceValue = 1 | 2 | 3 | 4 | 5 | 6;

export type DiceCount = 1 | 2;

export type CameraViewMode = '3d' | '2d';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GridPoint {
  readonly gx: number;
  readonly gz: number;
}

export interface TileCoord {
  readonly gx: number;
  readonly gz: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type PieceLocation =
  | {
      readonly zone: 'stable';
      readonly slotIndex: number;
    }
  | {
      readonly zone: 'track';
      readonly trackIndex: number;
    }
  | {
      readonly zone: 'home';
      readonly step: number;
    };

export interface PieceState {
  readonly id: string;
  readonly color: PlayerColor;
  readonly pieceIndex: number;
  readonly location: PieceLocation;
}

export interface MoveStep {
  readonly location: PieceLocation;
  readonly position: Vec3;
  readonly facingYaw: number;
}

export interface DiceRollResult {
  readonly values: readonly DiceValue[];
  readonly total: number;
  readonly diceCount: DiceCount;
}

export interface PlayerPalette {
  readonly labelVi: string;
  readonly shortVi: string;
  readonly primaryHex: number;
  readonly darkHex: number;
  readonly lightHex: number;
  readonly cssHex: string;
  readonly cssLight: string;
  readonly cssRing: string;
}

export interface PlayerBoardConfig {
  readonly color: PlayerColor;
  readonly startIndex: number;
  readonly homeEntryIndex: number;
  readonly cornerSignX: 1 | -1;
  readonly cornerSignZ: 1 | -1;
  readonly homeAxis: 'x' | 'z';
  readonly homeSign: 1 | -1;
  readonly palette: PlayerPalette;
}

export interface GameConfig {
  readonly playerCount: PlayerCount;
  readonly diceCount: DiceCount;
  readonly enableBlocking: boolean;
}

export interface DieToken {
  readonly index: 0 | 1;
  readonly value: DiceValue;
  readonly used: boolean;
}

export type MoveKind = 'spawn' | 'track' | 'enter_home' | 'climb_home';

export interface LegalMove {
  readonly id: string;
  readonly pieceId: string;
  readonly color: PlayerColor;
  readonly kind: MoveKind;
  readonly from: PieceLocation;
  readonly to: PieceLocation;
  readonly usedDieIndices: readonly (0 | 1)[];
  readonly diceValueUsed: number;
  readonly capturedPieceId: string | null;
  readonly labelVi: string;
}

export interface MovePreviewMarker {
  readonly moveId: string;
  readonly color: PlayerColor;
  readonly location: PieceLocation;
  readonly isCapture: boolean;
  readonly label: string;
}

export type MatchPhase =
  | 'waiting_roll'
  | 'rolling'
  | 'selecting_move'
  | 'animating_move'
  | 'no_moves_passing'
  | 'finished';

export interface GameMatchState {
  readonly config: GameConfig;
  readonly activePlayers: readonly PlayerColor[];
  readonly currentPlayerIndex: number;
  readonly pieces: readonly PieceState[];
  readonly diceTokens: readonly DieToken[];
  readonly lastRoll: DiceRollResult | null;
  readonly bonusTurnEarned: boolean;
  readonly selectedPieceId: string | null;
  readonly phase: MatchPhase;
  readonly winner: PlayerColor | null;
  readonly turnNumber: number;
  readonly lastEventMessage: string;
}
