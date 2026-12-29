import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppMode,
  CameraViewMode,
  DiceValue,
  GameConfig,
  GameMatchState,
  LegalMove,
  OnlineGameSnapshot,
  PlayerColor,
  RealtimeConnectionStatus,
  RoomConfigPayload,
  RoomMessageRecord,
  RoomPlayerRecord,
  RoomRecord,
} from './types';
import {
  AUTO_PASS_DELAY_MS,
  DEFAULT_GAME_CONFIG,
  advanceAfterNoMoves,
  applyDiceRoll,
  applyMove,
  buildMovePreviewMarkers,
  chooseBestBotMove,
  computeMatchStandings,
  createDiceRollResult,
  createMatchState,
  getAllLegalMoves,
  getCurrentPlayerColor,
  getLegalMovesForPieceId,
  getMovablePieceIds,
  getPieceById,
  selectPieceInState,
} from './engine';
import {
  RoomServiceError,
  addBotToRoom,
  clearInvitePinFromUrl,
  clearSavedActivePin,
  commitOnlineSnapshot,
  createOnlineRoom,
  fetchRoomBundle,
  getInvitePinFromUrl,
  getLocalPlayerIdentity,
  getOrCreatePlayerId,
  getSavedActivePin,
  getSavedDisplayName,
  isSupabaseConfigured,
  joinRoomByPin,
  removePlayerFromRoom,
  resetOnlineRoomToLobby,
  saveActivePin,
  sendRoomChatMessage,
  soundEffects,
  startOnlineMatch,
  startRematchInSameRoom,
  subscribeToOnlineRoom,
  tryReconnectRoom,
  updatePlayerColor,
  updatePlayerReady,
  updateRoomConfig,
} from './services';
import { GameScene } from './scene/GameScene';
import {
  buildAnimationStepsForLegalMove,
  getPieceFacingYaw,
  getPieceWorldPosition,
} from './scene/boardCoords';
import { GameCanvas } from './components/GameCanvas';
import { TopBar } from './components/TopBar';
import { ControlDock } from './components/ControlDock';
import { SetupModal } from './components/SetupModal';
import { RulesModal } from './components/RulesModal';
import { VictoryModal } from './components/VictoryModal';
import { OnlineHomeModal } from './components/OnlineHomeModal';
import { RoomLobbyModal } from './components/RoomLobbyModal';
import { QuickChatDrawer } from './components/QuickChatDrawer';

function extractErrorMessage(err: unknown): string {
  if (err instanceof RoomServiceError || err instanceof Error) {
    return err.message;
  }
  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
}

