import * as THREE from 'three';
import { PLAYER_COLORS, type PlayerColor } from '../types';
import {
  BOARD_OUTER_SIZE,
  BOARD_SIZE,
  BOARD_SURFACE_Y,
  CENTER_CROWN_TOP_Y,
  DICE_TRAY_CENTER,
  DICE_TRAY_INNER_DEPTH,
  DICE_TRAY_INNER_WIDTH,
  HOME_STAIR_COORDS,
  HOME_STAIR_PIECE_OFFSET,
  PLAYER_BOARD_CONFIG,
  STABLE_COORDS,
  STABLE_PAD_SURFACE_Y,
  STABLE_YARD_SURFACE_Y,
  TABLE_TOP_Y,
  TRACK_COORDS,
  TRACK_HIGHLIGHT_Y,
  TRACK_TILE_SURFACE_Y,
  getTrackSpecialInfo,
} from './boardCoords';
import {
  YARD_SOLID_THEMES,
  createCenterCrownTexture,
  createFeltTexture,
  createGateTileTexture,
  createRectContactShadowTexture,
  createRegularTrackTileTexture,
  createStairNumberTexture,
  createStartTileTexture,
  createToyCreamTexture,
  createTrackIndexBadgeTexture,
  createWarmWoodTrayTexture,
  createWoodTableTexture,
  createYardNameplateTexture,
} from './textures';

export interface BoardBuildResult {
  readonly group: THREE.Group;
  readonly indexLabelsGroup: THREE.Group;
  setIndexLabelsVisible: (visible: boolean) => void;
  update: (elapsedTime: number) => void;
  dispose: () => void;
}

function getGateArrowCanvasAngle(homeAxis: 'x' | 'z', homeSign: 1 | -1): number {
  if (homeAxis === 'z' && homeSign === 1) {
    return 0;
  }
  if (homeAxis === 'z' && homeSign === -1) {
    return Math.PI;
  }
  if (homeAxis === 'x' && homeSign === 1) {
    return -Math.PI / 2;
  }
  return Math.PI / 2;
}

function createRoundedRectPath(
  width: number,
  height: number,
  radius: number,
  clockwise = false,
): THREE.Path {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const path = new THREE.Path();

  if (!clockwise) {
    path.moveTo(-hw + r, -hh);
    path.lineTo(hw - r, -hh);
    path.quadraticCurveTo(hw, -hh, hw, -hh + r);
    path.lineTo(hw, hh - r);
    path.quadraticCurveTo(hw, hh, hw - r, hh);
    path.lineTo(-hw + r, hh);
    path.quadraticCurveTo(-hw, hh, -hw, hh - r);
    path.lineTo(-hw, -hh + r);
    path.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  } else {
    path.moveTo(-hw + r, -hh);
    path.quadraticCurveTo(-hw, -hh, -hw, -hh + r);
    path.lineTo(-hw, hh - r);
    path.quadraticCurveTo(-hw, hh, -hw + r, hh);
    path.lineTo(hw - r, hh);
    path.quadraticCurveTo(hw, hh, hw, hh - r);
    path.lineTo(hw, -hh + r);
    path.quadraticCurveTo(hw, -hh, hw - r, -hh);
    path.lineTo(-hw + r, -hh);
  }

  return path;
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Tạo khối gạch vuông bo góc nổi 3D (ExtrudeGeometry) có chuẩn hóa UV cho mặt trên (group 0)
 * để dán thẳng texture lên đỉnh gạch — vừa bo tròn mềm mại, vừa ZERO Z-fighting!
 * Đáy gạch nằm tại y = 0, đỉnh gạch nằm đúng tại y = totalHeight.
 */
function createBeveledSquareTileGeometry(
  totalWidth: number,
  totalHeight: number,
  totalDepth: number,
  cornerRadius: number,
  bevel = 0.024,
): THREE.ExtrudeGeometry {
  const innerW = Math.max(0.1, totalWidth - bevel * 2);
  const innerD = Math.max(0.1, totalDepth - bevel * 2);
  const innerH = Math.max(0.01, totalHeight - bevel * 2);
  const innerR = Math.max(0.02, cornerRadius - bevel);

  const shape = createRoundedRectShape(innerW, innerD, innerR);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });

  // Đưa đáy về y = 0, đỉnh về y = totalHeight, trục X/Z nằm ngang
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);

  // Chuẩn hóa UV phẳng cho toàn bộ đỉnh theo khung [0..1] để texture mặt trên hiển thị chính xác 1:1
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const halfW = totalWidth / 2;
  const halfD = totalDepth / 2;
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const u = (x + halfW) / totalWidth;
    const v = 1 - (z + halfD) / totalDepth;
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Miếng ốp góc bo tròn tính chính xác tuyệt đối theo cùng biên khung bàn cờ (halfOuter, outerR)
 * và đối xứng hoàn toàn qua đường chéo u = v -> cả 4 góc ôm khít 100%, ZERO lệch/hở ở mọi góc!
 */
