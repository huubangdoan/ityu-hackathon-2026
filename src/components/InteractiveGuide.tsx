import { useEffect, useLayoutEffect, useState } from 'react';
import type { Locale } from '../config/i18n.ts';

interface InteractiveGuideProps {
  locale: Locale;
  onClose: () => void;
}

const steps = {
  vi: [
    { selector: '.sample-select', title: 'Chọn JSON mẫu', body: 'Bạn có thể bấm trực tiếp để đổi bộ mẫu, hoặc bấm Tiếp theo để xem bước kế tiếp.' },
    { selector: '.file-input-label', title: 'Mở JSON của đề', body: 'Bấm nút này để chọn và tải JSON đầu vào từ máy của bạn.' },
    { selector: '.canvas-zoom-controls', title: 'Điều chỉnh khung nhìn', body: 'Dùng thanh zoom và nút căn giữa để xem rõ vùng vải.' },
    { selector: '.add-set-button', title: 'Thêm cả bộ lên vải', body: 'Bấm nút Thêm cả bộ để thêm các mảnh của bộ đang chọn lên tấm vải. Không cần kéo từng mảnh từ kho.' },
    { selector: '.fabric-svg', title: 'Di chuyển và xoay mảnh', body: 'Sau khi thêm bộ, chọn một mảnh để di chuyển hoặc kéo nút xoay để chỉnh hướng. Kéo nền để dịch khung vải.' },
    { selector: '.output-actions', title: 'Nhập hoặc tải JSON đầu ra', body: 'Bấm Nhập bố trí để nạp kết quả có sẵn, hoặc Tải tệp để lưu kết quả hiện tại.' },
    { selector: '.canvas-toolbar-actions .btn-primary', title: 'Nộp bố trí', body: 'Bấm trực tiếp để chạy checker cho bố trí hiện tại.' },
  ],
  en: [
    { selector: '.sample-select', title: 'Choose a sample JSON', body: 'You can click to switch samples now, or click Next to continue the tour.' },
    { selector: '.file-input-label', title: 'Open a problem JSON', body: 'Click this button to choose an input JSON file from your device.' },
    { selector: '.canvas-zoom-controls', title: 'Adjust the view', body: 'Use zoom and center controls to see the fabric clearly.' },
    { selector: '.add-set-button', title: 'Add the full set to the fabric', body: 'Click Add full set to add the selected set’s pieces onto the fabric. You do not need to drag each piece from the palette.' },
    { selector: '.fabric-svg', title: 'Move and rotate pieces', body: 'After adding a set, select a piece to move it or drag its rotate handle to change its angle. Drag the background to pan the fabric.' },
    { selector: '.output-actions', title: 'Import or download output JSON', body: 'Click Import layout to load an existing result, or Download to save the current output.' },
    { selector: '.canvas-toolbar-actions .btn-primary', title: 'Submit layout', body: 'Click this button to run the checker on the current layout.' },
  ],
} satisfies Record<Locale, Array<{ selector: string; title: string; body: string }>>;

export function InteractiveGuide({ locale, onClose }: InteractiveGuideProps) {
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<DOMRect | null>(null);
  const slides = steps[locale];
  const step = slides[index];

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  useLayoutEffect(() => {
    const element = document.querySelector(step.selector);
    if (!element) {
      setTarget(null);
      return;
    }
    element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    const update = () => setTarget(element.getBoundingClientRect());
    const frame = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step]);

  return (
    <div className="interactive-guide" role="dialog" aria-modal="true" aria-labelledby="interactive-guide-title">
      {target && <div className="guide-spotlight" style={{ top: target.top - 5, left: target.left - 5, width: target.width + 10, height: target.height + 10 }} />}
      <section className="guide-tip" style={target ? { top: target.bottom + 218 < window.innerHeight ? target.bottom + 14 : Math.max(16, target.top - 218), left: Math.min(Math.max(16, target.left), window.innerWidth - 356) } : undefined}>
        <p className="guide-tip-count">{locale === 'vi' ? 'HƯỚNG DẪN' : 'QUICK TOUR'} · {index + 1}/{slides.length}</p>
        <h2 id="interactive-guide-title">{step.title}</h2>
        <p>{step.body}</p>
        <div className="guide-tip-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{locale === 'vi' ? 'Đóng' : 'Close'}</button>
          {index > 0 && <button type="button" className="btn btn-ghost" onClick={() => setIndex(value => value - 1)}>{locale === 'vi' ? 'Trước' : 'Back'}</button>}
          <button type="button" className="btn btn-primary" onClick={() => index === slides.length - 1 ? onClose() : setIndex(value => value + 1)}>{index === slides.length - 1 ? (locale === 'vi' ? 'Hoàn tất' : 'Finish') : (locale === 'vi' ? 'Tiếp theo' : 'Next')}</button>
        </div>
      </section>
    </div>
  );
}
