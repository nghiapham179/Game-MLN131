/**
 * Nạp ảnh đuổi hình bắt chữ từ thư mục Ảnh/VNR202/ vào game.
 *
 *   Ảnh/VNR202/
 *     1. Tối Hậu Thư/      ← tên thư mục là đáp án (số thứ tự ở đầu để sắp câu, được bỏ khi hiện)
 *       1.jpg              ← các hình ghép lại, xếp theo tên file: trái → phải
 *       2.webp
 *       giai-thich.txt     ← (tuỳ chọn) nội dung thẻ "Kiến thức"
 *     2. Kháng Chiến/
 *       ...
 *
 * 8 thư mục đầu là 8 câu chính, các thư mục sau là câu dự phòng.
 * Ảnh được chép sang hinh/ với tên số kèm mã băm (1-1-a3f9c2d1.webp…): không lộ đáp án, đổi ảnh thì tên đổi.
 *
 * Chạy:  npm run nap-anh            (ghi thật)
 *        npm run nap-anh -- --xem   (chỉ xem trước, không ghi gì)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'Ảnh', 'VNR202');
const OUT = path.join(ROOT, 'hinh');
const JSON_FILE = path.join(ROOT, 'server/data/questions.json');
const MAIN_COUNT = 8;
const MAX_IMAGES = 4;
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.svg', '.avif']);
/** Đuôi lạ trình duyệt không nhận theo tên: đổi khi chép (jfif chính là jpeg). */
const RENAME_EXT = { '.jfif': '.jpg', '.jpeg': '.jpg' };
const outExt = (f) => { const e = path.extname(f).toLowerCase(); return RENAME_EXT[e] ?? e; };
const PREVIEW = process.argv.includes('--xem');

const plain = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '');
const hash = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
const byName = (a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });

/**
 * Giải thích có sẵn cho các từ khoá của bài VNR202 – Nhóm 6 (dùng khi thư mục không có giai-thich.txt).
 * Nội dung theo "Tổng hợp nội dung bài Nhóm 6.md" (Giáo trình Lịch sử Đảng, tr.66–85).
 */
