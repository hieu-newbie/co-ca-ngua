import * as THREE from 'three';
import type { PlayerColor } from '../types';
import { PLAYER_BOARD_CONFIG } from './boardCoords';

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
}

const ROUNDED_FONT =
  "'Baloo 2', 'Nunito', 'Quicksand', ui-rounded, 'SF Pro Rounded', system-ui, sans-serif";

/**
 * Mặt bàn gỗ sồi vàng mật ong đậm ấm áp (#c99c68) với vân gỗ mềm, giúp bàn cờ kem sữa nổi bật rực rỡ.
 */
export function createWoodTableTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#d3a874');
  baseGrad.addColorStop(0.5, '#c99c68');
  baseGrad.addColorStop(1, '#bf905c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const plankCount = 4;
  const plankH = size / plankCount;
  const plankTints = [
    'rgba(246, 214, 168, 0.16)',
    'rgba(142, 92, 42, 0.15)',
    'rgba(236, 198, 146, 0.12)',
    'rgba(130, 82, 36, 0.13)',
  ];

  for (let p = 0; p < plankCount; p += 1) {
    const y0 = p * plankH;
    ctx.fillStyle = plankTints[p % plankTints.length];
    ctx.fillRect(0, y0, size, plankH);

    // Vân gỗ sồi ấm mềm mại
    for (let i = 0; i < 40; i += 1) {
      const yBase = y0 + ((i + 0.5) / 40) * plankH;
      const alpha = 0.05 + ((i * 17 + p * 11) % 8) * 0.008;
      ctx.strokeStyle =
        i % 3 === 0
          ? `rgba(112, 68, 26, ${alpha})`
          : `rgba(250, 224, 184, ${alpha * 0.72})`;
      ctx.lineWidth = 1.1 + (i % 3) * 0.55;
      ctx.beginPath();
      const freq = 0.01 + (i % 4) * 0.0022;
      const amp = 1.9 + (i % 3) * 0.9;
      const phase = p * 2.2 + i * 0.42;
      for (let x = 0; x <= size; x += 16) {
        const y = yBase + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    // Đường ghép tấm gỗ nâu ấm tự nhiên
    ctx.strokeStyle = 'rgba(110, 68, 28, 0.28)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(size, y0);
    ctx.stroke();
  }

  return configureTexture(canvas, 5, 5);
}

/**
 * Vân gỗ nâu ấm (#b07d4f) cho khung khay xúc xắc bo góc tròn.
 */
export function createWarmWoodTrayTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#bf8c5d');
  grad.addColorStop(0.5, '#b07d4f');
  grad.addColorStop(1, '#9e6d42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i += 1) {
    const y = (i / 42) * size;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(92, 54, 24, 0.2)' : 'rgba(242, 206, 166, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y + Math.sin(x * 0.024 + i * 0.48) * 1.8;
      if (x === 0) {
        ctx.moveTo(x, yy);
      } else {
        ctx.lineTo(x, yy);
      }
    }
    ctx.stroke();
  }

  return configureTexture(canvas, 2, 2);
}

/**
 * Chất liệu kem sữa mịn cho khung bàn cờ (#f7efe0).
 */
export function createToyCreamTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#faf4e8');
  grad.addColorStop(0.5, '#f4ead8');
  grad.addColorStop(1, '#eee1ca');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return configureTexture(canvas, 2, 2);
}

/**
 * Lót nỉ xanh rêu đậm sâu lòng (#2d6a4f) cho đáy khay xúc xắc gỗ.
 */
export function createFeltTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    24,
    size / 2,
    size / 2,
    size * 0.72,
  );
  grad.addColorStop(0, '#367d5e');
  grad.addColorStop(0.75, '#2d6a4f');
  grad.addColorStop(1, '#21523c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i += 1) {
    const x = (i * 97) % size;
    const y = (i * 53 + Math.floor(i / 20) * 13) % size;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Viền đổ bóng mềm dọc mép trong khay gỗ tạo chiều sâu hộc xúc xắc
  ctx.strokeStyle = 'rgba(10, 32, 20, 0.34)';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  return configureTexture(canvas);
}

