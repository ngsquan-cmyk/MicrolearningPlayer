export interface LessonSettings {
  passScore: number;
  shuffle?: boolean;
  freeNav?: boolean;
  mustWatchVideo?: boolean;
  maxPackageMB?: number;
  itConfirmedLimit?: boolean;
  googleFormUrl?: string;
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
  hidden?: boolean;
}

export interface TextImageCardData {
  type: 'text_image';
  title: string;
  body: string;
  image?: string;
  imagePosition?: 'top' | 'bottom' | 'left' | 'right';
  hidden?: boolean;
}

export interface ListCardItem {
  icon?: string;
  text: string;
}

export interface ListCardData {
  type: 'list';
  title: string;
  items: Array<ListCardItem | string>;
  hidden?: boolean;
}

export interface FlipCardItem {
  front: string;
  back: string;
}

export interface FlipCardData {
  type: 'flip';
  title: string;
  items: FlipCardItem[];
  hidden?: boolean;
}

export interface VideoCardData {
  type: 'video';
  title: string;
  src: string;
  poster?: string;
  mustWatch?: boolean;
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
  hidden?: boolean;
}

export interface McqCardData {
  type: 'mcq';
  question: string;
  options: string[];
  answer: number;
  shuffle?: boolean;
  optionOrder?: number[];
  explain?: string;
  bloom?: string;
  points?: number;
  hidden?: boolean;
}

export interface McqMultiCardData {
  type: 'mcq_multi';
  variant?: 'multi' | 'true_false';
  question: string;
  options: string[];
  answers: number[];
  shuffle?: boolean;
  optionOrder?: number[];
  explain?: string;
  bloom?: string;
  points?: number;
  hidden?: boolean;
}

export interface SummaryCardData {
  type: 'summary';
  passText?: string;
  failText?: string;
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
  | SummaryCardData;

export interface LessonContent {
  id: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  settings: LessonSettings;
  theme?: LessonTheme;
  cards: LessonCard[];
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

export interface WrongAnswerDetail {
  cardIndex: number;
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
}

export interface HtmlProgressRecord {
  lessonId: string;
  learnerName: string;
  employeeId: string;
  cardIndex: number;
  answers: Record<number, McqAnswerState>;
  mcqOrders: Record<number, number[]>;
  videoProgress: Record<number, VideoProgressState>;
  updatedAt: number;
}

declare global {
  interface Window {
    COURSE?: LessonContent;
    __MM_PLAYER_ONLY__?: boolean;
    __MM_HTML_MODE__?: boolean;
  }
}