const KNOWN = {
  toihauthu: 'Trước ngày 19/12/1946, Chủ tịch Hồ Chí Minh nhiều lần đề nghị giải quyết bằng thương lượng nhưng không được đáp lại, Pháp còn gửi liền ba tối hậu thư. Ngày 18/12/1946, Hội nghị Ban Thường vụ Trung ương mở rộng ở Vạn Phúc quyết định phát động kháng chiến toàn quốc.',
  khangchien: 'Tối 19/12/1946, kháng chiến toàn quốc bùng nổ theo Lời kêu gọi toàn quốc kháng chiến của Chủ tịch Hồ Chí Minh; 20 giờ 3 phút pháo đài Láng nổ súng. Cuộc kháng chiến nổ ra sớm, không cân sức; Hà Nội chiến đấu 60 ngày đêm.',
  toandan: 'Đường lối kháng chiến: toàn dân, toàn diện, lâu dài, dựa vào sức mình là chính. Toàn dân là huy động mọi người dân tham gia kháng chiến.',
  toandien: 'Đường lối kháng chiến: toàn dân, toàn diện, lâu dài, dựa vào sức mình là chính. Toàn diện là đánh địch trên mọi mặt: quân sự, chính trị, kinh tế, văn hoá, ngoại giao.',
  laudai: 'Đường lối kháng chiến: toàn dân, toàn diện, lâu dài, dựa vào sức mình là chính. Pháp muốn đánh nhanh thắng nhanh, ta đánh lâu dài để có thời gian chuyển hoá lực lượng từ yếu thành mạnh.',
  tuluc: 'Dựa vào sức mình là chính: ta tự lực là chủ yếu, đồng thời tranh thủ giúp đỡ quốc tế khi có điều kiện. Đầu năm 1950, Trung Quốc (18/1) và Liên Xô (30/1) công nhận nước ta.',
  hauphuong: 'Giai đoạn 1947–1950, ta vừa đánh vừa xây dựng hậu phương: phong trào Thi đua ái quốc (11/6/1948), dân quân tự vệ và du kích lên tới khoảng 3 triệu người.',
  bimat: 'Ngày 11/11/1945, Đảng ra Thông cáo "tự ý giải tán", thực chất rút vào hoạt động bí mật để tránh mũi nhọn tấn công của kẻ thù. Tháng 2/1951, Đại hội II đưa Đảng ra hoạt động công khai.',
  congkhai: 'Tháng 2/1951, Đại hội II đưa Đảng ra hoạt động công khai với tên Đảng Lao động Việt Nam, khi thắng lợi Biên giới 1950 đã kết thúc thời kỳ chiến đấu trong vòng vây.',
  thongcao: 'Thông cáo ngày 11/11/1945: Đảng Cộng sản Đông Dương "tự ý giải tán", thực chất rút vào bí mật; đảng viên hoạt động trong Hội nghiên cứu chủ nghĩa Mác ở Đông Dương.',
  vietbac: 'Thu đông 1947, Pháp huy động khoảng 15.000 quân tấn công Việt Bắc. Sau 75 ngày đêm (kết thúc 21/12/1947), ta đánh bại cuộc tấn công.',
  biengioi: 'Chiến dịch Biên giới (16/9–17/10/1950) thắng lợi, kết thúc thời kỳ chiến đấu trong vòng vây.',
  vongvay: 'Chiến dịch Biên giới (16/9–17/10/1950) thắng lợi, kết thúc thời kỳ chiến đấu trong vòng vây.',
  nongvoi: 'Hạn chế giai đoạn 1947–1950: phát triển Đảng "quá nóng", chủ quan nóng vội muốn chuyển nhanh sang tổng phản công; Đảng ra chỉ thị uốn nắn.',
  daihoi: 'Đại hội II họp 11–19/2/1951 tại Vinh Quang, Chiêm Hóa, Tuyên Quang, là "Đại hội kháng chiến kiến quốc", thúc đẩy kháng chiến đến thắng lợi.',
  kienquoc: 'Đại hội II (2/1951) được gọi là "Đại hội kháng chiến kiến quốc": vừa đẩy mạnh kháng chiến, vừa xây dựng chế độ mới.',
  danglaodong: 'Tại Đại hội II (2/1951), Đảng ra hoạt động công khai với tên Đảng Lao động Việt Nam.',
  chinhcuong: 'Chính cương Đảng Lao động Việt Nam (Đại hội II, 1951) nêu tính chất, nhiệm vụ, động lực của cách mạng và 15 chính sách lớn.',
  dieule: 'Điều lệ Đảng Lao động Việt Nam thông qua tại Đại hội II gồm 13 chương, 71 điều, nêu mục đích và tôn chỉ của Đảng.',
  tonchi: 'Điều lệ Đảng Lao động Việt Nam (Đại hội II, 1951) nêu mục đích, tôn chỉ của Đảng.',
  tongbithu: 'Đại hội II bầu Ban Chấp hành Trung ương 19 ủy viên chính thức, 10 dự khuyết; Hồ Chí Minh làm Chủ tịch, Trường Chinh được bầu lại làm Tổng Bí thư.',
  buoctienmoi: 'Giáo trình đánh giá Đại hội II là "bước tiến mới" trong lãnh đạo, thúc đẩy kháng chiến đến thắng lợi.',
  giamto: 'Năm 1953, Đảng phát động giảm tô và ban hành Luật Cải cách ruộng đất (4/12/1953), gắn với nhiệm vụ chi viện cho Điện Biên Phủ.',
  dienbienphu: 'Chiến dịch Điện Biên Phủ bắt đầu ngày 13/3/1954, kéo dài 56 ngày đêm, ba đợt, theo phương châm "đánh chắc, tiến chắc", kết thúc 17 giờ 30 ngày 7/5/1954.',
  ngoaigiao: 'Thắng lợi quân sự Điện Biên Phủ kết hợp đấu tranh ngoại giao: ngày 8/5/1954 Hội nghị Giơnevơ bàn về Đông Dương, ký Hiệp định ngày 21/7/1954.',
  hiepdinh: 'Hiệp định Giơnevơ ký ngày 21/7/1954 sau 75 ngày đàm phán, là văn bản pháp lý quốc tế ghi nhận các quyền dân tộc cơ bản của nhân dân Đông Dương.',
  bandamphan: 'Hội nghị Giơnevơ (8/5–21/7/1954): so sánh lực lượng trên bàn đàm phán không thuận lợi cho ta, nhưng ta giành được văn bản pháp lý quốc tế ghi nhận các quyền dân tộc cơ bản.',
  dinhchien: 'Cuối năm 1953, Chủ tịch Hồ Chí Minh nêu: thương lượng đình chiến chủ yếu là việc giữa Chính phủ Việt Nam Dân chủ Cộng hòa và Chính phủ Pháp.',
  thidua: 'Phong trào Thi đua ái quốc phát động ngày 11/6/1948, góp phần xây dựng hậu phương kháng chiến.',
  phaodailang: '20 giờ 3 phút ngày 19/12/1946, pháo đài Láng nổ súng, đèn điện Hà Nội vụt tắt, mở đầu kháng chiến toàn quốc.',
};

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

if (!fs.existsSync(SRC)) fail(`Không thấy thư mục ${SRC}. Tạo thư mục "Ảnh/VNR202", mỗi câu một thư mục con đặt tên theo đáp án.`);

