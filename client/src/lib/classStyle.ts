import { Fingerprint, HeartHandshake, Link2, Scale, Split, Swords, type LucideIcon } from 'lucide-react';
import type { ClassId } from '../../../shared/types';

/** Màu + icon nhận diện từng class. Màu đủ tương phản trên nền tối, phân biệt được cả khi chiếu. */
export const CLASS_STYLE: Record<ClassId, { color: string; soft: string; icon: LucideIcon; short: string }> = {
  'binh-dang': { color: '#4fa3ff', soft: 'rgb(79 163 255 / 0.16)', icon: Scale, short: 'Bình Đẳng' },
  'tu-quyet': { color: '#ff6b6e', soft: 'rgb(255 107 110 / 0.16)', icon: Swords, short: 'Tự Quyết' },
  'lien-hiep-cong-nhan': { color: '#3ccb7f', soft: 'rgb(60 203 127 / 0.16)', icon: HeartHandshake, short: 'Liên Hiệp CN' },
  'tach-ra': { color: '#b78cff', soft: 'rgb(183 140 255 / 0.16)', icon: Split, short: 'Tách Ra' },
  'lien-hiep': { color: '#f5a524', soft: 'rgb(245 165 36 / 0.16)', icon: Link2, short: 'Liên Hiệp' },
  'y-thuc': { color: '#2ed3c6', soft: 'rgb(46 211 198 / 0.16)', icon: Fingerprint, short: 'Ý Thức' },
};