export interface YardColorTheme {
  readonly fillHex: number;
  readonly rimHex: number;
  readonly wellHex: number;
  readonly pillBg: string;
  readonly pillBorder: string;
  readonly textColor: string;
}

/**
 * Bảng màu đặc tươi bão hòa cao (+18%) phong cách đồ chơi Nintendo cho 4 chuồng chờ,
 * đáy 4 hốc tròn tối sâu hơn ~22% và tương phản rõ với quân ngựa vinyl đậm màu hơn 1 tông.
 */
export const YARD_SOLID_THEMES: Record<PlayerColor, YardColorTheme> = {
  yellow: {
    fillHex: 0xffd23f,
    rimHex: 0xeba912,
    wellHex: 0xc99310,
    pillBg: '#fff1a8',
    pillBorder: '#e2a614',
    textColor: '#804d00',
  },
  blue: {
    fillHex: 0x459ef0,
    rimHex: 0x247cd4,
    wellHex: 0x256cb5,
    pillBg: '#a6d9ff',
    pillBorder: '#2c84db',
    textColor: '#12427a',
  },
  green: {
    fillHex: 0x47c46a,
    rimHex: 0x28a34c,
    wellHex: 0x288542,
    pillBg: '#aaf0bc',
    pillBorder: '#30ab54',
    textColor: '#115424',
  },
  red: {
    fillHex: 0xf0584d,
    rimHex: 0xd1382e,
    wellHex: 0xb32c24,
    pillBg: '#ffada6',
    pillBorder: '#d94138',
    textColor: '#7d1912',
  },
};

/**
 * Nhãn chữ bo tròn nhỏ cùng tông sáng hơn đặt gọn ở tâm mỗi chuồng chờ.
 */