const old = fs.existsSync(JSON_FILE) ? JSON.parse(fs.readFileSync(JSON_FILE, 'utf8')) : {};
const oldExplain = new Map([...(old.questions ?? []), ...(old.backups ?? [])].map((q) => [plain(q.answer), q.explain]));

const warnings = [];
const folders = fs
  .readdirSync(SRC, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort(byName);

const items = [];
for (const folder of folders) {
  const dir = path.join(SRC, folder);
  const answer = folder.replace(/^\s*\d+\s*[.\-_)]?\s*/, '').trim();
  if (plain(answer).length < 2) {
    warnings.push(`Bỏ qua "${folder}": tên thư mục chưa phải đáp án.`);
    continue;
  }
  const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile());
  let images = files.filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase())).sort(byName);
  if (images.length === 0) {
    warnings.push(`Bỏ qua "${folder}": chưa có ảnh.`);
    continue;
  }
  if (images.length > MAX_IMAGES) {
    warnings.push(`"${folder}" có ${images.length} ảnh, chỉ lấy ${MAX_IMAGES} ảnh đầu.`);
    images = images.slice(0, MAX_IMAGES);
  }
  for (const f of images) {
    const kb = fs.statSync(path.join(dir, f)).size / 1024;
    if (kb > 800) warnings.push(`"${folder}/${f}" nặng ${Math.round(kb)} KB, nên dưới 500 KB để tải nhanh.`);
  }
  const txt = path.join(dir, 'giai-thich.txt');
  let explain = fs.existsSync(txt) ? fs.readFileSync(txt, 'utf8').trim() : '';
  if (!explain) explain = oldExplain.get(plain(answer)) || KNOWN[plain(answer)] || '';
  if (!explain) {
    explain = `"${answer}" là một từ khoá trong bài Đường lối kháng chiến chống thực dân Pháp (1946–1954).`;
    warnings.push(`"${folder}" chưa có giải thích: thêm file giai-thich.txt vào thư mục để hiện thẻ "Kiến thức" đầy đủ.`);
  }
  items.push({ folder, dir, answer, images, explain });
}

if (items.length === 0) fail('Chưa có thư mục nào có ảnh trong Ảnh/VNR202/.');
if (items.length < MAIN_COUNT) warnings.push(`Trận có ${items.length} câu (tối đa ${MAIN_COUNT} câu chính, thư mục thứ ${MAIN_COUNT + 1} trở đi là câu dự phòng).`);

const result = items.map((it, i) => {
  const n = i + 1;
  return {
    id: `c${n}`,
    // mã băm nội dung trong tên: đổi ảnh thì tên đổi, trình duyệt không dùng lại ảnh cũ đã cache
    images: it.images.map((f, k) => `${n}-${k + 1}-${hash(path.join(it.dir, f))}${outExt(f)}`),
    answer: it.answer,
    explain: it.explain,
    src: it,
  };
});

console.log(`\n${PREVIEW ? 'XEM TRƯỚC (chưa ghi gì)' : 'NẠP ẢNH'} từ ${path.relative(ROOT, SRC)}/\n`);
result.forEach((q, i) => {
  const kind = i < MAIN_COUNT ? `Câu ${i + 1}` : `Dự phòng ${i - MAIN_COUNT + 1}`;
  console.log(`${kind.padEnd(12)} ${q.answer.toLocaleUpperCase('vi').padEnd(20)} ${q.src.images.join('  +  ')}`);
});
if (warnings.length) console.log(`\nLưu ý:\n${warnings.map((w) => `  • ${w}`).join('\n')}`);

if (PREVIEW) {
  console.log('\nThứ tự hình trong mỗi câu theo tên file. Muốn đổi thứ tự thì thêm số ở đầu tên file: 1-..., 2-...\n');
  process.exit(0);
}

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) {
  const p = path.join(OUT, f);
  if (fs.statSync(p).isFile()) fs.unlinkSync(p);
}
for (const q of result) q.src.images.forEach((f, k) => fs.copyFileSync(path.join(q.src.dir, f), path.join(OUT, q.images[k])));

const strip = ({ src, ...q }) => q; // eslint-disable-line no-unused-vars
const data = {
  _note: 'Sinh bằng `npm run nap-anh` từ thư mục Ảnh/VNR202/. Sửa ảnh/đáp án trong Ảnh/VNR202/ rồi chạy lại lệnh; sửa phần giải thích trong giai-thich.txt của từng thư mục.',
  questions: result.slice(0, MAIN_COUNT).map(strip),
  backups: result.slice(MAIN_COUNT).map(strip),
};
fs.writeFileSync(JSON_FILE, JSON.stringify(data, null, 2) + '\n');
console.log(`\n✓ Đã chép ${result.reduce((n, q) => n + q.images.length, 0)} ảnh vào hinh/ và ghi ${path.relative(ROOT, JSON_FILE)}.\n`);