function createFittedCornerBumperGeometry(
  outerEdge: number,
  innerEdge: number,
  outerR: number,
  totalHeight: number,
): THREE.ExtrudeGeometry {
  const bevel = 0.032;
  // Rút lùi biên 2D đúng bằng bevelSize để sau khi bevel, mép ngoài nằm đúng outerEdge và mép trong đúng innerEdge!
  const oe = outerEdge - bevel;
  const ie = innerEdge + bevel;
  const rOut = Math.max(0.2, outerR - bevel);
  const armWidth = oe - ie;
  const rIn = Math.max(0.18, rOut - armWidth);
  const reach = oe - 1.72; // chiều dài mỗi nhánh ôm góc mảnh mai

  const shape = new THREE.Shape();
  // Bắt đầu từ mép trong đầu nhánh trái (u = reach, v = ie) đi ngược chiều kim đồng hồ chuẩn
  shape.moveTo(reach, ie);
  shape.lineTo(ie - rIn, ie);
  shape.quadraticCurveTo(ie, ie, ie, ie - rIn);
  shape.lineTo(ie, reach);
  // Đầu nhánh dưới bo nhẹ liền lạc ôm thẳng mép khung
  shape.lineTo(oe, reach);
  shape.lineTo(oe, oe - rOut);
  shape.quadraticCurveTo(oe, oe, oe - rOut, oe);
  shape.lineTo(reach, oe);
  shape.closePath();

  const innerDepth = Math.max(0.05, totalHeight - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  });
  // Đưa đáy về y = 0, đỉnh về y = totalHeight
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tấm nền rãnh khe gạch hình chữ thập (+) chỉ nằm dưới 56 ô đường đi & 24 bậc thang,
 * chừa trống hoàn toàn 4 góc để 4 chuồng chờ lõm sâu không bị che lấp!
 */
function createGroutCrossGeometry(
  outerHalf: number,
  armHalf: number,
  height: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-armHalf, -outerHalf);
  shape.lineTo(armHalf, -outerHalf);
  shape.lineTo(armHalf, -armHalf);
  shape.lineTo(outerHalf, -armHalf);
  shape.lineTo(outerHalf, armHalf);
  shape.lineTo(armHalf, armHalf);
  shape.lineTo(armHalf, outerHalf);
  shape.lineTo(-armHalf, outerHalf);
  shape.lineTo(-armHalf, armHalf);
  shape.lineTo(-outerHalf, armHalf);
  shape.lineTo(-outerHalf, -armHalf);
  shape.lineTo(-armHalf, -armHalf);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -height, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Mặt chuồng chờ đặc màu có đục sẵn 4 lỗ tròn thật (4 circular holes) bằng ExtrudeGeometry,
 * lộ rõ 4 đáy hốc màu tối hơn ~20% bên dưới -> hốc lõm 3D thật, nhận bóng đổ mềm tự nhiên, ZERO Z-fighting!
 */
