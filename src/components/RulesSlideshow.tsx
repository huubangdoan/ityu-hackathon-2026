import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../config/i18n.ts';
import sample from '../data/samples/set_0000.json';

interface RulesSlideshowProps {
  locale: Locale;
  onClose: () => void;
}

const slideCopy = {
  vi: [
    { title: 'Chào mừng bạn đến với IT Hackathon 2026 - HCMIU', body: 'Các slide sau giúp bạn hiểu các dữ liệu, cách đặt mảnh và những quy tắc trong đề bài.', tag: 'CHÀO MỪNG' },
    { title: 'Đọc JSON đầu vào', body: 'L, W là kích thước vải. Mỗi phần tử trong pieces là một loại mảnh: id là tên, quantity là số lượng cần cắt, vertices là các điểm tạo nên đường viền. Trong hình, A có quantity 2 nên xuất hiện thành A1 và A2.', tag: 'INPUT' },
    { title: 'Tọa độ và ô đặt mảnh', body: 'Gốc ở góc dưới trái; X sang phải, Y hướng lên. Ô đặt mỗi mảnh là hình vuông cạnh 2R, tâm tại trọng tâm G. x, y là góc dưới trái ô.', tag: 'TỌA ĐỘ' },
    { title: 'Xoay được, không lật', body: 'Đúng: xoay ngược chiều kim đồng hồ quanh G. Sai: lật gương làm đổi hình trái/phải. Góc xoay hợp lệ từ 0° đến dưới 360°.', tag: 'XOAY MẢNH' },
    { title: 'Nằm gọn trong tấm vải', body: 'Đúng: mảnh nằm trong vải hoặc chạm mép. Sai: chỉ một phần mảnh nhô ra ngoài cũng vi phạm. Vải mặc định 6000 × 1500 mm.', tag: 'BIÊN VẢI' },
    { title: 'Chừa khe tối thiểu 1 mm', body: 'Đúng: hai đường viền cách nhau ít nhất 1 mm. Sai: khe nhỏ hơn 1 mm hoặc hai mảnh chồng lên nhau.', tag: 'KHE DAO' },
    { title: 'Đọc JSON đầu ra', body: 'Mỗi placement có set_id và piece_id. Mảnh đa giác ghi vertices theo các cặp [x, y]; cách xuống dòng không bắt buộc. Mảnh tròn ghi center là tọa độ tâm; bán kính lấy từ JSON đầu vào.', tag: 'OUTPUT' },
  ],
  en: [
    { title: 'Welcome to IT Hackathon 2026 - HCMIU', body: 'These slides explain the data, piece placement, and rules in the challenge.', tag: 'WELCOME' },
    { title: 'Read the input JSON', body: 'L and W are the fabric dimensions. Each object in pieces defines a piece type: id is its name, quantity is how many to cut, and vertices define its outline. In the image, A has quantity 2, so it appears as A1 and A2.', tag: 'INPUT' },
    { title: 'Coordinates and placement box', body: 'Origin is bottom-left; X points right and Y points up. Each piece uses a square placement box of side 2R, centered at centroid G. x/y are the box’s bottom-left corner.', tag: 'COORDINATES' },
    { title: 'Rotate; do not flip', body: 'Correct: rotate counter-clockwise around G. Incorrect: mirror the piece, changing its left/right shape. Valid rotation is from 0° to below 360°.', tag: 'ROTATION' },
    { title: 'Keep pieces inside the fabric', body: 'Correct: a piece stays inside or touches the edge. Incorrect: any part extending beyond the sheet violates the rule. Default fabric: 6000 × 1500 mm.', tag: 'SHEET BOUNDS' },
    { title: 'Leave at least 1 mm', body: 'Correct: piece outlines are at least 1 mm apart. Incorrect: a smaller gap or overlapping pieces violates the rule.', tag: 'CUTTING GAP' },
    { title: 'Read the output JSON', body: 'Each placement has set_id and piece_id. Polygon pieces use vertices as [x, y] pairs; line breaks are optional. Circles use center for the center coordinates, and the radius comes from the input JSON.', tag: 'OUTPUT' },
  ],
} satisfies Record<Locale, Array<{ title: string; body: string; tag: string }>>;

type SamplePiece = (typeof sample.pieces)[number];

