import type { PresetId } from '../data/presets.ts';

export type Locale = 'vi' | 'en';

export interface CopyBundle {
  brandTitle: string;
  brandSubtitle: string;
  pageTitle: string;
  logoAlt: string;
  loadingLabel: string;
  inputTitle: string;
  outputTitle: string;
  outputHint: string;
  sampleHint: string;
  uploadJson: string;
  inputAria: string;
  inputJsonError: string;
  inputNeedsSheet: string;
  inputPieceIdMissing: string;
  inputInvalidRadius: (id: string) => string;
  inputInvalidVertices: (id: string) => string;
  addSet: string;
  pieceLimitReached: (limit: number) => string;
  downloadBtn: string;
  importOutputBtn: string;
  outputImportInvalid: string;
  outputImportUnknownPiece: (id: string) => string;
  submitBtn: string;
  closeBtn: string;
  resultsEyebrow: string;
  resultsTitle: string;
  resultsSets: string;
  resultsPieceCount: string;
  resultsWasteRatio: string;
  resultsWasteArea: string;
  resultsFabricArea: string;
  resultsElapsed: string;
  resultsSecondsUnit: string;
  resultsStatus: string;
  resultsValid: string;
  resultsInvalid: string;
  languageControlLabel: string;
  zoomGroupLabel: string;
  centerSheet: string;
  zoomOut: string;
  zoomIn: string;
  zoomValue: string;
  sheetSizeAria: string;
  sheetLengthInputAria: string;
  sheetWidthInputAria: string;
  rotateHandleAria: string;
  presets: Record<PresetId, { name: string; subtitle: string }>;
  pieceLabels: Record<string, string>;
  sizeLabel: string;
  sheetLabel: string;
  gapLabel: string;
  cutAndAssemble: string;
  cuttingAndAssembling: string;
  resetAll: string;
  presetCompletedBadge: string;
  paletteTitle: string;
  paletteTypesUnit: string;
  paletteHint: string;
  addBtn: string;
  canvasHint: string;
  rotateBtn: string;
  deleteBtn: string;
  sheetLengthLabel: string;
  sheetWidthLabel: string;
  dropToDelete: string;
  tabs: {
    overview: string;
    errors: string;
    rules: string;
    guide: string;
  };
  checkerTitle: string;
  statusEmpty: string;
  statusValid: string;
  statusInvalid: string;
  statusNeedPieces: string;
  metricKits: string;
  metricUtil: string;
  metricKitArea: string;
  metricWaste: string;
  nextSetMissing: string;
  assemblyTitle: string;
  assemblyCountUnit: string;
  assemblyCutting: string;
  assemblyAssembling: string;
  assemblyComplete: string;
  assemblyIncomplete: string;
  errorsTitle: string;
  errorsEmptyNone: string;
  errorsEmptyValid: string;
  errorsMore: (count: number) => string;
  rulesTitle: string;
  rulesBadge: string;
  rulesList: Array<{ title: string; body: (L: number, W: number, g: number) => string }>;
  guideTitle: string;
  guideBadge: string;
  guideList: Array<{ title: string; body: string }>;
  errOutOfSheetTitle: string;
  errOutOfSheetDetail: (names: string, L: number, W: number) => string;
  errOutOfSheetFallback: string;
  errGapTitle: (g: number) => string;
  errGapDetail: (a: string, b: string, g: number) => string;
  errGapFallback: (g: number) => string;
  errIncompleteTitle: string;
  errIncompleteMissing: (names: string) => string;
  errIncompleteMismatch: string;
  errInsufficientFabricTitle: string;
  errInsufficientFabricDetail: string;
  errBadRotTitle: string;
  errBadRotDetail: string;
  errNonIntTitle: string;
  errNonIntDetail: string;
  errUnknownPieceTitle: string;
  errUnknownPieceDetail: string;
  errInvalidPolygonTitle: string;
  errInvalidPolygonDetail: (names: string) => string;
  errDefaultTitle: string;
  errDefaultDetail: string;
}