export function createYardNameplateTexture(
  color: PlayerColor,
): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const palette = PLAYER_BOARD_CONFIG[color].palette;
  const theme = YARD_SOLID_THEMES[color];

  ctx.fillStyle = theme.pillBg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = theme.pillBorder;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, 72);
  ctx.stroke();

  ctx.fillStyle = theme.textColor;
  ctx.font = `800 66px ${ROUNDED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.labelVi.toUpperCase(), w / 2, h / 2 + 4);

  return configureTexture(canvas);
}

/**
 * Mặt trên gạch vuông bo góc cho các bậc thang về đích 1–6: màu đậm theo đội, chữ số trắng đậm sắc nét.
 */
export function createStairNumberTexture(
  step: number,
  color: PlayerColor,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const palette = PLAYER_BOARD_CONFIG[color].palette;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, palette.cssRing);
  grad.addColorStop(1, palette.cssHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Viền sáng mảnh mềm theo mép gạch
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(14, 14, size - 28, size - 28, 38);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 144px ${ROUNDED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 4;
  ctx.fillText(String(step), size / 2, size / 2 + 6);

  return configureTexture(canvas);
}

/**
 * Mặt trên gạch vuông bo góc ô xuất quân (màu đội + ngôi sao trắng mập ở giữa).
 */
export function createStartTileTexture(
  color: PlayerColor,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const palette = PLAYER_BOARD_CONFIG[color].palette;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, palette.cssRing);
  grad.addColorStop(1, palette.cssHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const outerR = 72;
  const innerR = 33;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#fffdf8';
  ctx.fill();

  return configureTexture(canvas);
}

/**
 * Mặt trên gạch vuông bo góc ô cửa về đích (trắng kem + mũi tên màu đội sắc nét).
 */
export function createGateTileTexture(
  color: PlayerColor,
  arrowAngleRad: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const palette = PLAYER_BOARD_CONFIG[color].palette;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#fdfaf2';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = palette.cssHex;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(18, 18, size - 36, size - 36, 36);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(arrowAngleRad);
  ctx.fillStyle = palette.cssHex;
  ctx.strokeStyle = palette.cssHex;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(46, 4);
  ctx.lineTo(18, 4);
  ctx.lineTo(18, 52);
  ctx.lineTo(-18, 52);
  ctx.lineTo(-18, 4);
  ctx.lineTo(-46, 4);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  return configureTexture(canvas);
}

/**
 * Mặt trên gạch vuông bo góc đường đi thường màu trắng kem mịn (#fdfaf2).
 */
export function createRegularTrackTileTexture(): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#fffdf9');
  grad.addColorStop(0.55, '#fdfaf2');
  grad.addColorStop(1, '#f4ede0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Đường viền bóng mịn tinh tế sát cạnh gạch
  ctx.strokeStyle = 'rgba(205, 190, 168, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(10, 10, size - 20, size - 20, 28);
  ctx.stroke();

  return configureTexture(canvas);
}

/**
 * Mặt bệ trung tâm dưới ngôi sao vàng mập mạp.
 */
export function createCenterCrownTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  ctx.fillStyle = '#fff9eb';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#f4c943';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(14, 14, size - 28, size - 28, 44);
  ctx.stroke();

  return configureTexture(canvas);
}

/**
 * Vòng sáng vàng dịu dưới chân quân ngựa (gộp 1 texture phẳng -> 0 alpha-sorting flicker).
 */
export function createHorseHighlightTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 46, cx, cx, 124);
  grad.addColorStop(0, 'rgba(255, 218, 72, 0.0)');
  grad.addColorStop(0.5, 'rgba(255, 218, 72, 0.55)');
  grad.addColorStop(0.78, 'rgba(255, 200, 40, 0.25)');
  grad.addColorStop(1, 'rgba(255, 200, 40, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cx, 92, 0, Math.PI * 2);
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(255, 222, 82, 0.95)';
  ctx.stroke();

  return configureTexture(canvas);
}

/**
 * Đĩa + viền ô đích dự kiến gộp 1 texture phẳng (không xếp 2 plane chồng nhau).
 */
export function createMovePreviewTexture(
  isCapture: boolean,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const cx = size / 2;
  const fillRgb = isCapture ? '232, 90, 80' : '64, 185, 108';

  ctx.beginPath();
  ctx.arc(cx, cx, 108, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${fillRgb}, 0.26)`;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cx, 98, 0, Math.PI * 2);
  ctx.lineWidth = 20;
  ctx.strokeStyle = `rgba(${fillRgb}, 0.92)`;
  ctx.stroke();

  return configureTexture(canvas);
}

/**
 * Bóng tiếp xúc mềm hình chữ nhật bo góc (Contact Shadow) đặt sát dưới đáy bàn cờ & khay xúc xắc.
 */
export function createRectContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.shadowColor = 'rgba(46, 22, 6, 0.72)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = 'rgba(46, 22, 6, 0.65)';
  ctx.beginPath();
  ctx.roundRect(30, 30, size - 60, size - 60, 26);
  ctx.fill();
  ctx.restore();

  return configureTexture(canvas);
}

/**
 * Bóng tiếp xúc mềm hình tròn (Contact Shadow) đặt sát dưới đế tròn từng quân ngựa.
 */
export function createCircleContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 10, cx, cx, 60);
  grad.addColorStop(0, 'rgba(42, 20, 6, 0.56)');
  grad.addColorStop(0.58, 'rgba(42, 20, 6, 0.34)');
  grad.addColorStop(1, 'rgba(42, 20, 6, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return configureTexture(canvas);
}

/**
 * Nhãn chỉ số 56 ô (0..55).
 */
export function createTrackIndexBadgeTexture(
  index: number,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return configureTexture(canvas);
  }

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 50, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(92, 62, 34, 0.88)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#ffd54f';
  ctx.stroke();

  ctx.fillStyle = '#fffdf7';
  ctx.font = `800 52px ${ROUNDED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(index), size / 2, size / 2 + 2);

  return configureTexture(canvas);
}