export function RulesSlideshow({ locale, onClose }: RulesSlideshowProps) {
  const [index, setIndex] = useState(0);
  const startX = useRef<number | null>(null);
  const slides = slideCopy[locale];
  const copy = slides[index];
  const previous = () => setIndex(value => Math.max(0, value - 1));
  const next = () => setIndex(value => Math.min(slides.length - 1, value + 1));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') previous();
      else if (event.key === 'ArrowRight') next();
      else if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="rules-backdrop" onClick={onClose}>
      <section
        className="rules-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-slide-title"
        onClick={event => event.stopPropagation()}
        onPointerDown={event => { startX.current = event.clientX; }}
        onPointerUp={event => {
          if (startX.current === null) return;
          const distance = event.clientX - startX.current;
          if (distance > 55) previous();
          else if (distance < -55) next();
          startX.current = null;
        }}
        onPointerCancel={() => { startX.current = null; }}
      >
        <button className="rules-close" type="button" aria-label={locale === 'vi' ? 'Đóng quy tắc' : 'Close rules'} onClick={onClose}>×</button>
        <div className="rules-slide-copy" key={`${locale}-${index}`}>
          <p className="rules-kicker">{copy.tag} · {index + 1}/{slides.length}</p>
          <h2 id="rules-slide-title">{copy.title}</h2>
          <p className="rules-description">{copy.body}</p>
        </div>
        <RuleIllustration index={index} locale={locale} />
        <div className="rules-footer">
          <div className="rules-dots" aria-label={locale === 'vi' ? 'Chọn trang quy tắc' : 'Choose rule slide'}>
            {slides.map((slide, dotIndex) => (
              <button key={slide.tag} type="button" aria-label={`${dotIndex + 1}: ${slide.title}`} aria-current={index === dotIndex ? 'step' : undefined} className={index === dotIndex ? 'is-active' : ''} onClick={() => setIndex(dotIndex)} />
            ))}
          </div>
          <div className="rules-navigation">
            {index > 0 && <button type="button" className="btn btn-ghost" onClick={previous}>{locale === 'vi' ? '← Trước' : '← Back'}</button>}
            {index < slides.length - 1
              ? <button type="button" className="btn btn-primary" onClick={next}>{locale === 'vi' ? 'Tiếp theo →' : 'Next →'}</button>
              : <button type="button" className="btn btn-primary" onClick={onClose}>{locale === 'vi' ? 'Bắt đầu thử' : 'Start practicing'}</button>}
          </div>
        </div>
        <p className="rules-swipe-hint">{locale === 'vi' ? 'Vuốt hoặc dùng phím ← → để chuyển slide' : 'Swipe or use ← → to change slides'}</p>
      </section>
    </div>
  );
}