export const I18N: Record<Locale, CopyBundle> = {
  vi: {
    brandTitle: 'IT HACKATHON 2026',
    brandSubtitle: 'HCMIU',
    pageTitle: 'IT Hackathon 2026',
    logoAlt: 'Logo iTyouth, Trường Đại học Quốc tế',
    loadingLabel: 'Đang tải…',
    inputTitle: 'JSON đầu vào',
    outputTitle: 'JSON đầu ra',
    outputHint: 'Tự cập nhật theo các mảnh trên tấm vải.',
    sampleHint: 'Chọn một trong {count} mẫu',
    uploadJson: 'Mở tệp JSON',
    inputAria: 'Nội dung JSON đầu vào',
    inputJsonError: 'JSON không hợp lệ.',
    inputNeedsSheet: 'Cần chiều dài, chiều rộng dương và danh sách mảnh.',
    inputPieceIdMissing: 'Mỗi mảnh cần có mã ID.',
    inputInvalidRadius: (id) => `Bán kính của mảnh ${id} không hợp lệ.`,
    inputInvalidVertices: (id) => `Mảnh ${id} cần ít nhất 3 đỉnh.`,
    addSet: '＋ Thêm cả bộ',
    pieceLimitReached: (limit) => `Đã đạt giới hạn ${limit} mảnh để giữ giao diện mượt. Hãy xóa bớt mảnh trước khi thêm tiếp.`,
    downloadBtn: 'Tải tệp',
    importOutputBtn: 'Nạp bố trí',
    outputImportInvalid: 'Tệp bố trí không hợp lệ.',
    outputImportUnknownPiece: (id) => `Không tìm thấy mảnh "${id}" trong JSON đầu vào đang mở.`,
    submitBtn: 'Nộp',
    closeBtn: 'Đóng',
    resultsEyebrow: 'TỔNG KẾT CẮT VẢI',
    resultsTitle: 'Kết quả xếp vải',
    resultsSets: 'Số bộ',
    resultsPieceCount: 'Số lượng mảnh',
    resultsWasteRatio: 'Tỷ lệ vải thừa',
    resultsWasteArea: 'Diện tích vải thừa',
    resultsFabricArea: 'Tổng diện tích vải',
    resultsElapsed: 'Thời gian xếp',
    resultsSecondsUnit: 'giây',
    resultsStatus: 'Trạng thái',
    resultsValid: 'HỢP LỆ',
    resultsInvalid: 'KHÔNG HỢP LỆ',
    languageControlLabel: 'Chọn ngôn ngữ',
    zoomGroupLabel: 'Điều khiển khung vải',
    centerSheet: 'Căn giữa tấm vải',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    zoomValue: 'Mức thu phóng',
    sheetSizeAria: 'Kích thước tấm vải',
    sheetLengthInputAria: 'Chiều dài tấm vải',
    sheetWidthInputAria: 'Chiều rộng tấm vải',
    rotateHandleAria: 'Kéo nút để xoay mảnh tự do',
    presets: {
      shirt: {
        name: 'Bộ Áo',
        subtitle: '6 mảnh bất đối xứng & đường lõm cổ/nách',
      },
      pants: {
        name: 'Bộ Quần',
        subtitle: '5 mảnh gồm 2 ống trước, 2 ống sau lõm đáy & cạp',
      },
    },
    pieceLabels: {
      front_left: 'Thân trước trái',
      front_right: 'Thân trước phải',
      back_body: 'Thân sau',
      sleeve_left: 'Tay áo trái',
      sleeve_right: 'Tay áo phải',
      collar: 'Cổ áo',
      leg_front_left: 'Ống trước trái',
      leg_front_right: 'Ống trước phải',
      leg_back_left: 'Ống sau trái',
      leg_back_right: 'Ống sau phải',
      waistband: 'Cạp quần',
    },
    sizeLabel: 'Kích thước:',
    sheetLabel: 'Vải:',
    gapLabel: 'Khe dao:',
    cutAndAssemble: 'Cắt & Ghép',
    cuttingAndAssembling: 'Đang cắt & ghép...',
    resetAll: 'Xóa hết',
    presetCompletedBadge: 'Đã cắt xong',
    paletteTitle: 'Kho mảnh rập',
    paletteTypesUnit: 'loại',
    paletteHint: 'Kéo vào vải hoặc bấm + Thêm.',
    addBtn: '+ Thêm',
    canvasHint: 'Kéo nền để dịch · Kéo mảnh để di chuyển · ↻ xoay · Ctrl+Z hoàn tác · Ctrl+Y làm lại',
    rotateBtn: 'Xoay tự do (R)',
    deleteBtn: 'Xóa (Del)',
    sheetLengthLabel: 'Chiều dài L',
    sheetWidthLabel: 'Chiều rộng W',
    dropToDelete: 'Thả ra ngoài tấm vải để xóa mảnh',
    tabs: {
      overview: 'Tổng quan',
      errors: 'Vi phạm',
      rules: 'Quy tắc',
      guide: 'Thao tác',
    },
    checkerTitle: 'Kết quả Checker',
    statusEmpty: 'Chưa đặt mảnh',
    statusValid: 'Hợp lệ',
    statusInvalid: 'Cần chỉnh sửa',
    statusNeedPieces: 'Chưa đủ bộ',
    metricKits: 'Bộ đã cắt',
    metricUtil: 'Tỉ lệ dùng',
    metricKitArea: 'Diện tích 1 bộ',
    metricWaste: 'Vải còn lại (WA)',
    nextSetMissing: 'Còn thiếu để đủ bộ tiếp theo:',
    assemblyTitle: 'Ghép thành phẩm',
    assemblyCountUnit: 'mảnh',
    assemblyCutting: 'Đang chạy dao cắt theo viền các mảnh trên vải...',
    assemblyAssembling: 'Đang ghép các mảnh vào khung thành phẩm...',
    assemblyComplete: 'Đã đủ bộ và hợp lệ! Bấm Cắt & Ghép để xem lại hoạt ảnh.',
    assemblyIncomplete: 'Các mảnh còn thiếu hoặc chưa đủ bộ sẽ hiện nét đứt mờ.',
    errorsTitle: 'Chi tiết vi phạm',
    errorsEmptyNone: 'Chưa có mảnh nào trên tấm vải. Hãy kéo hoặc bấm + Thêm từ cột trái.',
    errorsEmptyValid: 'Không có vi phạm nào! Mọi mảnh đều hợp lệ.',
    errorsMore: (count) => `Còn ${count} vi phạm khác...`,
    rulesTitle: 'Quy tắc đề bài',
    rulesBadge: '2D Nesting',
    rulesList: [
      {
        title: '1. Tấm vải chuẩn',
        body: (L, W) => `Mọi mảnh phải nằm trọn trong khung ${L} × ${W} mm, được phép chạm mép vải.`,
      },
      {
        title: '2. Chỉ xoay, không lật',
        body: () => 'Được xoay tự do nhưng không được lật. Mảnh trái và phải là 2 mảnh riêng.',
      },
      {
        title: '3. Khe dao cắt',
        body: (_L, _W, g) => `Hai mảnh bất kỳ phải cách nhau ít nhất ${g} mm (trừ mép vải).`,
      },
      {
        title: '4. Đủ bộ hoàn chỉnh',
        body: () => 'Không được có bộ dở dang. Khi hợp lệ: WA = L×W - n×A_bộ.',
      },
    ],
    guideTitle: 'Hướng dẫn thao tác',
    guideBadge: 'Phím tắt',
    guideList: [
      {
        title: 'Thêm mảnh lên vải',
        body: 'Kéo trực tiếp thẻ mảnh từ cột trái thả vào vải, hoặc bấm nút + Thêm.',
      },
      {
        title: 'Di chuyển & Xóa nhanh',
        body: 'Kéo mảnh trên vải để xếp. Kéo mảnh ra ngoài mép tấm vải để xóa ngay.',
      },
      {
        title: 'Hoàn tác & Làm lại',
        body: 'Nhấn Ctrl+Z để hoàn tác, Ctrl+Y hoặc Ctrl+Shift+Z để làm lại.',
      },
      {
        title: 'Xoay & Cắt ghép',
        body: 'Kéo nút ↻ để xoay tự do; nhấn Del để xóa mảnh đã chọn.',
      },
    ],
    errOutOfSheetTitle: 'Lấn ra ngoài mép vải',
    errOutOfSheetDetail: (names, L, W) => `${names} đang vượt khỏi khung ${L} × ${W} mm.`,
    errOutOfSheetFallback: 'Có mảnh đang nằm ngoài phạm vi tấm vải.',
    errGapTitle: (g) => `Vi phạm khe dao (< ${g} mm)`,
    errGapDetail: (a, b, g) => `${a} và ${b} đang chạm nhau hoặc cách nhau dưới ${g} mm.`,
    errGapFallback: (g) => `Hai mảnh đang đặt quá gần nhau (cần cách ít nhất ${g} mm).`,
    errIncompleteTitle: 'Bộ chưa đủ mảnh',
    errIncompleteMissing: (names) => `Còn thiếu: ${names}.`,
    errIncompleteMismatch: 'Có mảnh bị dư hoặc chưa đủ bộ hoàn chỉnh.',
    errInsufficientFabricTitle: 'Thiếu vải để cắt',
    errInsufficientFabricDetail: 'Mảnh đặt lên vùng đã cắt; không thể cắt thêm bộ này.',
    errBadRotTitle: 'Góc xoay không hợp lệ',
    errBadRotDetail: 'Góc xoay phải từ 0° đến dưới 360°.',
    errNonIntTitle: 'Tọa độ chưa nguyên',
    errNonIntDetail: 'Tọa độ phải hữu hạn và set_id phải là số nguyên không âm.',
    errUnknownPieceTitle: 'Không tìm thấy mảnh',
    errUnknownPieceDetail: 'Bố trí tham chiếu đến loại mảnh không có trong JSON đầu vào.',
    errInvalidPolygonTitle: 'Đa giác không hợp lệ',
    errInvalidPolygonDetail: (names) => `${names || 'Một mảnh'} có đường biên tự cắt hoặc bị suy biến.`,
    errDefaultTitle: 'Lỗi kiểm tra',
    errDefaultDetail: 'Không thể kiểm tra một phần của bố trí.',
  },
  en: {
    brandTitle: 'IT HACKATHON 2026',
    brandSubtitle: 'HCMIU',
    pageTitle: 'IT Hackathon 2026',
    logoAlt: 'iTyouth logo, International University',
    loadingLabel: 'Loading…',
    inputTitle: 'JSON input',
    outputTitle: 'JSON output',
    outputHint: 'Updates automatically from the pieces on the fabric.',
    sampleHint: 'Choose from {count} samples',
    uploadJson: 'Open JSON file',
    inputAria: 'Input JSON content',
    inputJsonError: 'Invalid JSON.',
    inputNeedsSheet: 'Enter positive fabric dimensions and a list of pieces.',
    inputPieceIdMissing: 'Every piece needs an ID.',
    inputInvalidRadius: (id) => `The radius for piece ${id} is invalid.`,
    inputInvalidVertices: (id) => `Piece ${id} needs at least 3 vertices.`,
    addSet: '＋ Add full set',
    pieceLimitReached: (limit) => `The ${limit}-piece limit has been reached to keep the app responsive. Remove pieces before adding more.`,
    downloadBtn: 'Download',
    importOutputBtn: 'Import layout',
    outputImportInvalid: 'Invalid layout file.',
    outputImportUnknownPiece: (id) => `Piece "${id}" is not in the currently loaded input JSON.`,
    submitBtn: 'Submit layout',
    closeBtn: 'Close',
    resultsEyebrow: 'CUTTING SUMMARY',
    resultsTitle: 'Fabric layout results',
    resultsSets: 'Sets',
    resultsPieceCount: 'Piece count',
    resultsWasteRatio: 'Fabric waste ratio',
    resultsWasteArea: 'Waste area',
    resultsFabricArea: 'Total fabric area',
    resultsElapsed: 'Layout time',
    resultsSecondsUnit: 'sec',
    resultsStatus: 'Status',
    resultsValid: 'VALID',
    resultsInvalid: 'INVALID',
    languageControlLabel: 'Choose language',
    zoomGroupLabel: 'Fabric view controls',
    centerSheet: 'Center fabric sheet',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    zoomValue: 'Zoom level',
    sheetSizeAria: 'Fabric sheet dimensions',
    sheetLengthInputAria: 'Fabric length',
    sheetWidthInputAria: 'Fabric width',
    rotateHandleAria: 'Drag the handle to freely rotate the piece',
    presets: {
      shirt: {
        name: 'Shirt Set',
        subtitle: '6 asymmetric pieces with neck & armhole curves',
      },
      pants: {
        name: 'Pants Set',
        subtitle: '5 pieces with front/back legs & waistband',
      },
    },
    pieceLabels: {
      front_left: 'Front Left',
      front_right: 'Front Right',
      back_body: 'Back Body',
      sleeve_left: 'Left Sleeve',
      sleeve_right: 'Right Sleeve',
      collar: 'Collar',
      leg_front_left: 'Front Left Leg',
      leg_front_right: 'Front Right Leg',
      leg_back_left: 'Back Left Leg',
      leg_back_right: 'Back Right Leg',
      waistband: 'Waistband',
    },
    sizeLabel: 'Size:',
    sheetLabel: 'Sheet:',
    gapLabel: 'Kerf:',
    cutAndAssemble: 'Cut & Assemble',
    cuttingAndAssembling: 'Cutting...',
    resetAll: 'Reset',
    presetCompletedBadge: 'Cut Completed',
    paletteTitle: 'Pattern Pieces',
    paletteTypesUnit: 'types',
    paletteHint: 'Drag onto sheet or click + Add.',
    addBtn: '+ Add',
    canvasHint: 'Drag background to pan · Drag pieces to move · ↻ rotate · Ctrl+Z undo · Ctrl+Y redo',
    rotateBtn: 'Free rotate (R)',
    deleteBtn: 'Delete (Del)',
    sheetLengthLabel: 'Length L',
    sheetWidthLabel: 'Width W',
    dropToDelete: 'Release outside sheet to delete piece',
    tabs: {
      overview: 'Overview',
      errors: 'Violations',
      rules: 'Rules',
      guide: 'Controls',
    },
    checkerTitle: 'Checker Result',
    statusEmpty: 'No pieces',
    statusValid: 'Valid',
    statusInvalid: 'Needs fix',
    statusNeedPieces: 'Set in progress',
    metricKits: 'Sets cut',
    metricUtil: 'Utilization',
    metricKitArea: '1 Set Area',
    metricWaste: 'Fabric left (WA)',
    nextSetMissing: 'Needed for the next complete set:',
    assemblyTitle: 'Garment Assembly',
    assemblyCountUnit: 'pieces',
    assemblyCutting: 'Running cutting path along piece contours...',
    assemblyAssembling: 'Assembling pieces into garment frame...',
    assemblyComplete: 'Valid complete set! Click Cut & Assemble to replay.',
    assemblyIncomplete: 'Missing pieces are shown as dashed outlines.',
    errorsTitle: 'Violation Details',
    errorsEmptyNone: 'No pieces on the sheet yet. Drag or click + Add from the left panel.',
    errorsEmptyValid: 'No violations! All constraints are satisfied.',
    errorsMore: (count) => `${count} more violations...`,
    rulesTitle: 'Problem Rules',
    rulesBadge: '2D Nesting',
    rulesList: [
      {
        title: '1. Fabric Sheet Bounds',
        body: (L, W) => `All pieces must stay inside ${L} × ${W} mm (touching edges is allowed).`,
      },
      {
        title: '2. Rotate Only, No Flip',
        body: () => 'Pieces may rotate freely but cannot be flipped. Left and right pieces are distinct.',
      },
      {
        title: '3. Cutting Kerf Gap',
        body: (_L, _W, g) => `Any two pieces must be at least ${g} mm apart (excluding sheet edges).`,
      },
      {
        title: '4. Complete Sets Only',
        body: () => 'No partial sets allowed. When valid: WA = L×W - n×A_set.',
      },
    ],
    guideTitle: 'Controls & Shortcuts',
    guideBadge: 'Shortcuts',
    guideList: [
      {
        title: 'Add pieces',
        body: 'Drag a piece card from the left panel onto the sheet, or click + Add.',
      },
      {
        title: 'Move & Quick Delete',
        body: 'Drag pieces on the sheet to arrange. Drag outside the sheet edge to delete.',
      },
      {
        title: 'Undo & Redo',
        body: 'Press Ctrl+Z to undo, Ctrl+Y or Ctrl+Shift+Z to redo.',
      },
      {
        title: 'Rotate & Animate',
        body: 'Drag the ↻ handle to rotate freely; press Del to delete the selected piece.',
      },
    ],
    errOutOfSheetTitle: 'Out of Sheet Bounds',
    errOutOfSheetDetail: (names, L, W) => `${names} extends outside ${L} × ${W} mm.`,
    errOutOfSheetFallback: 'A piece extends outside the fabric sheet.',
    errGapTitle: (g) => `Kerf Gap Violation (< ${g} mm)`,
    errGapDetail: (a, b, g) => `${a} and ${b} overlap or are closer than ${g} mm.`,
    errGapFallback: (g) => `Two pieces are closer than ${g} mm.`,
    errIncompleteTitle: 'Incomplete Set',
    errIncompleteMissing: (names) => `Missing: ${names}.`,
    errIncompleteMismatch: 'Piece counts do not form complete sets.',
    errInsufficientFabricTitle: 'Not enough fabric',
    errInsufficientFabricDetail: 'A piece overlaps an already cut area, so this set cannot be cut.',
    errBadRotTitle: 'Invalid Rotation',
    errBadRotDetail: 'The rotation angle must be at least 0° and below 360°.',
    errNonIntTitle: 'Non-Integer Coordinates',
    errNonIntDetail: 'Coordinates must be finite and set_id must be a non-negative integer.',
    errUnknownPieceTitle: 'Piece not found',
    errUnknownPieceDetail: 'The layout refers to a piece that is missing from the input JSON.',
    errInvalidPolygonTitle: 'Invalid polygon',
    errInvalidPolygonDetail: (names) => `${names || 'A piece'} has a self-intersecting or degenerate outline.`,
    errDefaultTitle: 'Check Error',
    errDefaultDetail: 'A part of the layout could not be checked.',
  },
};
