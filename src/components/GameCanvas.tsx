import { useEffect, useRef } from 'react';
import type {
  CameraViewMode,
  DiceCount,
  MovePreviewMarker,
  PieceState,
} from '../types';
import { GameScene } from '../scene/GameScene';

interface GameCanvasProps {
  initialPieces: readonly PieceState[];
  selectablePieceIds: readonly string[];
  selectedPieceId: string | null;
  movePreviews: readonly MovePreviewMarker[];
  cameraViewMode: CameraViewMode;
  diceCount: DiceCount;
  showIndexLabels: boolean;
  onSceneReady: (scene: GameScene | null) => void;
  onPieceSelect: (pieceId: string) => void;
  onPreviewSelect: (moveId: string) => void;
}

export function GameCanvas({
  initialPieces,
  selectablePieceIds,
  selectedPieceId,
  movePreviews,
  cameraViewMode,
  diceCount,
  showIndexLabels,
  onSceneReady,
  onPieceSelect,
  onPreviewSelect,
}: GameCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GameScene | null>(null);
  const didInitCameraRef = useRef(false);

  // Giữ toàn bộ callback & dữ liệu khởi tạo qua ref để WebGLRenderer chỉ khởi tạo ĐÚNG 1 LẦN
  const onSceneReadyRef = useRef(onSceneReady);
  const onPieceSelectRef = useRef(onPieceSelect);
  const onPreviewSelectRef = useRef(onPreviewSelect);
  const initialPiecesRef = useRef(initialPieces);

  onSceneReadyRef.current = onSceneReady;
  onPieceSelectRef.current = onPieceSelect;
  onPreviewSelectRef.current = onPreviewSelect;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const scene = new GameScene(container, initialPiecesRef.current, {
      onPieceSelect: (pieceId) => {
        onPieceSelectRef.current(pieceId);
      },
      onPreviewSelect: (moveId) => {
        onPreviewSelectRef.current(moveId);
      },
    });
    sceneRef.current = scene;
    onSceneReadyRef.current(scene);

    return () => {
      didInitCameraRef.current = false;
      onSceneReadyRef.current(null);
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setHighlightState(
      new Set(selectablePieceIds),
      selectedPieceId,
    );
  }, [selectablePieceIds, selectedPieceId]);

  useEffect(() => {
    sceneRef.current?.setMovePreviews(movePreviews);
  }, [movePreviews]);

  useEffect(() => {
    if (!didInitCameraRef.current) {
      didInitCameraRef.current = true;
      return;
    }
    sceneRef.current?.setCameraViewMode(cameraViewMode);
  }, [cameraViewMode]);

  useEffect(() => {
    sceneRef.current?.setDiceCount(diceCount);
  }, [diceCount]);

  useEffect(() => {
    sceneRef.current?.setIndexLabelsVisible(showIndexLabels);
  }, [showIndexLabels]);

  return (
    <>
      <div
        ref={containerRef}
        className="fixed inset-0 h-full w-full overflow-hidden bg-[#c99c68]"
        aria-label="Bàn cờ Cờ Cá Ngựa 3D tương tác"
      />
      <div
        className="scene-sunlight-vignette pointer-events-none fixed inset-0 z-10"
        aria-hidden="true"
      />
    </>
  );
}