export function App() {
  const [myPlayerId] = useState<string>(() => getOrCreatePlayerId());
  const [savedName, setSavedName] = useState<string>(() => getSavedDisplayName());
  const [invitePin] = useState<string>(() => getInvitePinFromUrl() ?? '');

  // Chế độ ứng dụng: 'home' (chọn Online/Offline), 'offline', 'online_lobby', 'online_game'
  const [appMode, setAppMode] = useState<AppMode>('home');
  const [showOfflineSetup, setShowOfflineSetup] = useState(false);
  const [hasStartedOffline, setHasStartedOffline] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [cameraViewMode, setCameraViewMode] = useState<CameraViewMode>('3d');
  const [showIndexLabels, setShowIndexLabels] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    soundEffects.isEnabled(),
  );

  // State ván chơi (dùng chung cho cả Offline & Online)
  const [matchState, setMatchState] = useState<GameMatchState>(() =>
    createMatchState(DEFAULT_GAME_CONFIG),
  );
  const [fixedDiceValues, setFixedDiceValues] = useState<
    readonly [DiceValue | null, DiceValue | null]
  >([null, null]);

  // State phòng Online Supabase
  const [onlineRoom, setOnlineRoom] = useState<RoomRecord | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<readonly RoomPlayerRecord[]>([]);
  const [roomMessages, setRoomMessages] = useState<readonly RoomMessageRecord[]>(
    [],
  );
  const [connectionStatus, setConnectionStatus] =
    useState<RealtimeConnectionStatus>('idle');
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isRoomBusy, setIsRoomBusy] = useState(false);
  const [isOnlineSubmitting, setIsOnlineSubmitting] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const sceneRef = useRef<GameScene | null>(null);
  const matchStateRef = useRef<GameMatchState>(matchState);
  const onlineRoomRef = useRef<RoomRecord | null>(onlineRoom);
  const roomPlayersRef = useRef<readonly RoomPlayerRecord[]>(roomPlayers);
  const lastProcessedSeqRef = useRef<number>(0);
  const onlineSubmittingRef = useRef<boolean>(false);

  matchStateRef.current = matchState;
  onlineRoomRef.current = onlineRoom;
  roomPlayersRef.current = roomPlayers;

  const isOnlinePlaying = appMode === 'online_game' && onlineRoom !== null;
  const isInOnlineRoom =
    (appMode === 'online_lobby' || appMode === 'online_game') &&
    onlineRoom !== null;

  const myOnlineSeat = useMemo(
    () => roomPlayers.find((p) => p.player_id === myPlayerId),
    [roomPlayers, myPlayerId],
  );
  const isOnlineHost = onlineRoom?.host_id === myPlayerId;
  const currentTurnColor = getCurrentPlayerColor(matchState);
  const currentTurnSeat = useMemo(
    () => roomPlayers.find((p) => p.color === currentTurnColor),
    [roomPlayers, currentTurnColor],
  );
  const isMyOnlineTurn =
    isOnlinePlaying &&
    myOnlineSeat !== undefined &&
    myOnlineSeat.color === currentTurnColor &&
    !currentTurnSeat?.is_bot;

  const handleSceneReady = useCallback((scene: GameScene | null) => {
    sceneRef.current = scene;
    if (scene) {
      scene.setDiceCount(matchStateRef.current.config.diceCount);
      scene.resetPieces(matchStateRef.current.pieces);
    }
  }, []);

  /**
   * Đồng bộ ảnh chụp ban đầu khi vừa vào/tải lại phòng online.
   */
  const hydrateOnlineRoomBundle = useCallback(
    (bundle: {
      room: RoomRecord;
      players: readonly RoomPlayerRecord[];
      messages: readonly RoomMessageRecord[];
    }) => {
      setOnlineRoom(bundle.room);
      setRoomPlayers(bundle.players);
      setRoomMessages(bundle.messages);
      setRoomError(null);
      saveActivePin(bundle.room.pin_code);
      clearInvitePinFromUrl();

      if (
        (bundle.room.status === 'playing' ||
          bundle.room.status === 'finished') &&
        bundle.room.game_state
      ) {
        const snapshot = bundle.room.game_state;
        lastProcessedSeqRef.current = snapshot.lastAction.seq;
        setMatchState(snapshot.matchState);
        setAppMode('online_game');

        const scene = sceneRef.current;
        if (scene) {
          scene.setMovePreviews([]);
          scene.setDiceCount(snapshot.matchState.config.diceCount);
          scene.resetPieces(snapshot.matchState.pieces);
        }
      } else {
        lastProcessedSeqRef.current = 0;
        setAppMode('online_lobby');
        const scene = sceneRef.current;
        if (scene) {
          scene.setMovePreviews([]);
          scene.setDiceCount(bundle.room.config.diceCount);
        }
      }
    },
    [],
  );

  // Tự động khôi phục phiên chơi sau khi tải lại trang (F5) nếu có PIN lưu trong localStorage
  useEffect(() => {
    const savedPin = getSavedActivePin();
    if (!savedPin || !isSupabaseConfigured()) {
      return;
    }

    let cancelled = false;
    setIsReconnecting(true);
    void tryReconnectRoom(savedPin, myPlayerId)
      .then((bundle) => {
        if (cancelled) {
          return;
        }
        if (bundle) {
          hydrateOnlineRoomBundle(bundle);
        } else {
          clearSavedActivePin();
        }
      })
      .catch(() => {
        // Nếu rớt mạng tạm thời lúc vừa tải trang, giữ lại PIN để thử lại sau
      })
      .finally(() => {
        if (!cancelled) {
          setIsReconnecting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [myPlayerId, hydrateOnlineRoomBundle]);

  /**
   * Phát lại hiệu ứng 3D khi nhận cập nhật Realtime từ người chơi khác hoặc Bot.
   */
  const handleIncomingOnlineRoomUpdate = useCallback((nextRoom: RoomRecord) => {
    setOnlineRoom(nextRoom);

    if (nextRoom.status === 'waiting') {
      lastProcessedSeqRef.current = 0;
      setAppMode('online_lobby');
      const scene = sceneRef.current;
      if (scene) {
        scene.setMovePreviews([]);
        scene.setDiceCount(nextRoom.config.diceCount);
      }
      return;
    }

    const snapshot = nextRoom.game_state;
    if (!snapshot) {
      return;
    }

    setAppMode('online_game');
    const incomingSeq = snapshot.lastAction.seq;
    if (incomingSeq <= lastProcessedSeqRef.current) {
      return;
    }
    lastProcessedSeqRef.current = incomingSeq;

    const scene = sceneRef.current;
    const { lastAction, matchState: targetState } = snapshot;

    if (!scene || lastAction.type === 'start') {
      if (scene) {
        scene.setMovePreviews([]);
        scene.setDiceCount(targetState.config.diceCount);
        scene.resetPieces(targetState.pieces);
      }
      setMatchState(targetState);
      return;
    }

    if (lastAction.type === 'roll' && lastAction.roll) {
      scene.setMovePreviews([]);
      soundEffects.playDiceRoll();
      setMatchState((prev) => ({
        ...prev,
        phase: 'rolling',
        lastEventMessage: 'Đang tung xúc xắc 3D...',
      }));
      scene.rollDice(lastAction.roll.values, () => {
        setMatchState(targetState);
      });
      return;
    }

    if (lastAction.type === 'move' && lastAction.move) {
      scene.setMovePreviews([]);
      const animSteps = buildAnimationStepsForLegalMove(lastAction.move);
      const captured = lastAction.capturedPiece ?? null;

      setMatchState((prev) => ({
        ...prev,
        phase: 'animating_move',
        lastEventMessage: lastAction.move!.labelVi,
      }));

      const finish = () => {
        scene.syncPiecesImmediate(targetState.pieces);
        setMatchState(targetState);
        if (targetState.phase === 'finished') {
          soundEffects.playVictory();
        }
      };

      scene.animatePieceMove(
        lastAction.move.pieceId,
        animSteps,
        (step, idx) => {
          if (step.location.zone === 'home') {
            soundEffects.playHomeClimb(step.location.step);
          } else {
            soundEffects.playPieceHop(idx);
          }
        },
        () => {
          if (captured) {
            soundEffects.playPieceCapture();
            const homeSlot = {
              zone: 'stable' as const,
              slotIndex: captured.pieceIndex,
            };
            scene.animateCapturedReturn(
              captured.id,
              getPieceWorldPosition(captured.color, homeSlot),
              getPieceFacingYaw(captured.color, homeSlot),
              finish,
            );
          } else {
            finish();
          }
        },
      );
      return;
    }

    // auto_pass hoặc đồng bộ trạng thái trực tiếp
    scene.syncPiecesImmediate(targetState.pieces);
    setMatchState(targetState);
  }, []);

  const refreshOnlineRoomSnapshot = useCallback(async () => {
    const room = onlineRoomRef.current;
    if (!room) {
      return;
    }
    try {
      const bundle = await fetchRoomBundle(room.id);
      setRoomPlayers(bundle.players);
      setRoomMessages(bundle.messages);
      setOnlineRoom(bundle.room);
      if (bundle.room.status === 'waiting') {
        setAppMode('online_lobby');
        lastProcessedSeqRef.current = 0;
      } else if (bundle.room.game_state) {
        const snap = bundle.room.game_state;
        if (snap.lastAction.seq !== lastProcessedSeqRef.current) {
          lastProcessedSeqRef.current = snap.lastAction.seq;
          setMatchState(snap.matchState);
          sceneRef.current?.resetPieces(snap.matchState.pieces);
          sceneRef.current?.setDiceCount(snap.matchState.config.diceCount);
        }
        setAppMode('online_game');
      }
      setRoomError(null);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    }
  }, []);

  // Đăng ký kênh Supabase Realtime cho phòng đang tham gia
  useEffect(() => {
    const roomId = onlineRoom?.id;
    if (!roomId || !isInOnlineRoom) {
      setConnectionStatus('idle');
      return;
    }

    const unsubscribe = subscribeToOnlineRoom(roomId, {
      onRoomUpdate: (updatedRoom) => {
        handleIncomingOnlineRoomUpdate(updatedRoom);
      },
      onRoomDeleted: () => {
        clearSavedActivePin();
        setOnlineRoom(null);
        setRoomPlayers([]);
        setRoomMessages([]);
        setAppMode('home');
        setRoomError('Phòng chơi đã được giải tán.');
      },
      onPlayersChanged: () => {
        void fetchRoomBundle(roomId)
          .then((bundle) => {
            setRoomPlayers(bundle.players);
            setOnlineRoom(bundle.room);
          })
          .catch(() => {
            // Bỏ qua lỗi mạng tạm thời
          });
      },
      onNewMessage: (message) => {
        setRoomMessages((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message],
        );
      },
      onStatusChange: (status) => {
        setConnectionStatus(status);
        if (status === 'connected') {
          // Đồng bộ lại ngay sau khi kết nối / tự kết nối lại để không lỡ lượt nào
          void refreshOnlineRoomSnapshot();
        }
      },
    });

    return () => {
      unsubscribe();
    };
  }, [
    onlineRoom?.id,
    isInOnlineRoom,
    handleIncomingOnlineRoomUpdate,
    refreshOnlineRoomSnapshot,
  ]);

  // Helper gửi snapshot online kèm khóa chống bấm đúp
  const submitOnlineAction = useCallback(
    async (
      nextState: GameMatchState,
      actionPayload: Omit<OnlineGameSnapshot['lastAction'], 'seq' | 'timestamp'>,
    ): Promise<boolean> => {
      const room = onlineRoomRef.current;
      if (!room || onlineSubmittingRef.current) {
        return false;
      }
      onlineSubmittingRef.current = true;
      setIsOnlineSubmitting(true);

      const prevSeq = lastProcessedSeqRef.current;
      const nextSeq = prevSeq + 1;
      const snapshot: OnlineGameSnapshot = {
        matchState: nextState,
        lastAction: {
          ...actionPayload,
          seq: nextSeq,
          timestamp: Date.now(),
        },
      };

      // Đánh dấu trước seq để tránh nhận echo Realtime tự phát lại animation
      lastProcessedSeqRef.current = nextSeq;

      try {
        const nextStatus =
          nextState.phase === 'finished' ? 'finished' : 'playing';
        const res = await commitOnlineSnapshot(
          room.id,
          room.state_version,
          snapshot,
          nextStatus,
        );
        if (!res.committed) {
          lastProcessedSeqRef.current = prevSeq;
          await refreshOnlineRoomSnapshot();
          return false;
        }
        if (res.room) {
          setOnlineRoom(res.room);
        }
        return true;
      } catch (err) {
        lastProcessedSeqRef.current = prevSeq;
        setRoomError(extractErrorMessage(err));
        return false;
      } finally {
        onlineSubmittingRef.current = false;
        setIsOnlineSubmitting(false);
      }
    },
    [refreshOnlineRoomSnapshot],
  );

  // Tự động bỏ lượt sau 1,5 giây (hỗ trợ cả Offline lẫn Online + dự phòng chủ phòng nếu khách rớt mạng)
  useEffect(() => {
    if (matchState.phase !== 'no_moves_passing') {
      return;
    }

    if (appMode === 'offline') {
      const timer = window.setTimeout(() => {
        setMatchState((prev) => advanceAfterNoMoves(prev));
      }, AUTO_PASS_DELAY_MS);
      return () => window.clearTimeout(timer);
    }

    if (appMode === 'online_game' && onlineRoom) {
      const isBotTurn = currentTurnSeat?.is_bot === true;
      const shouldActNow = isMyOnlineTurn || (isOnlineHost && isBotTurn);
      const delayMs = shouldActNow
        ? AUTO_PASS_DELAY_MS
        : isOnlineHost
          ? 4200 // Chủ phòng tự đỡ lượt nếu người đang tới lượt bị rớt mạng đúng lúc không có nước đi
          : null;

      if (delayMs === null) {
        return;
      }

      const timer = window.setTimeout(() => {
        const current = matchStateRef.current;
        if (current.phase !== 'no_moves_passing') {
          return;
        }
        const nextState = advanceAfterNoMoves(current);
        const actorColor = getCurrentPlayerColor(current);
        void submitOnlineAction(nextState, {
          type: 'auto_pass',
          actorPlayerId: currentTurnSeat?.player_id ?? myPlayerId,
          actorColor,
        }).then((ok) => {
          if (ok) {
            setMatchState(nextState);
          }
        });
      }, delayMs);

      return () => window.clearTimeout(timer);
    }
  }, [
    appMode,
    matchState.phase,
    matchState.turnNumber,
    matchState.diceTokens,
    onlineRoom,
    isMyOnlineTurn,
    isOnlineHost,
    currentTurnSeat,
    myPlayerId,
    submitOnlineAction,
  ]);

  // Thực thi tung xúc xắc (dùng chung cho Offline, Online người thật và Online Bot AI)
  const performRollDice = useCallback(
    async (actorPlayerId: string, useFixedOfflineDice: boolean) => {
      const scene = sceneRef.current;
      const current = matchStateRef.current;
      if (
        !scene ||
        current.phase !== 'waiting_roll' ||
        scene.isDiceRolling() ||
        scene.isAnyPieceAnimating()
      ) {
        return;
      }

      const rollResult = createDiceRollResult(
        current.config.diceCount,
        useFixedOfflineDice ? fixedDiceValues : undefined,
      );
      const nextState = applyDiceRoll(current, rollResult);

      if (appMode === 'online_game') {
        const ok = await submitOnlineAction(nextState, {
          type: 'roll',
          actorPlayerId,
          actorColor: getCurrentPlayerColor(current),
          roll: rollResult,
        });
        if (!ok) {
          return;
        }
      }

      soundEffects.playDiceRoll();
      setMatchState((prev) => ({
        ...prev,
        phase: 'rolling',
        lastEventMessage: 'Đang tung xúc xắc 3D...',
      }));

      scene.rollDice(rollResult.values, () => {
        setMatchState(nextState);
      });
    },
    [appMode, fixedDiceValues, submitOnlineAction],
  );

  // Thực thi nước đi (dùng chung cho Offline, Online người thật và Online Bot AI)
  const performExecuteMove = useCallback(
    async (move: LegalMove, actorPlayerId: string) => {
      const scene = sceneRef.current;
      const current = matchStateRef.current;
      if (
        !scene ||
        current.phase !== 'selecting_move' ||
        scene.isAnyPieceAnimating()
      ) {
        return;
      }

      const { nextState, capturedPiece } = applyMove(current, move);

      if (appMode === 'online_game') {
        const ok = await submitOnlineAction(nextState, {
          type: 'move',
          actorPlayerId,
          actorColor: move.color,
          move,
          capturedPiece,
        });
        if (!ok) {
          return;
        }
      }

      const animSteps = buildAnimationStepsForLegalMove(move);
      scene.setMovePreviews([]);
      setMatchState((prev) => ({
        ...prev,
        phase: 'animating_move',
        lastEventMessage: move.labelVi,
      }));

      const commitFinalState = () => {
        scene.syncPiecesImmediate(nextState.pieces);
        setMatchState(nextState);
        if (nextState.phase === 'finished') {
          soundEffects.playVictory();
        }
      };

      scene.animatePieceMove(
        move.pieceId,
        animSteps,
        (step, idx) => {
          if (step.location.zone === 'home') {
            soundEffects.playHomeClimb(step.location.step);
          } else {
            soundEffects.playPieceHop(idx);
          }
        },
        () => {
          if (capturedPiece) {
            soundEffects.playPieceCapture();
            const homeSlot = {
              zone: 'stable' as const,
              slotIndex: capturedPiece.pieceIndex,
            };
            scene.animateCapturedReturn(
              capturedPiece.id,
              getPieceWorldPosition(capturedPiece.color, homeSlot),
              getPieceFacingYaw(capturedPiece.color, homeSlot),
              commitFinalState,
            );
          } else {
            commitFinalState();
          }
        },
      );
    },
    [appMode, submitOnlineAction],
  );

  // Chủ phòng tự động điều khiển lượt của Bot AI trong trận Online
  useEffect(() => {
    if (
      appMode !== 'online_game' ||
      !isOnlineHost ||
      !currentTurnSeat?.is_bot ||
      isOnlineSubmitting
    ) {
      return;
    }

    if (matchState.phase === 'waiting_roll') {
      const timer = window.setTimeout(() => {
        void performRollDice(currentTurnSeat.player_id, false);
      }, 780);
      return () => window.clearTimeout(timer);
    }

    if (matchState.phase === 'selecting_move') {
      const timer = window.setTimeout(() => {
        const bestMove = chooseBestBotMove(matchStateRef.current);
        if (bestMove) {
          void performExecuteMove(bestMove, currentTurnSeat.player_id);
        }
      }, 760);
      return () => window.clearTimeout(timer);
    }
  }, [
    appMode,
    isOnlineHost,
    currentTurnSeat,
    isOnlineSubmitting,
    matchState.phase,
    matchState.turnNumber,
    matchState.diceTokens,
    performRollDice,
    performExecuteMove,
  ]);

  // Các dữ liệu highlight & preview trên bàn cờ 3D (chỉ bật cho người đang được quyền thao tác)
  const canInteractBoard =
    appMode === 'offline' || (appMode === 'online_game' && isMyOnlineTurn);

  const movablePieceIds = useMemo(
    () =>
      canInteractBoard && matchState.phase === 'selecting_move'
        ? getMovablePieceIds(matchState)
        : [],
    [canInteractBoard, matchState],
  );

  const selectedPiece = useMemo(
    () => getPieceById(matchState.pieces, matchState.selectedPieceId),
    [matchState.pieces, matchState.selectedPieceId],
  );

  const selectedPieceMoves = useMemo(
    () =>
      canInteractBoard && matchState.phase === 'selecting_move'
        ? getLegalMovesForPieceId(matchState, matchState.selectedPieceId)
        : [],
    [canInteractBoard, matchState],
  );

  const movePreviews = useMemo(
    () =>
      canInteractBoard && matchState.phase === 'selecting_move'
        ? buildMovePreviewMarkers(matchState, matchState.selectedPieceId)
        : [],
    [canInteractBoard, matchState],
  );

  // Thao tác Offline
  const handleStartOfflineMatch = useCallback((config: GameConfig) => {
    const fresh = createMatchState(config);
    setMatchState(fresh);
    setAppMode('offline');
    setHasStartedOffline(true);
    setShowOfflineSetup(false);
    setFixedDiceValues([null, null]);

    const scene = sceneRef.current;
    if (scene) {
      scene.setMovePreviews([]);
      scene.setDiceCount(config.diceCount);
      scene.resetPieces(fresh.pieces);
    }
  }, []);

  // Thao tác Online Lobby
  const handleCreateOnlineRoom = useCallback(
    async (displayName: string, config: RoomConfigPayload) => {
      setIsRoomBusy(true);
      setRoomError(null);
      try {
        const identity = getLocalPlayerIdentity(displayName);
        setSavedName(identity.displayName);
        const bundle = await createOnlineRoom(identity, config);
        hydrateOnlineRoomBundle(bundle);
      } catch (err) {
        setRoomError(extractErrorMessage(err));
      } finally {
        setIsRoomBusy(false);
      }
    },
    [hydrateOnlineRoomBundle],
  );

  const handleJoinOnlineRoom = useCallback(
    async (displayName: string, pinCode: string) => {
      setIsRoomBusy(true);
      setRoomError(null);
      try {
        const identity = getLocalPlayerIdentity(displayName);
        setSavedName(identity.displayName);
        const joined = await joinRoomByPin(pinCode, identity);
        hydrateOnlineRoomBundle(joined);
      } catch (err) {
        setRoomError(extractErrorMessage(err));
      } finally {
        setIsRoomBusy(false);
      }
    },
    [hydrateOnlineRoomBundle],
  );

  const handleUpdateOnlineConfig = useCallback(
    async (config: RoomConfigPayload) => {
      if (!onlineRoom) {
        return;
      }
      setIsRoomBusy(true);
      setRoomError(null);
      try {
        await updateRoomConfig(onlineRoom.id, config);
      } catch (err) {
        setRoomError(extractErrorMessage(err));
      } finally {
        setIsRoomBusy(false);
      }
    },
    [onlineRoom],
  );

  const handleSelectOnlineColor = useCallback(
    async (color: PlayerColor) => {
      if (!onlineRoom) {
        return;
      }
      setIsRoomBusy(true);
      setRoomError(null);
      try {
        await updatePlayerColor(onlineRoom.id, myPlayerId, color);
      } catch (err) {
        setRoomError(extractErrorMessage(err));
      } finally {
        setIsRoomBusy(false);
      }
    },
    [onlineRoom, myPlayerId],
  );

  const handleToggleOnlineReady = useCallback(async () => {
    if (!onlineRoom || !myOnlineSeat) {
      return;
    }
    setIsRoomBusy(true);
    setRoomError(null);
    try {
      await updatePlayerReady(onlineRoom.id, myPlayerId, !myOnlineSeat.is_ready);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    } finally {
      setIsRoomBusy(false);
    }
  }, [onlineRoom, myOnlineSeat, myPlayerId]);

  const handleAddBot = useCallback(async () => {
    if (!onlineRoom) {
      return;
    }
    setIsRoomBusy(true);
    setRoomError(null);
    try {
      await addBotToRoom(onlineRoom.id, roomPlayersRef.current);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    } finally {
      setIsRoomBusy(false);
    }
  }, [onlineRoom]);

  const handleRemoveBot = useCallback(
    async (botPlayerId: string) => {
      if (!onlineRoom) {
        return;
      }
      setIsRoomBusy(true);
      setRoomError(null);
      try {
        await removePlayerFromRoom(
          onlineRoom,
          roomPlayersRef.current,
          botPlayerId,
        );
      } catch (err) {
        setRoomError(extractErrorMessage(err));
      } finally {
        setIsRoomBusy(false);
      }
    },
    [onlineRoom],
  );

  const handleStartOnlineMatch = useCallback(async () => {
    if (!onlineRoom) {
      return;
    }
    setIsRoomBusy(true);
    setRoomError(null);
    try {
      const startedRoom = await startOnlineMatch(
        onlineRoom,
        roomPlayersRef.current,
      );
      handleIncomingOnlineRoomUpdate(startedRoom);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    } finally {
      setIsRoomBusy(false);
    }
  }, [onlineRoom, handleIncomingOnlineRoomUpdate]);

  const handleLeaveOnlineRoom = useCallback(async () => {
    const room = onlineRoomRef.current;
    clearSavedActivePin();
    setIsRoomBusy(true);
    try {
      if (room && room.status === 'waiting') {
        await removePlayerFromRoom(room, roomPlayersRef.current, myPlayerId);
      }
    } catch {
      // Vẫn thoát về sảnh sạch sẽ kể cả khi mạng yếu
    } finally {
      setIsRoomBusy(false);
      setOnlineRoom(null);
      setRoomPlayers([]);
      setRoomMessages([]);
      setRoomError(null);
      lastProcessedSeqRef.current = 0;
      sceneRef.current?.setMovePreviews([]);
      setAppMode('home');
    }
  }, [myPlayerId]);

  const handleResetOnlineToLobby = useCallback(async () => {
    const room = onlineRoomRef.current;
    if (!room) {
      return;
    }
    setIsRoomBusy(true);
    try {
      await resetOnlineRoomToLobby(room);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    } finally {
      setIsRoomBusy(false);
    }
  }, []);

  const handleRematchSameRoom = useCallback(async () => {
    const room = onlineRoomRef.current;
    if (!room) {
      return;
    }
    setIsRoomBusy(true);
    setRoomError(null);
    try {
      const restarted = await startRematchInSameRoom(
        room,
        roomPlayersRef.current,
      );
      handleIncomingOnlineRoomUpdate(restarted);
    } catch (err) {
      setRoomError(extractErrorMessage(err));
    } finally {
      setIsRoomBusy(false);
    }
  }, [handleIncomingOnlineRoomUpdate]);

  const handleToggleSound = useCallback(() => {
    const next = soundEffects.toggle();
    setSoundEnabled(next);
  }, []);

  const handleSendChatMessage = useCallback(
    async (content: string) => {
      const room = onlineRoomRef.current;
      if (!room) {
        return;
      }
      const seat = roomPlayersRef.current.find(
        (p) => p.player_id === myPlayerId,
      );
      await sendRoomChatMessage(
        room.id,
        myPlayerId,
        (seat?.display_name ?? savedName) || 'Người chơi',
        seat?.color ?? null,
        content,
      );
    },
    [myPlayerId, savedName],
  );

  // Handlers tương tác ván đấu
  const handleRollClick = useCallback(() => {
    if (appMode === 'online_game' && !isMyOnlineTurn) {
      return;
    }
    void performRollDice(myPlayerId, appMode === 'offline');
  }, [appMode, isMyOnlineTurn, myPlayerId, performRollDice]);

  const handlePieceSelect = useCallback(
    (pieceId: string) => {
      if (!canInteractBoard) {
        return;
      }
      soundEffects.playSoftTick();
      setMatchState((prev) => selectPieceInState(prev, pieceId));
    },
    [canInteractBoard],
  );

  const handlePreviewSelect = useCallback(
    (moveId: string) => {
      if (!canInteractBoard || matchStateRef.current.phase !== 'selecting_move') {
        return;
      }
      const match = getAllLegalMoves(matchStateRef.current).find(
        (m) => m.id === moveId,
      );
      if (match) {
        void performExecuteMove(match, myPlayerId);
      }
    },
    [canInteractBoard, myPlayerId, performExecuteMove],
  );

  const handleChangeFixedDie = useCallback(
    (dieIndex: 0 | 1, value: DiceValue | null) => {
      setFixedDiceValues((prev) =>
        dieIndex === 0 ? [value, prev[1]] : [prev[0], value],
      );
    },
    [],
  );

  const matchStandings = useMemo(
    () =>
      matchState.phase === 'finished'
        ? computeMatchStandings(
            matchState.pieces,
            matchState.activePlayers,
            matchState.winner,
          )
        : [],
    [matchState.phase, matchState.pieces, matchState.activePlayers, matchState.winner],
  );

  const activeConfigForHeader: GameConfig =
    appMode === 'online_lobby' && onlineRoom
      ? {
          playerCount: Math.max(2, Math.min(4, roomPlayers.length || 2)) as
            | 2
            | 3
            | 4,
          diceCount: onlineRoom.config.diceCount,
          enableBlocking: onlineRoom.config.enableBlocking,
        }
      : matchState.config;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#c99c68]">
      <GameCanvas
        initialPieces={matchState.pieces}
        selectablePieceIds={movablePieceIds}
        selectedPieceId={
          canInteractBoard && matchState.phase === 'selecting_move'
            ? matchState.selectedPieceId
            : null
        }
        movePreviews={movePreviews}
        cameraViewMode={cameraViewMode}
        diceCount={activeConfigForHeader.diceCount}
        showIndexLabels={showIndexLabels}
        onSceneReady={handleSceneReady}
        onPieceSelect={handlePieceSelect}
        onPreviewSelect={handlePreviewSelect}
      />

      <TopBar
        appMode={appMode}
        config={activeConfigForHeader}
        activeTurnColor={currentTurnColor}
        roomPin={onlineRoom?.pin_code ?? null}
        connectionStatus={connectionStatus}
        cameraViewMode={cameraViewMode}
        showIndexLabels={showIndexLabels}
        soundEnabled={soundEnabled}
        statusMessage={
          appMode === 'offline' || appMode === 'online_game'
            ? matchState.lastEventMessage
            : null
        }
        onChangeCameraView={setCameraViewMode}
        onToggleIndexLabels={() => setShowIndexLabels((prev) => !prev)}
        onToggleSound={handleToggleSound}
        onOpenRules={() => setShowRulesModal(true)}
        onOpenSetupOrHome={() => {
          if (appMode === 'offline') {
            setShowOfflineSetup(true);
          } else {
            setAppMode('home');
          }
        }}
        onLeaveOnlineRoom={() => void handleLeaveOnlineRoom()}
        onRefreshSync={() => void refreshOnlineRoomSnapshot()}
      />

      {/* Khung chat nhanh thu gọn khi ở trong phòng Online (cả sảnh chờ & trong trận) */}
      {isInOnlineRoom && (
        <QuickChatDrawer
          messages={roomMessages}
          myPlayerId={myPlayerId}
          onSendMessage={handleSendChatMessage}
        />
      )}

      {/* Thanh điều khiển trong trận (Offline hoặc Online) */}
      {(appMode === 'offline' || appMode === 'online_game') &&
        !showOfflineSetup && (
          <ControlDock
            matchState={matchState}
            movablePieceIds={movablePieceIds}
            selectedPiece={selectedPiece}
            selectedPieceMoves={selectedPieceMoves}
            fixedDiceValues={fixedDiceValues}
            onlineContext={
              appMode === 'online_game'
                ? {
                    players: roomPlayers,
                    myPlayerId,
                    isMyTurn: isMyOnlineTurn,
                    isSubmitting: isOnlineSubmitting,
                  }
                : null
            }
            onRollDice={handleRollClick}
            onSelectPiece={handlePieceSelect}
            onExecuteMove={(move) => void performExecuteMove(move, myPlayerId)}
            onChangeFixedDie={handleChangeFixedDie}
          />
        )}

      {/* Sảnh chính Online / Chọn Offline */}
      {appMode === 'home' && !showOfflineSetup && (
        <OnlineHomeModal
          initialName={savedName}
          initialPin={invitePin}
          isReconnecting={isReconnecting}
          isLoading={isRoomBusy}
          errorMessage={roomError}
          onCreateRoom={(name, cfg) => void handleCreateOnlineRoom(name, cfg)}
          onJoinRoom={(name, pin) => void handleJoinOnlineRoom(name, pin)}
          onPlayOffline={() => {
            setRoomError(null);
            setShowOfflineSetup(true);
          }}
          onOpenRules={() => setShowRulesModal(true)}
        />
      )}

      {/* Sảnh chờ phòng Online (mã PIN 6 số, chọn màu, Bot AI, sẵn sàng) */}
      {appMode === 'online_lobby' && onlineRoom && (
        <RoomLobbyModal
          room={onlineRoom}
          players={roomPlayers}
          myPlayerId={myPlayerId}
          connectionStatus={connectionStatus}
          isBusy={isRoomBusy}
          errorMessage={roomError}
          onUpdateConfig={(cfg) => void handleUpdateOnlineConfig(cfg)}
          onSelectColor={(color) => void handleSelectOnlineColor(color)}
          onToggleReady={() => void handleToggleOnlineReady()}
          onAddBot={() => void handleAddBot()}
          onRemoveBot={(botId) => void handleRemoveBot(botId)}
          onStartMatch={() => void handleStartOnlineMatch()}
          onLeaveRoom={() => void handleLeaveOnlineRoom()}
          onRefreshSync={() => void refreshOnlineRoomSnapshot()}
        />
      )}

      {/* Màn hình cấu hình chơi Offline */}
      {showOfflineSetup && (
        <SetupModal
          initialConfig={matchState.config}
          canCancel={hasStartedOffline && appMode === 'offline'}
          onStartMatch={handleStartOfflineMatch}
          onClose={() => setShowOfflineSetup(false)}
          onOpenRules={() => setShowRulesModal(true)}
          onBackToOnline={() => {
            setShowOfflineSetup(false);
            setAppMode('home');
          }}
        />
      )}

      {/* Bảng hướng dẫn luật */}
      {showRulesModal && (
        <RulesModal
          activeConfig={activeConfigForHeader}
          onClose={() => setShowRulesModal(false)}
        />
      )}

      {/* Màn hình chiến thắng & Bảng xếp hạng cuối ván */}
      {(appMode === 'offline' || appMode === 'online_game') &&
        matchState.phase === 'finished' &&
        matchState.winner && (
          <VictoryModal
            winner={matchState.winner}
            standings={matchStandings}
            roomPlayers={roomPlayers}
            turnNumber={matchState.turnNumber}
            roomPin={onlineRoom?.pin_code ?? null}
            isOnline={appMode === 'online_game'}
            isHost={isOnlineHost}
            isBusy={isRoomBusy}
            onRematchSameRoom={() => {
              if (appMode === 'online_game') {
                void handleRematchSameRoom();
              } else {
                handleStartOfflineMatch(matchState.config);
              }
            }}
            onBackToLobbyOrSetup={() => {
              if (appMode === 'online_game') {
                void handleResetOnlineToLobby();
              } else {
                setShowOfflineSetup(true);
              }
            }}
            onLeaveRoom={
              appMode === 'online_game'
                ? () => void handleLeaveOnlineRoom()
                : undefined
            }
          />
        )}
    </main>
  );
}

export default App;
