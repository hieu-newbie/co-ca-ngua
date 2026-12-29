import type { DiceValue, GameConfig } from '../types';

export const DEFAULT_GAME_CONFIG: GameConfig = {
  playerCount: 2,
  diceCount: 2,
  enableBlocking: true,
};

/**
 * Giá trị xúc xắc hợp lệ để xuất quân ra ô xuất phát.
 */
export const SPAWN_DIE_VALUES: readonly DiceValue[] = [1, 6] as const;

/**
 * Thời gian tự động bỏ lượt khi không có nước đi hợp lệ (ms).
 */
export const AUTO_PASS_DELAY_MS = 1500;

export interface RuleGuideItem {
  readonly title: string;
  readonly description: string;
}

/**
 * Bảng tóm tắt luật chơi đồng bộ 100% với mã nguồn `src/engine/rules.ts`,
 * dùng để hiển thị trực tiếp trong màn hình hướng dẫn luật.
 */
export const VIETNAM_RULES_GUIDE: readonly RuleGuideItem[] = [
  {
    title: 'Chế độ 1 xúc xắc',
    description:
      'Đổ ra 1 hoặc 6 để xuất quân từ chuồng ra ô xuất phát (ngôi sao). Đổ được 1 hoặc 6 sẽ được tung thêm lượt sau khi đi xong.',
  },
  {
    title: 'Chế độ 2 xúc xắc',
    description:
      'Chỉ cần có ít nhất một viên ra 1 hoặc 6 (gồm 1-1, 6-6, 1-6 hoặc cặp có 1/6) là được dùng viên đó để xuất quân; viên còn lại tiếp tục đi tiếp. Khi cả 2 viên chưa dùng, bạn được chọn đi TỔNG 2 viên cho 1 quân hoặc TÁCH từng viên cho 2 quân khác nhau. Đổ được bộ đôi (1-1, 2-2... 6-6) sẽ được thêm lượt.',
  },
  {
    title: 'Luật đá quân',
    description:
      'Đi vào đúng ô đang có quân đối thủ (kể cả khi vừa xuất quân vào ô xuất phát) sẽ đá quân đó bay về chuồng chờ. Không được đi vào ô đang có quân cùng màu.',
  },
  {
    title: 'Luật cản đường (tùy chọn bật/tắt)',
    description:
      'Khi bật: không được nhảy xuyên qua bất kỳ quân nào (cả quân mình lẫn quân địch) trên đường đi vòng ngoài; nếu đứng sát ô cửa chuồng mà bị chặn hoặc vượt quá cửa chuồng sẽ không thể đi.',
  },
  {
    title: 'Về đích & Lên chuồng (bậc 1–6)',
    description:
      'Phải dừng đúng ở ô cửa chuồng (có mũi tên màu) trước khi lên bậc. Từ cửa chuồng đổ số N (1–6) sẽ lên thẳng bậc N. Khi đã ở bậc k, muốn leo lên bậc cao hơn phải đổ đúng số bậc đích N (k < N ≤ 6) và không được nhảy qua quân mình đang đứng ở bậc trung gian.',
  },
  {
    title: 'Tự động bỏ lượt & Thắng cuộc',
    description:
      'Nếu không có nước đi nào hợp lệ, hệ thống thông báo ngắn rồi tự chuyển lượt sau 1,5 giây. Người đầu tiên đưa đủ 4 quân vào 4 bậc đích cao nhất (6, 5, 4, 3) sẽ giành chiến thắng.',
  },
];
