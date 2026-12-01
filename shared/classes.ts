import type { ClassId } from './types';

export interface ClassDef {
  id: ClassId;
  name: string;
  /** Khái niệm trong bài mà class đại diện. */
  concept: string;
  /** Định nghĩa ngắn, hiện trên thẻ class (ôn bài). */
  definition: string;
  role: string;
  hp: number;
  dmgMult: number;
  passive: { name: string; desc: string };
}

/**
 * Chỉ số cân bằng. Chỉnh bằng `npm run simulate`.
 * Thứ tự trong mảng cũng là thứ tự phá hoà khi tự chọn mục tiêu.
 */
export const CLASSES: ClassDef[] = [
  {
    id: 'binh-dang',
    name: 'Bình Đẳng',
    concept: 'Cương lĩnh dân tộc – nội dung 1',
    definition:
      'Các dân tộc hoàn toàn bình đẳng: không phân biệt lớn hay nhỏ, trình độ cao hay thấp, trên mọi lĩnh vực.',
    role: 'Cân bằng',
    hp: 100,
    dmgMult: 1.0,
    passive: {
      name: 'Không phân biệt lớn – nhỏ',
      desc: 'Đánh đội đang nhiều máu hơn mình: +30% sát thương.',
    },
  },
  {
    id: 'tu-quyet',
    name: 'Tự Quyết',
    concept: 'Cương lĩnh dân tộc – nội dung 2',
    definition:
      'Các dân tộc được quyền tự quyết: tự quyết định chế độ chính trị, con đường phát triển; quyền tách ra và quyền tự nguyện liên hiệp.',
    role: 'Sát thủ',
    hp: 105,
    dmgMult: 1.25,
    passive: {
      name: 'Tự quyết vận mệnh',
      desc: 'Trả lời Hoàn hảo: đòn đánh ×1.5, nhưng không được hồi máu.',
    },
  },
  {
    id: 'lien-hiep-cong-nhan',
    name: 'Liên Hiệp Công Nhân',
    concept: 'Cương lĩnh dân tộc – nội dung 3',
    definition:
      'Liên hiệp công nhân tất cả các dân tộc: thống nhất giải phóng dân tộc với giải phóng giai cấp, đoàn kết nhân dân lao động.',
    role: 'Hồi máu',
    hp: 100,
    dmgMult: 0.9,
    passive: {
      name: 'Đoàn kết giai cấp',
      desc: 'Trả lời Hoàn hảo: hồi +10 máu (gấp đôi đội khác).',
    },
  },
  {
    id: 'tach-ra',
    name: 'Xu Hướng Tách Ra',
    concept: 'Xu hướng khách quan thứ nhất',
    definition:
      'Cộng đồng dân cư muốn tách ra để hình thành cộng đồng dân tộc độc lập.',
    role: 'Né tránh',
    hp: 98,
    dmgMult: 1.2,
    passive: {
      name: 'Tách ra độc lập',
      desc: 'Lần đầu còn ≤ 30 máu: miễn mọi đòn của đối thủ trong câu kế tiếp.',
    },
  },
  {
    id: 'lien-hiep',
    name: 'Xu Hướng Liên Hiệp',
    concept: 'Xu hướng khách quan thứ hai',
    definition:
      'Các dân tộc trong từng quốc gia, thậm chí ở nhiều quốc gia, muốn liên hiệp lại với nhau.',
    role: 'Đỡ đòn',
    hp: 130,
    dmgMult: 0.8,
    passive: {
      name: 'Liên hiệp lại',
      desc: 'Câu nào bị từ 2 đội trở lên cùng đánh: giảm 30% sát thương nhận.',
    },
  },
  {
    id: 'y-thuc',
    name: 'Ý Thức Tộc Người',
    concept: 'Đặc trưng thứ ba của tộc người',
    definition:
      'Ý thức tự giác tộc người: các thành viên tự nhận mình thuộc về cộng đồng tộc người, gìn giữ bản sắc của mình.',
    role: 'Phản đòn',
    hp: 110,
    dmgMult: 0.9,
    passive: {
      name: 'Tự giác bảo vệ bản sắc',
      desc: 'Phản lại 30% sát thương thực nhận cho từng đội tấn công.',
    },
  },
];

export const CLASS_BY_ID: Record<ClassId, ClassDef> = Object.fromEntries(
  CLASSES.map((c) => [c.id, c]),
) as Record<ClassId, ClassDef>;

export const CLASS_IDS: ClassId[] = CLASSES.map((c) => c.id);