function createPerforatedYardDeckGeometry(
  yardSize: number,
  deckThickness: number,
  holeRadius: number,
  slotOffsets: readonly { gx: number; gz: number }[],
): THREE.ExtrudeGeometry {
  const bevel = 0.018;
  const innerSize = yardSize - bevel * 2;
  const innerH = Math.max(0.01, deckThickness - bevel * 2);
  const shape = createRoundedRectShape(innerSize, innerSize, 0.46);

  // Đục 4 lỗ tròn thật tại 4 tọa độ đứng quân (trong mặt phẳng XY trước khi rotateX(-π/2): u = dx, v = -dz)
  for (const offset of slotOffsets) {
    const hole = new THREE.Path();
    hole.absarc(offset.gx, -offset.gz, holeRadius + bevel, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Viền bo góc bao quanh mỗi sân chuồng chờ (nổi nhẹ tạo khung hộp đồ chơi gọn gàng).
 */
function createYardBorderRimGeometry(
  outerSize: number,
  innerSize: number,
  height: number,
): THREE.ExtrudeGeometry {
  const bevel = 0.022;
  const shape = createRoundedRectShape(outerSize - bevel * 2, outerSize - bevel * 2, 0.56);
  shape.holes.push(
    createRoundedRectPath(innerSize + bevel * 2, innerSize + bevel * 2, 0.44, true),
  );
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ngôi sao 5 cánh 3D mập mạp mạ vàng đặt tại trung tâm bàn cờ.
 */
function createChubbyStarGeometry(): THREE.ExtrudeGeometry {
  const starShape = new THREE.Shape();
  const points = 5;
  const outerR = 0.4;
  const innerR = 0.2;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = Math.PI / 2 + (i * Math.PI) / points;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) {
      starShape.moveTo(x, y);
    } else {
      starShape.lineTo(x, y);
    }
  }
  starShape.closePath();

  const geo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createCartoonSparkleGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const outer = 0.11;
  const inner = 0.028;
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 4;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) {
      s.moveTo(x, y);
    } else {
      s.lineTo(x, y);
    }
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

const LOCAL_STABLE_OFFSETS = [
  { gx: -1.35, gz: -1.35 },
  { gx: 1.35, gz: -1.35 },
  { gx: -1.35, gz: 1.35 },
  { gx: 1.35, gz: 1.35 },
] as const;

export function createBoardScene(): BoardBuildResult {
  const group = new THREE.Group();
  group.name = 'CoCaNguaStylizedBoardRoot';

  const indexLabelsGroup = new THREE.Group();
  indexLabelsGroup.name = 'TrackIndexLabels';
  indexLabelsGroup.visible = false;
  group.add(indexLabelsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // 1. Mặt bàn gỗ sồi vàng mật ong đậm ấm (#c99c68), roughness: 0.75 -> đổ bóng rõ đẹp, 0 chớp lóa
  const oakTableTex = trackTex(createWoodTableTexture());
  const tableGeo = trackGeo(new THREE.BoxGeometry(160, 1.0, 160));
  const tableMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oakTableTex,
      roughness: 0.75,
      metalness: 0.0,
      envMapIntensity: 0.05,
    }),
  );
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.set(0, TABLE_TOP_Y - 0.5, 0);
  tableMesh.receiveShadow = true;
  group.add(tableMesh);

  // Lớp bóng tiếp xúc mềm (Contact Shadow) dưới đáy bàn cờ và khay xúc xắc giúp khối đặt chắc trên mặt bàn
  const rectContactShadowTex = trackTex(createRectContactShadowTexture());
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: rectContactShadowTex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const boardShadowGeo = trackGeo(
    new THREE.PlaneGeometry(BOARD_OUTER_SIZE + 2.5, BOARD_OUTER_SIZE + 2.5),
  );
  boardShadowGeo.rotateX(-Math.PI / 2);
  const boardContactShadow = new THREE.Mesh(boardShadowGeo, contactShadowMat);
  // Dịch nhẹ +X/+Z theo hướng ánh nắng xiên từ góc trên-trái [-10, 14, 9]
  boardContactShadow.position.set(0.32, TABLE_TOP_Y + 0.004, 0.28);
  group.add(boardContactShadow);

  // 2. Thân bàn cờ nhựa/gỗ đồ chơi màu kem sữa dày dặn (~0.54) bo tròn cạnh mềm mại
  const toyCreamTex = trackTex(createToyCreamTexture());
  const toyCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: toyCreamTex,
      roughness: 0.64,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );
  // Nền rãnh màu be tối hơn (#d6c7b0) để 56 viên gạch trắng kem nổi bật rõ từng viên
  const groutBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6c7b0,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.04,
    }),
  );

  const exactHalfOuter = BOARD_OUTER_SIZE / 2; // 8.42
  const exactCornerRadius = 1.14;

  // Khối thân bàn cờ dày dặn từ TABLE_TOP_Y (-0.54) lên y = -0.055 (đúng biên exactHalfOuter sau khi bevel!)
  const baseBevel = 0.065;
  const boardBodyHeight = Math.abs(TABLE_TOP_Y) - 0.055; // 0.485
  const boardBodyShape = createRoundedRectShape(
    BOARD_OUTER_SIZE - baseBevel * 2,
    BOARD_OUTER_SIZE - baseBevel * 2,
    exactCornerRadius - baseBevel,
  );
  const boardBaseGeo = trackGeo(
    new THREE.ExtrudeGeometry(boardBodyShape, {
      depth: boardBodyHeight - baseBevel * 2,
      bevelEnabled: true,
      bevelThickness: baseBevel,
      bevelSize: baseBevel,
      bevelSegments: 4,
      curveSegments: 16,
    }),
  );
  boardBaseGeo.rotateX(-Math.PI / 2);
  boardBaseGeo.translate(0, baseBevel, 0);
  boardBaseGeo.computeVertexNormals();
  const boardBase = new THREE.Mesh(boardBaseGeo, toyCreamMat);
  boardBase.position.set(0, TABLE_TOP_Y, 0); // từ -0.54 lên -0.055
  boardBase.castShadow = true;
  boardBase.receiveShadow = true;
  group.add(boardBase);

  // Viền khung kem sữa nổi gọn bao quanh sân chơi (từ -0.055 lên +0.075, cùng chính xác exactHalfOuter = 8.42!)
  const rimBevel = 0.04;
  const rimHeight = 0.13;
  const outerRimShape = createRoundedRectShape(
    BOARD_OUTER_SIZE - rimBevel * 2,
    BOARD_OUTER_SIZE - rimBevel * 2,
    exactCornerRadius - rimBevel,
  );
  outerRimShape.holes.push(
    createRoundedRectPath(
      BOARD_SIZE + 0.14 + rimBevel * 2,
      BOARD_SIZE + 0.14 + rimBevel * 2,
      0.34,
      true,
    ),
  );
  const outerRimGeo = trackGeo(
    new THREE.ExtrudeGeometry(outerRimShape, {
      depth: rimHeight - rimBevel * 2,
      bevelEnabled: true,
      bevelThickness: rimBevel,
      bevelSize: rimBevel,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  outerRimGeo.rotateX(-Math.PI / 2);
  outerRimGeo.translate(0, rimBevel, 0);
  outerRimGeo.computeVertexNormals();
  const outerRim = new THREE.Mesh(outerRimGeo, toyCreamMat);
  outerRim.position.set(0, -0.055, 0); // từ -0.055 lên +0.075
  outerRim.castShadow = true;
  outerRim.receiveShadow = true;
  group.add(outerRim);

  // Tấm nền rãnh khe gạch hình chữ thập màu be tối (#d6c7b0) từ y = -0.055 lên y = 0.000
  const groutCrossGeo = trackGeo(
    createGroutCrossGeometry(BOARD_SIZE / 2 + 0.09, 1.56, 0.055),
  );
  const groutPlate = new THREE.Mesh(groutCrossGeo, groutBedMat);
  groutPlate.position.set(0, BOARD_SURFACE_Y, 0);
  groutPlate.receiveShadow = true;
  group.add(groutPlate);

  // Vật liệu 4 đội bão hòa cao tươi vui kiểu Nintendo
  const teamSolidMats = {} as Record<PlayerColor, THREE.MeshStandardMaterial>;
  const teamRimMats = {} as Record<PlayerColor, THREE.MeshStandardMaterial>;
  const teamWellMats = {} as Record<PlayerColor, THREE.MeshStandardMaterial>;
  const teamTileSideMats = {} as Record<PlayerColor, THREE.MeshStandardMaterial>;
  const teamBumperMats = {} as Record<PlayerColor, THREE.MeshStandardMaterial>;

  for (const color of PLAYER_COLORS) {
    const yardTheme = YARD_SOLID_THEMES[color];
    teamSolidMats[color] = trackMat(
      new THREE.MeshStandardMaterial({
        color: yardTheme.fillHex,
        roughness: 0.56,
        metalness: 0.0,
        envMapIntensity: 0.1,
      }),
    );
    teamRimMats[color] = trackMat(
      new THREE.MeshStandardMaterial({
        color: yardTheme.rimHex,
        roughness: 0.5,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    );
    teamWellMats[color] = trackMat(
      new THREE.MeshStandardMaterial({
        color: yardTheme.wellHex,
        roughness: 0.76,
        metalness: 0.0,
        envMapIntensity: 0.04,
      }),
    );
    teamTileSideMats[color] = trackMat(
      new THREE.MeshStandardMaterial({
        color: yardTheme.rimHex,
        roughness: 0.52,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    );
    teamBumperMats[color] = trackMat(
      new THREE.MeshStandardMaterial({
        color: yardTheme.fillHex,
        roughness: 0.48,
        metalness: 0.0,
        envMapIntensity: 0.12,
      }),
    );
  }

  // 3. 4 miếng ốp góc ôm khít 100% cùng tọa độ & bán kính bo góc của khung bàn cờ, cùng độ cao Y!
  const bumperTotalHeight = Math.abs(TABLE_TOP_Y) + 0.092; // từ -0.53 lên +0.102 (ôm khít khung -0.54..+0.075!)
  const slimBumperGeo = trackGeo(
    createFittedCornerBumperGeometry(
      exactHalfOuter + 0.02, // ôm sát mép ngoài 8.44 (chỉ dày hơn 0.02 tránh Z-fighting, ZERO hở/lệch!)
      exactHalfOuter - 0.5, // bề rộng gọn 0.52 ôm khít dải viền bo góc
      exactCornerRadius + 0.02,
      bumperTotalHeight,
    ),
  );
  const cornerPlacements: Array<{ color: PlayerColor; rotY: number }> = [
    { color: 'blue', rotY: 0 }, // Top-Right (+X, -Z)
    { color: 'yellow', rotY: Math.PI / 2 }, // Top-Left (-X, -Z)
    { color: 'green', rotY: Math.PI }, // Bottom-Left (-X, +Z)
    { color: 'red', rotY: -Math.PI / 2 }, // Bottom-Right (+X, +Z)
  ];
  for (const item of cornerPlacements) {
    const bumper = new THREE.Mesh(slimBumperGeo, teamBumperMats[item.color]);
    bumper.position.set(0, TABLE_TOP_Y + 0.01, 0);
    bumper.rotation.y = item.rotY;
    bumper.castShadow = true;
    bumper.receiveShadow = true;
    group.add(bumper);
  }

  // 4. 56 viên gạch vuông bo góc nổi 3D cao rõ rệt (height = 0.12) màu trắng kem (#fdfaf2) với cạnh vát mềm
  const trackTileGeo = trackGeo(
    createBeveledSquareTileGeometry(0.86, TRACK_TILE_SURFACE_Y, 0.86, 0.16, 0.028),
  );
  const indexBadgeGeo = trackGeo(new THREE.PlaneGeometry(0.52, 0.52));

  const regularTileTopTex = trackTex(createRegularTrackTileTexture());
  const regularTileTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: regularTileTopTex,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
  );
  const regularTileSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xece3d3,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );
  const regularTileMats = [regularTileTopMat, regularTileSideMat];

  TRACK_COORDS.forEach((coord, index) => {
    const special = getTrackSpecialInfo(index);
    let tileMats: THREE.Material[];

    if (special.startOf) {
      const startTex = trackTex(createStartTileTexture(special.startOf));
      const startTopMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: startTex,
          roughness: 0.56,
          metalness: 0.0,
          envMapIntensity: 0.12,
        }),
      );
      tileMats = [startTopMat, teamTileSideMats[special.startOf]];
    } else if (special.homeEntryOf) {
      const cfg = PLAYER_BOARD_CONFIG[special.homeEntryOf];
      const arrowAngle = getGateArrowCanvasAngle(cfg.homeAxis, cfg.homeSign);
      const gateTex = trackTex(
        createGateTileTexture(special.homeEntryOf, arrowAngle),
      );
      const gateTopMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: gateTex,
          roughness: 0.62,
          metalness: 0.0,
          envMapIntensity: 0.1,
        }),
      );
      tileMats = [gateTopMat, regularTileSideMat];
    } else {
      tileMats = regularTileMats;
    }

    const tileMesh = new THREE.Mesh(trackTileGeo, tileMats);
    tileMesh.position.set(coord.x, BOARD_SURFACE_Y, coord.z);
    tileMesh.castShadow = true;
    tileMesh.receiveShadow = true;
    group.add(tileMesh);

    const badgeTex = trackTex(createTrackIndexBadgeTexture(index));
    const badgeMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: badgeTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const badge = new THREE.Mesh(indexBadgeGeo, badgeMat);
    badge.rotation.x = -Math.PI / 2;
    badge.position.set(coord.x, TRACK_HIGHLIGHT_Y, coord.z);
    indexLabelsGroup.add(badge);
  });

  // 5. 4 Chuồng chờ tô đặc màu mịn + đục 4 hốc tròn lõm sâu thật (đáy hốc tối hơn ~20%) + nhãn bo tròn giữa chuồng
  const yardOuterSize = 5.76;
  const yardInnerSize = 5.42;
  const yardDeckThickness = STABLE_YARD_SURFACE_Y - STABLE_PAD_SURFACE_Y; // 0.06 - (-0.025) = 0.085
  const yardHoleRadius = 0.65;

  const yardDeckGeo = trackGeo(
    createPerforatedYardDeckGeometry(
      yardInnerSize,
      yardDeckThickness,
      yardHoleRadius,
      LOCAL_STABLE_OFFSETS,
    ),
  );
  const yardRimGeo = trackGeo(
    createYardBorderRimGeometry(yardOuterSize, yardInnerSize - 0.06, 0.16),
  );
  const wellBaseDiskGeo = trackGeo(new THREE.CylinderGeometry(0.7, 0.7, 0.03, 28));
  const nameplateGeo = trackGeo(
    createBeveledSquareTileGeometry(1.88, 0.022, 0.56, 0.27, 0.008),
  );

  for (const color of PLAYER_COLORS) {
    const cfg = PLAYER_BOARD_CONFIG[color];
    const centerX = cfg.cornerSignX * 4.5;
    const centerZ = cfg.cornerSignZ * 4.5;

    // 4 đĩa đáy hốc lõm màu tối hơn ~20% nằm ngay dưới 4 lỗ tròn của mặt chuồng (y = -0.05 -> -0.02)
    for (const slotCoord of STABLE_COORDS[color]) {
      const wellFloor = new THREE.Mesh(wellBaseDiskGeo, teamWellMats[color]);
      wellFloor.position.set(slotCoord.x, STABLE_PAD_SURFACE_Y - 0.015, slotCoord.z);
      wellFloor.receiveShadow = true;
      group.add(wellFloor);
    }

    // Tấm lòng chuồng đặc màu có 4 lỗ tròn lõm thật (y = -0.02 -> +0.05)
    const yardDeck = new THREE.Mesh(yardDeckGeo, teamSolidMats[color]);
    yardDeck.position.set(centerX, STABLE_PAD_SURFACE_Y, centerZ);
    yardDeck.castShadow = true;
    yardDeck.receiveShadow = true;
    group.add(yardDeck);

    // Viền bo góc nổi nhẹ ôm gọn quanh chuồng (y = -0.03 -> +0.11)
    const yardRim = new THREE.Mesh(yardRimGeo, teamRimMats[color]);
    yardRim.position.set(centerX, -0.03, centerZ);
    yardRim.castShadow = true;
    yardRim.receiveShadow = true;
    group.add(yardRim);

    // Thẻ nhãn bo tròn nhỏ cùng tông sáng hơn đặt gọn chính giữa chuồng (y = +0.05 -> +0.072)
    const plateTex = trackTex(createYardNameplateTexture(color));
    const plateTopMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.66,
        metalness: 0.0,
        envMapIntensity: 0.08,
      }),
    );
    const nameplate = new THREE.Mesh(nameplateGeo, [
      plateTopMat,
      teamRimMats[color],
    ]);
    nameplate.position.set(centerX, STABLE_YARD_SURFACE_Y + 0.002, centerZ);
    nameplate.castShadow = true;
    nameplate.receiveShadow = true;
    group.add(nameplate);

    // 6. Dãy 6 bậc thang về đích dạng gạch vuông bo góc nổi 3D cùng kích thước, chữ số trắng đậm
    HOME_STAIR_COORDS[color].forEach((stairCoord, idx) => {
      const stepNumber = idx + 1;
      const stairSurfaceY = stairCoord.y - HOME_STAIR_PIECE_OFFSET;
      const stairGeo = trackGeo(
        createBeveledSquareTileGeometry(0.87, stairSurfaceY, 0.87, 0.16, 0.022),
      );
      const stairTex = trackTex(createStairNumberTexture(stepNumber, color));
      const stairTopMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: stairTex,
          roughness: 0.56,
          metalness: 0.0,
          envMapIntensity: 0.12,
        }),
      );

      const stairMesh = new THREE.Mesh(stairGeo, [
        stairTopMat,
        teamTileSideMats[color],
      ]);
      stairMesh.position.set(stairCoord.x, BOARD_SURFACE_Y, stairCoord.z);
      stairMesh.castShadow = true;
      stairMesh.receiveShadow = true;
      group.add(stairMesh);
    });
  }

  // 7. Tâm bàn cờ (0, 0) + Ngôi sao 3D mập mạp mạ vàng & tia sáng hoạt hình lấp lánh nhẹ
  const crownBaseGeo = trackGeo(
    createBeveledSquareTileGeometry(0.92, CENTER_CROWN_TOP_Y, 0.92, 0.18, 0.024),
  );
  const crownTex = trackTex(createCenterCrownTexture());
  const crownTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: crownTex,
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.1,
    }),
  );
  const crownBase = new THREE.Mesh(crownBaseGeo, [crownTopMat, regularTileSideMat]);
  crownBase.position.set(0, BOARD_SURFACE_Y, 0);
  crownBase.castShadow = true;
  crownBase.receiveShadow = true;
  group.add(crownBase);

  const chubbyStarGeo = trackGeo(createChubbyStarGeometry());
  const chubbyStarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffcd29,
      roughness: 0.34,
      metalness: 0.4,
      envMapIntensity: 0.25,
    }),
  );
  const centerStarGroup = new THREE.Group();
  const starBaseY = CENTER_CROWN_TOP_Y + 0.085;
  centerStarGroup.position.set(0, starBaseY, 0);
  const chubbyStar = new THREE.Mesh(chubbyStarGeo, chubbyStarMat);
  chubbyStar.castShadow = true;
  chubbyStar.receiveShadow = true;
  centerStarGroup.add(chubbyStar);
  group.add(centerStarGroup);

  const sparkleGeo = trackGeo(createCartoonSparkleGeometry());
  const sparkleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff8c8,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const sparkleMeshes: Array<{ mesh: THREE.Mesh; angle: number; baseY: number }> =
    [];
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const sparkle = new THREE.Mesh(sparkleGeo, sparkleMat);
    const radius = 0.54;
    const baseY = CENTER_CROWN_TOP_Y + 0.25 + (i % 2) * 0.12;
    sparkle.position.set(
      Math.cos(angle) * radius,
      baseY,
      Math.sin(angle) * radius,
    );
    sparkle.rotation.x = -Math.PI / 3;
    group.add(sparkle);
    sparkleMeshes.push({ mesh: sparkle, angle, baseY });
  }

  // 8. Khay xúc xắc khung gỗ nâu ấm bo góc tròn (#b07d4f), KHÔNG có 2 chấm màu, lòng nỉ xanh rêu (#2d6a4f) sâu lòng
  const trayGroup = new THREE.Group();
  trayGroup.name = 'DiceTray';
  const trayWallThick = 0.28;
  const trayBaseHeight = 0.14;
  const outerW = DICE_TRAY_INNER_WIDTH + trayWallThick * 2;
  const outerD = DICE_TRAY_INNER_DEPTH + trayWallThick * 2;

  const warmWoodTex = trackTex(createWarmWoodTrayTexture());
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: warmWoodTex,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  // Đáy lót nỉ xanh rêu sâu lòng (#2d6a4f)
  const feltTex = trackTex(createFeltTexture());
  const feltTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: feltTex,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.04,
    }),
  );
  const trayFloorGeo = trackGeo(
    new THREE.BoxGeometry(
      DICE_TRAY_INNER_WIDTH + 0.1,
      trayBaseHeight,
      DICE_TRAY_INNER_DEPTH + 0.1,
    ),
  );
  const trayFloor = new THREE.Mesh(trayFloorGeo, [
    warmWoodMat,
    warmWoodMat,
    feltTopMat,
    warmWoodMat,
    warmWoodMat,
    warmWoodMat,
  ]);
  trayFloor.position.set(
    DICE_TRAY_CENTER.x,
    TABLE_TOP_Y + trayBaseHeight / 2,
    DICE_TRAY_CENTER.z,
  );
  trayFloor.castShadow = true;
  trayFloor.receiveShadow = true;
  trayGroup.add(trayFloor);

  // Thành khay gỗ nâu ấm nguyên khối bo góc mềm cao sâu lòng (từ -0.56 lên -0.02)
  const trayRimShape = createRoundedRectShape(outerW - 0.1, outerD - 0.1, 0.42);
  trayRimShape.holes.push(
    createRoundedRectPath(
      DICE_TRAY_INNER_WIDTH,
      DICE_TRAY_INNER_DEPTH,
      0.24,
      true,
    ),
  );
  const trayRimGeo = trackGeo(
    new THREE.ExtrudeGeometry(trayRimShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 14,
    }),
  );
  trayRimGeo.rotateX(-Math.PI / 2);
  trayRimGeo.computeVertexNormals();
  const trayRim = new THREE.Mesh(trayRimGeo, warmWoodMat);
  trayRim.position.set(
    DICE_TRAY_CENTER.x,
    TABLE_TOP_Y + 0.05,
    DICE_TRAY_CENTER.z,
  );
  trayRim.castShadow = true;
  trayRim.receiveShadow = true;
  // Bóng tiếp xúc mềm dưới đáy khay xúc xắc gỗ
  const trayShadowGeo = trackGeo(
    new THREE.PlaneGeometry(outerW + 1.25, outerD + 1.25),
  );
  trayShadowGeo.rotateX(-Math.PI / 2);
  const trayContactShadow = new THREE.Mesh(trayShadowGeo, contactShadowMat);
  trayContactShadow.position.set(
    DICE_TRAY_CENTER.x + 0.18,
    TABLE_TOP_Y + 0.004,
    DICE_TRAY_CENTER.z + 0.16,
  );
  trayGroup.add(trayContactShadow);

  trayGroup.add(trayRim);

  group.add(trayGroup);

  return {
    group,
    indexLabelsGroup,
    setIndexLabelsVisible(visible: boolean) {
      indexLabelsGroup.visible = visible;
    },
    update(elapsedTime: number) {
      centerStarGroup.position.y = starBaseY + Math.sin(elapsedTime * 2.2) * 0.022;
      centerStarGroup.rotation.y = Math.sin(elapsedTime * 0.8) * 0.15;

      for (let i = 0; i < sparkleMeshes.length; i += 1) {
        const sp = sparkleMeshes[i];
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.4 + i * 1.55);
        const s = 0.55 + pulse * 0.52;
        sp.mesh.scale.set(s, s, 1);
        sp.mesh.position.y = sp.baseY + Math.sin(elapsedTime * 2.4 + i) * 0.035;
        sp.mesh.rotation.z = elapsedTime * 0.9 + i;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
