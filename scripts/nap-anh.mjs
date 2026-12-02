/**
 * Nạp ảnh đuổi hình bắt chữ từ thư mục Ảnh/ vào game.
 *
 *   Ảnh/
 *     1. Bình Đẳng/        ← tên thư mục là đáp án (số thứ tự ở đầu để sắp câu, được bỏ khi hiện)
 *       1-cai-binh.webp    ← các hình ghép lại, xếp theo tên file: trái → phải
 *       2-hang-dang-thuc.jpg
 *       giai-thich.txt     ← (tuỳ chọn) nội dung thẻ "Kiến thức"
 *     2. Tự Quyết/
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
const SRC = path.join(ROOT, 'Ảnh');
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

/** Giải thích có sẵn cho các từ khoá thường gặp của bài (dùng khi thư mục không có giai-thich.txt). */
const KNOWN = {
  binhdang: 'Cương lĩnh dân tộc, nội dung 1: các dân tộc hoàn toàn bình đẳng, không phân biệt dân tộc lớn hay nhỏ, trình độ cao hay thấp, bình đẳng trên mọi lĩnh vực.',
  tuquyet: 'Cương lĩnh dân tộc, nội dung 2: các dân tộc được quyền tự quyết, gồm quyền tách ra thành quốc gia độc lập và quyền tự nguyện liên hiệp. Tự quyết không đồng nghĩa với ủng hộ ly khai, chia rẽ.',
  lienhiep: 'Xu hướng khách quan thứ hai: các dân tộc trong từng quốc gia, thậm chí ở nhiều quốc gia, muốn liên hiệp lại với nhau. Ngày nay thể hiện qua liên minh khu vực, hợp tác quốc tế.',
  lienhiepcongnhan: 'Cương lĩnh dân tộc, nội dung 3: liên hiệp công nhân tất cả các dân tộc, thống nhất giải phóng dân tộc với giải phóng giai cấp, đoàn kết nhân dân lao động các dân tộc.',
  tachra: 'Xu hướng khách quan thứ nhất: cộng đồng dân cư muốn tách ra để hình thành cộng đồng dân tộc độc lập, nổi bật trong phong trào giải phóng dân tộc.',
  lanhtho: 'Quốc gia dân tộc có lãnh thổ chung ổn định, không bị chia cắt: địa bàn sinh tồn và phát triển của cộng đồng.',
  ngonngu: 'Ngôn ngữ chung là đặc trưng của cả quốc gia dân tộc lẫn tộc người. Tộc người có thể chỉ có ngôn ngữ nói, chưa có chữ viết.',
  doanket: 'Các dân tộc Việt Nam có truyền thống đoàn kết gắn bó lâu đời. Quan điểm của Đảng: các dân tộc bình đẳng, đoàn kết, tôn trọng, giúp nhau cùng phát triển.',
  bansac: 'Mỗi dân tộc ở Việt Nam có bản sắc văn hoá riêng, góp phần tạo nên nền văn hoá Việt Nam thống nhất.',
  dadang: 'Bản sắc riêng của 54 dân tộc tạo nên sự phong phú, đa dạng của nền văn hoá Việt Nam thống nhất.',
  dantoc: 'Dân tộc có hai nghĩa: quốc gia dân tộc (nation) và dân tộc – tộc người (ethnie). Việt Nam là một quốc gia dân tộc gồm 54 tộc người.',
  vanhoa: 'Cộng đồng về văn hoá là một trong ba đặc trưng của tộc người, cùng với ngôn ngữ và ý thức tự giác tộc người.',
  tocnguoi: 'Dân tộc – tộc người (ethnie) có ba đặc trưng: cộng đồng về ngôn ngữ, cộng đồng về văn hoá và ý thức tự giác tộc người.',
  ythuc: 'Ý thức tự giác tộc người là tiêu chí quan trọng nhất để phân định một tộc người: các thành viên tự nhận mình thuộc về cộng đồng đó.',
  kinhte: 'Có chung phương thức sinh hoạt kinh tế là đặc trưng quan trọng nhất của quốc gia dân tộc, là cơ sở gắn kết các bộ phận của dân tộc.',
  nhanuoc: 'Quốc gia dân tộc có sự quản lý của một nhà nước – nhà nước dân tộc độc lập.',
  cuonglinh: 'Cương lĩnh dân tộc của chủ nghĩa Mác – Lênin gồm: các dân tộc hoàn toàn bình đẳng, các dân tộc được quyền tự quyết, liên hiệp công nhân tất cả các dân tộc.',
  xenke: 'Các dân tộc ở Việt Nam cư trú xen kẽ nhau, tạo điều kiện giao lưu, hiểu biết và đoàn kết.',
  cutruxenke: 'Đặc điểm dân tộc ở Việt Nam: các dân tộc cư trú xen kẽ nhau. Điều này tạo điều kiện để các dân tộc giao lưu, hiểu biết, giúp đỡ nhau cùng phát triển.',
  ythuctocnguoi: 'Ý thức tự giác tộc người là đặc trưng thứ ba và là tiêu chí quan trọng nhất để phân định một tộc người: các thành viên tự nhận mình thuộc về cộng đồng tộc người đó.',
  anninh: 'Các dân tộc thiểu số phân bố chủ yếu ở địa bàn có vị trí chiến lược, nên vấn đề dân tộc gắn liền với quốc phòng, an ninh.',
};

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

if (!fs.existsSync(SRC)) fail(`Không thấy thư mục ${SRC}. Tạo thư mục "Ảnh", mỗi câu một thư mục con đặt tên theo đáp án.`);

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
    explain = `"${answer}" là một từ khoá trong bài Dân tộc trong thời kỳ quá độ lên chủ nghĩa xã hội.`;
    warnings.push(`"${folder}" chưa có giải thích: thêm file giai-thich.txt vào thư mục để hiện thẻ "Kiến thức" đầy đủ.`);
  }
  items.push({ folder, dir, answer, images, explain });
}

if (items.length === 0) fail('Chưa có thư mục nào có ảnh trong Ảnh/.');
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
  _note: 'Sinh bằng `npm run nap-anh` từ thư mục Ảnh/. Sửa ảnh/đáp án trong Ảnh/ rồi chạy lại lệnh; sửa phần giải thích trong giai-thich.txt của từng thư mục.',
  questions: result.slice(0, MAIN_COUNT).map(strip),
  backups: result.slice(MAIN_COUNT).map(strip),
};
fs.writeFileSync(JSON_FILE, JSON.stringify(data, null, 2) + '\n');
console.log(`\n✓ Đã chép ${result.reduce((n, q) => n + q.images.length, 0)} ảnh vào hinh/ và ghi ${path.relative(ROOT, JSON_FILE)}.\n`);
