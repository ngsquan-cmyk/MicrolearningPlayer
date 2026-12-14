export type FontSizePreset = 'sm' | 'md' | 'lg' | 'xl';

export interface LessonSettings {
  passScore: number;
  shuffle?: boolean;
  freeNav?: boolean;
  mustWatchVideo?: boolean;
  maxPackageMB?: number;
  itConfirmedLimit?: boolean;
  googleFormUrl?: string;
  defaultFontSize?: FontSizePreset;
  showOfflineNotice?: boolean;
}

export interface LessonTheme {
  primary?: string;
  accent?: string;
}

export interface TitleCardData {
  type: 'title';
  title: string;
  subtitle?: string;
  image?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface TextImageCardData {
  type: 'text_image';
  title: string;
  body: string;
  image?: string;
  imagePosition?: 'top' | 'bottom' | 'left' | 'right';
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface ListCardItem {
  icon?: string;
  text: string;
}

export interface ListCardData {
  type: 'list';
  label?: string;
  title: string;
  items: Array<ListCardItem | string>;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface FlipCardItem {
  label?: string;
  front: string;
  back: string;
}

export interface FlipCardData {
  type: 'flip';
  title: string;
  instruction?: string;
  items: FlipCardItem[];
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export type VideoOrientation = 'landscape' | 'portrait' | 'square';

export interface VideoCardData {
  type: 'video';
  title: string;
  src: string;
  poster?: string;
  mustWatch?: boolean;
  videoWidth?: number;
  videoHeight?: number;
  orientation?: VideoOrientation;
  aspectRatio?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface StepsCardItem {
  title: string;
  description: string;
}

export interface StepsCardData {
  type: 'steps';
  title: string;
  steps: StepsCardItem[];
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface McqCardData {
  type: 'mcq';
  context?: string;
  question: string;
  options: string[];
  optionFeedback?: string[];
  answer: number;
  shuffle?: boolean;
  optionOrder?: number[];
  explain?: string;
  bloom?: string;
  points?: number;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface McqMultiCardData {
  type: 'mcq_multi';
  variant?: 'multi' | 'true_false';
  context?: string;
  question: string;
  options: string[];
  answers: number[];
  shuffle?: boolean;
  optionOrder?: number[];
  explain?: string;
  bloom?: string;
  points?: number;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface OpenQuestionCardData {
  type: 'open_question';
  id?: string;
  context?: string;
  question: string;
  hint: string;
  criteria: string[];
  minChars?: number;
  maxChars?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export type ScenarioChoiceLevel = 'correct' | 'wrong';

export interface ScenarioChoice {
  text: string;
  feedback: string;
  level: ScenarioChoiceLevel;
  nextStep: number | 'end';
}

export interface ScenarioStep {
  image?: string;
  situation: string;
  choices: ScenarioChoice[];
  choiceOrder?: number[]; // display order of original choice indices (runtime shuffle)
  speakAloud?: boolean; // "Yêu cầu học viên tự nói trước khi chọn đáp án" (default false)
  sampleAnswer?: string; // Câu trả lời mẫu hiện sau khi học viên chọn đáp án
  keyPoints?: string[]; // Danh sách ý cần có để học viên tự đối chiếu sau khi chọn
}

export interface ScenarioCardData {
  type: 'scenario';
  title: string;
  steps: ScenarioStep[];
  shuffle?: boolean;
  points?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface RoleplayCharacter {
  name: string;
  role: string;
  avatar?: string;
  avatarColor?: string;
  /** @deprecated Bỏ tính năng mức hài lòng; giữ tùy chọn để bỏ qua dữ liệu bài cũ không báo lỗi */
  initialSatisfaction?: number;
}

export interface RoleplayChoice extends ScenarioChoice {
  reply: string; // câu nhân vật đáp lại
  /** @deprecated Bỏ tính năng mức hài lòng; giữ tùy chọn để bỏ qua dữ liệu bài cũ không báo lỗi */
  satisfactionDelta?: number;
}

export interface RoleplayStep {
  situation: string; // câu nhân vật nói
  choices: RoleplayChoice[];
  choiceOrder?: number[]; // display order of original choice indices (runtime shuffle)
  speakAloud?: boolean; // "Yêu cầu học viên tự nói trước khi chọn đáp án" (default true)
  sampleAnswer?: string; // Câu trả lời mẫu hiện sau khi học viên chọn đáp án
  keyPoints?: string[]; // Danh sách ý cần có để học viên tự đối chiếu sau khi chọn
}

export interface RoleplayCardData {
  type: 'roleplay';
  title: string;
  character: RoleplayCharacter;
  steps: RoleplayStep[];
  shuffle?: boolean;
  /** @deprecated Chuyển sang speakAloud từng bước */
  speakAloud?: boolean;
  /** @deprecated Bỏ tính năng mức hài lòng; giữ tùy chọn để bỏ qua dữ liệu bài cũ không báo lỗi */
  minSatisfaction?: number;
  points?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface OrderingCardData {
  type: 'ordering';
  context?: string;
  question: string;
  items: string[]; // 3–8 bước nhập theo ĐÚNG thứ tự
  explain?: string;
  points?: number;
  bloom?: string;
  partialCredit?: boolean; // true: điểm = % bước đúng vị trí; false: đúng hết mới có điểm
  itemOrder?: number[]; // thứ tự xáo trộn ban đầu của chỉ số gốc (runtime, không trùng thứ tự đúng)
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface HotspotZone {
  id: string;
  x: number; // tâm X theo % chiều rộng ảnh (0–100)
  y: number; // tâm Y theo % chiều cao ảnh (0–100)
  radius: number; // bán kính theo % chiều rộng ảnh (3–35)
  name: string; // Tên lỗi
  explain: string; // Giải thích lỗi
}

export interface HotspotCardData {
  type: 'hotspot';
  title: string;
  instruction?: string;
  image?: string;
  zones: HotspotZone[]; // 1–6 vùng lỗi hình tròn
  maxWrongTaps?: number; // Số lần chạm sai tối đa (mặc định 3)
  points?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface CategorizeItem {
  id: string;
  text: string;
  image?: string;
  groupIndex: number; // 0..groups.length - 1
}

export interface CategorizeCardData {
  type: 'categorize';
  question: string;
  instruction?: string;
  groups: string[]; // 2–3 nhóm
  hiddenGroups?: boolean[]; // song song với groups; true = ẩn nhóm và các mục thuộc nhóm đó với học viên
  items: CategorizeItem[]; // 4–10 mục
  explain?: string;
  points?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export type NumericToleranceType = 'absolute' | 'percent';

export interface NumericCardData {
  type: 'numeric';
  context?: string;
  question: string;
  instruction?: string; // hướng dẫn ngắn (tùy chọn)
  answer: number;
  tolerance?: number; // mặc định 0
  toleranceType?: NumericToleranceType; // 'absolute' (± giá trị) | 'percent' (± %)
  unit?: string; // đ, %, cái, kg, thùng…
  stepsExplain?: string; // cách tính từng bước
  points?: number;
  bloom?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export interface SummaryCardData {
  type: 'summary';
  passText?: string;
  failText?: string;
  outlineTitle?: string;
  fontSize?: FontSizePreset;
  hidden?: boolean;
}

export type LessonCard =
  | TitleCardData
  | TextImageCardData
  | ListCardData
  | FlipCardData
  | VideoCardData
  | StepsCardData
  | McqCardData
  | McqMultiCardData
  | OpenQuestionCardData
  | OrderingCardData
  | HotspotCardData
  | CategorizeCardData
  | NumericCardData
  | ScenarioCardData
  | RoleplayCardData
  | SummaryCardData;

export interface LessonContent {
  id: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  settings: LessonSettings;
  theme?: LessonTheme;
  cards: LessonCard[];
  version?: number;
  exportedAt?: string;
}

export interface McqAnswerState {
  selectedIndex: number;
  selectedIndices?: number[];
  originalSelectedIndex?: number;
  originalSelectedIndices?: number[];
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  optionOrder?: number[];
}

export interface OpenQuestionAnswerState {
  response: string;
  submitted: boolean;
  checkedCriteria?: number[];
}

export interface ScenarioPathEntry {
  stepIndex: number;
  choiceIndex: number;
  result?: ScenarioChoiceLevel;
}

export interface ScenarioAnswerState {
  path: ScenarioPathEntry[];
  completed: boolean;
  scoreRatio: number; // 0..1 average across visited steps
  pointsEarned: number;
  maxPoints: number;
}

export interface OrderingAnswerState {
  currentOrder: number[]; // thứ tự chỉ số gốc học viên đang sắp / đã nộp
  submitted: boolean;
  correctCount: number;
  totalCount: number;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  initialOrder?: number[];
}

export interface HotspotWrongTap {
  x: number;
  y: number;
}

export interface HotspotAnswerState {
  foundIndices: number[];
  wrongTaps: number;
  wrongTapPoints?: HotspotWrongTap[];
  gaveUp?: boolean;
  completed: boolean;
  foundCount: number;
  totalCount: number;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
}

export interface CategorizeAnswerState {
  assignments: number[]; // index mục gốc -> index nhóm (-1 nếu chưa xếp)
  submitted: boolean;
  correctCount: number;
  totalCount: number;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
}

export interface NumericAnswerState {
  rawInput: string;
  numericValue: number | null;
  submitted: boolean;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
}

export interface WrongAnswerDetail {
  cardIndex: number;
  context?: string;
  question: string;
  selectedOptionText: string;
  correctOptionText: string;
  explain?: string;
}

export interface VideoProgressState {
  completed: boolean;
  maxWatchedSeconds: number;
  durationSeconds: number;
  currentTimeSeconds?: number;
}

export type ImageCropAspect = 'free' | '16:9' | '4:3' | '1:1';

export interface ImageCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageEditParams {
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  crop?: ImageCropRect;
  aspect?: ImageCropAspect;
}

export interface MediaAssetMeta {
  relPath: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  width?: number;
  height?: number;
  originalMimeType?: string;
  originalName?: string;
  editParams?: ImageEditParams;
}

export interface HtmlLearnerInfo {
  fullName: string;
  employeeId: string;
}

export interface HtmlAttemptRecord {
  lessonId: string;
  learnerName: string;
  employeeId: string;
  scorePercent: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  completedAtIso: string; // yyyy-mm-dd
  completedAtDisplay: string; // dd/mm/yyyy HH:mm
  verificationCode: string; // 6-char code
  lastFormOpenedTime?: string; // HH:mm
  answers: Record<number, McqAnswerState>;
  mcqOrders: Record<number, number[]>;
  scenarioOrders?: Record<number, number[][]>;
  orderingOrders?: Record<number, number[]>;
  openAnswers?: Record<number, OpenQuestionAnswerState>;
  scenarioAnswers?: Record<number, ScenarioAnswerState>;
  orderingAnswers?: Record<number, OrderingAnswerState>;
  hotspotAnswers?: Record<number, HotspotAnswerState>;
  categorizeAnswers?: Record<number, CategorizeAnswerState>;
  numericAnswers?: Record<number, NumericAnswerState>;
}

export interface HtmlProgressRecord {
  lessonId: string;
  learnerName: string;
  employeeId: string;
  cardIndex: number;
  answers: Record<number, McqAnswerState>;
  mcqOrders: Record<number, number[]>;
  scenarioOrders?: Record<number, number[][]>;
  orderingOrders?: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
  openAnswers?: Record<number, OpenQuestionAnswerState>;
  scenarioAnswers?: Record<number, ScenarioAnswerState>;
  orderingAnswers?: Record<number, OrderingAnswerState>;
  hotspotAnswers?: Record<number, HotspotAnswerState>;
  categorizeAnswers?: Record<number, CategorizeAnswerState>;
  numericAnswers?: Record<number, NumericAnswerState>;
  updatedAt: number;
}

declare global {
  interface Window {
    COURSE?: LessonContent;
    __MM_HTML_MODE__?: boolean;
  }
}