function RuleIllustration({ index, locale }: { index: number; locale: Locale }) {
  const pieces = sample.pieces as SamplePiece[];
  return (
    <svg className={`rules-illustration rules-illustration-${index}`} viewBox="0 0 640 230" role="img" aria-label={locale === 'vi' ? 'Hình minh họa lấy từ set_0000.json' : 'Illustration using set_0000.json pieces'}>
      <rect x="8" y="8" width="624" height="214" rx="18" className="illustration-paper" />
      {index === 0 && <>
        <text x="34" y="42" className="illustration-label">set_0000.json</text>
        {pieces.map((piece, i) => <PieceShape key={piece.id} piece={piece} x={46 + i * 145} y={72} w={112} h={100} fill={['#a74aa5', '#4826a8', '#dfb54c', '#8b91a7'][i]} label={String.fromCharCode(65 + i)} />)}
      </>}
      {index === 1 && <>
        <rect x="20" y="34" width="276" height="164" rx="10" className="code-panel" />
        <text x="38" y="58" className="code-text">{`"pieces": [`}</text>
        <text x="38" y="84" className="code-text">{`  "id": "A",`}</text>
        <text x="38" y="108" className="code-text">{`  "quantity": 2,`}</text>
        <text x="38" y="132" className="code-text">{`  "vertices": [[0,206], ...]`}</text>
        <text x="38" y="174" className="code-text">{`... B, C, D`}</text>
        <rect x="314" y="43" width="306" height="146" rx="8" className="sample-field" />
        <PieceShape piece={pieces[0]} x={321} y={53} w={57} h={62} fill="#a74aa5" label="A1" />
        <PieceShape piece={pieces[0]} x={385} y={53} w={57} h={62} fill="#a74aa5" label="A2" />
        <PieceShape piece={pieces[1]} x={449} y={54} w={55} h={58} fill="#4826a8" label="B1" />
        <PieceShape piece={pieces[3]} x={516} y={52} w={87} h={64} fill="#7d8397" label="D1" />
        <PieceShape piece={pieces[2]} x={365} y={139} w={158} h={27} fill="#d55a9e" label="C1" />
        <text x="325" y="183" className="illustration-muted">{locale === 'vi' ? 'đường viền = vertices' : 'outline = vertices'}</text>
      </>}
      {index === 2 && <>
        <rect x="70" y="34" width="500" height="160" rx="4" className="fabric-outline" />
        <text x="520" y="55" className="illustration-label">L = 6000 mm</text>
        <text x="78" y="186" className="illustration-label">W = 1500 mm</text>
        <rect x="242" y="43" width="150" height="150" className="placement-box" />
        <PieceShape piece={pieces[3]} x={250} y={50} w={134} h={134} fill="#a74aa5" label="D" />
        <circle cx="317" cy="119" r="5" className="centroid-dot" />
        <text x="330" y="116" className="illustration-label">G</text>
        <text x="302" y="39" className="illustration-muted">2R</text>
        <path d="M112 173h70m-8-7 8 7-8 7" className="axis-arrow" /><text x="111" y="163" className="illustration-label">x</text>
        <path d="M112 173v-53m-7 8 7-8 7 8" className="axis-arrow" /><text x="96" y="122" className="illustration-label">y</text>
      </>}
      {index === 3 && <>
        <rect x="22" y="35" width="292" height="164" rx="12" className="example-card" />
        <text x="38" y="58" className="example-good-title">✓ {locale === 'vi' ? 'XOAY ĐÚNG' : 'ROTATE'}</text>
        <PieceShape piece={pieces[3]} x={66} y={82} w={96} h={78} fill="#4826a8" label="D" />
        <PieceShape piece={pieces[3]} x={196} y={82} w={96} h={78} fill="#4826a8" label="D" rotation={-28} />
        <path d="M171 121h18m-7-7 7 7-7 7" className="rotation-arrow" />
        <circle cx="244" cy="120" r="4" className="centroid-dot" />
        <text x="38" y="184" className="illustration-muted">{locale === 'vi' ? 'Xoay quanh trọng tâm G' : 'Rotate around centroid G'}</text>
        <rect x="326" y="35" width="292" height="164" rx="12" className="example-card example-error-card" />
        <text x="342" y="58" className="wrong-example-title">✕ {locale === 'vi' ? 'LẬT SAI' : 'FLIP'}</text>
        <PieceShape piece={pieces[3]} x={358} y={82} w={96} h={78} fill="#8990a5" label="D" />
        <PieceShape piece={pieces[3]} x={490} y={82} w={96} h={78} fill="#cf5362" label="D" flipX />
        <path d="M462 121h18m-7-7 7 7-7 7" className="wrong-arrow" />
        <text x="342" y="184" className="wrong-example-note">{locale === 'vi' ? 'Ảnh gương không hợp lệ' : 'Mirror image is invalid'}</text>
      </>}
      {index === 4 && <>
        <rect x="22" y="35" width="292" height="164" rx="12" className="example-card" />
        <text x="38" y="58" className="example-good-title">✓ {locale === 'vi' ? 'NẰM TRONG VẢI' : 'INSIDE SHEET'}</text>
        <rect x="40" y="77" width="252" height="82" className="fabric-outline" />
        <PieceShape piece={pieces[2]} x={40} y={110} w={145} h={19} fill="#d55a9e" label="C" />
        <text x="38" y="184" className="illustration-muted">{locale === 'vi' ? 'Chạm mép vẫn hợp lệ' : 'Touching edge is allowed'}</text>
        <rect x="326" y="35" width="292" height="164" rx="12" className="example-card example-error-card" />
        <text x="342" y="58" className="wrong-example-title">✕ {locale === 'vi' ? 'VƯỢT BIÊN' : 'OUT OF BOUNDS'}</text>
        <rect x="344" y="77" width="238" height="82" className="fabric-outline" />
        <PieceShape piece={pieces[3]} x={531} y={88} w={75} h={64} fill="#cf5362" label="D1" />
        <text x="342" y="184" className="wrong-example-note">{locale === 'vi' ? 'D1 nhô ra ngoài tấm vải' : 'D1 extends outside sheet'}</text>
      </>}
      {index === 5 && <>
        <rect x="22" y="35" width="292" height="164" rx="12" className="example-card" />
        <text x="38" y="58" className="example-good-title">✓ {locale === 'vi' ? 'KHE ĐẠT 1 MM' : 'GAP IS 1 MM'}</text>
        <rect x="40" y="77" width="252" height="82" className="fabric-outline" />
        <PieceShape piece={pieces[0]} x={65} y={91} w={68} h={52} fill="#a74aa5" label="A1" />
        <PieceShape piece={pieces[1]} x={219} y={92} w={48} h={50} fill="#4826a8" label="B1" />
        <path d="M137 119h72m-7-6 7 6-7 6m-58-12-7 6 7 6" className="dimension-line" />
        <text x="153" y="106" className="dimension-text">≥ 1 mm</text>
        <text x="38" y="184" className="illustration-muted">{locale === 'vi' ? 'Đo giữa hai đường viền' : 'Measure between outlines'}</text>
        <rect x="326" y="35" width="292" height="164" rx="12" className="example-card example-error-card" />
        <text x="342" y="58" className="wrong-example-title">✕ {locale === 'vi' ? 'KHE QUÁ NHỎ' : 'GAP TOO SMALL'}</text>
        <rect x="344" y="77" width="252" height="82" className="fabric-outline" />
        <PieceShape piece={pieces[0]} x={365} y={91} w={76} h={54} fill="#cf5362" label="A1" />
        <PieceShape piece={pieces[1]} x={421} y={92} w={66} h={52} fill="#cf5362" label="B1" />
        <path d="M442 119h10" className="wrong-arrow" />
        <text x="342" y="184" className="wrong-example-note">{locale === 'vi' ? 'Dưới 1 mm hoặc chồng lấn' : 'Under 1 mm or overlapping'}</text>
      </>}
      {index === 6 && <>
        <rect x="20" y="28" width="300" height="174" rx="10" className="code-panel" />
        <text x="38" y="46" className="code-text">{`{`}</text>
        <text x="46" y="63" className="code-text">{`"set_id": 1,`}</text>
        <text x="46" y="80" className="code-text">{`"piece_id": "D1",`}</text>
        <text x="46" y="97" className="code-text">{`"vertices": [[420,60],`}</text>
        <text x="46" y="114" className="code-text">{`              [510,60],...]`}</text>
        <text x="38" y="131" className="code-text">{`}`}</text>
        <text x="38" y="153" className="code-text">{`{"piece_id":"C1",`}</text>
        <text x="46" y="170" className="code-text">{`"center": [260,50]}`}</text>
        <rect x="340" y="28" width="278" height="174" rx="10" className="example-card" />
        <text x="355" y="49" className="illustration-label">{locale === 'vi' ? 'Bộ 1' : 'Set 1'}</text>
        <rect x="380" y="63" width="216" height="119" className="fabric-outline" />
        <PieceShape piece={pieces[3]} x={397} y={91} w={78} h={64} fill="#7d8397" label="D1" />
        <circle cx="542" cy="122" r="24" fill="#9543a7" stroke="#fff" strokeWidth="2" />
        <circle cx="542" cy="122" r="4" className="output-origin-dot" />
        <text x="542" y="160" textAnchor="middle" className="illustration-label">C1 · center</text>
        <text x="396" y="174" className="illustration-muted">vertices [x,y]</text>
      </>}
    </svg>
  );
}

function PieceShape({ piece, x, y, w, h, fill, label, rotation = 0, flipX = false }: { piece: SamplePiece; x: number; y: number; w: number; h: number; fill: string; label: string; rotation?: number; flipX?: boolean }) {
  const xs = piece.vertices.map(([px]) => px);
  const ys = piece.vertices.map(([, py]) => py);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min(w / (maxX - minX || 1), h / (maxY - minY || 1));
  const points = piece.vertices.map(([px, py]) => `${x + (w - (maxX - minX) * scale) / 2 + (px - minX) * scale},${y + (h - (maxY - minY) * scale) / 2 + (maxY - py) * scale}`).join(' ');
  const transform = [flipX ? `translate(${2 * (x + w / 2)} 0) scale(-1 1)` : '', rotation ? `rotate(${rotation} ${x + w / 2} ${y + h / 2})` : ''].filter(Boolean).join(' ');
  return <g transform={transform || undefined}>
    <polygon points={points} fill={fill} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className="piece-shape-label">{label}</text>
  </g>;
}
