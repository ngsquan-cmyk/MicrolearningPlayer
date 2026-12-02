export interface LessonSettings {
  passScore: number;
  shuffle?: boolean;
  freeNav?: boolean;
  mustWatchVideo?: boolean;
  maxPackageMB?: number;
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
}

export interface TextImageCardData {
  type: 'text_image';
  title: string;
  body: string;
  image?: string;
  imagePosition?: 'top' | 'bottom' | 'left' | 'right';
}

export interface ListCardItem {
  icon?: string;
  text: string;
}

export interface ListCardData {
  type: 'list';
  title: string;
  items: Array<ListCardItem | string>;
}

export interface FlipCardItem {
  front: string;
  back: string;
}

export interface FlipCardData {
  type: 'flip';
  title: string;
  items: FlipCardItem[];
}

export interface VideoCardData {
  type: 'video';
  title: string;
  src: string;
  poster?: string;
  mustWatch?: boolean;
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
}

export interface SummaryCardData {
  type: 'summary';
  passText?: string;
  failText?: string;
}

export type LessonCard =
  | TitleCardData
  | TextImageCardData
  | ListCardData
  | FlipCardData
  | VideoCardData
  | McqCardData
  | SummaryCardData;

export interface LessonContent {
  id: string;
  title: string;
  settings: LessonSettings;
  theme?: LessonTheme;
  cards: LessonCard[];
}

export interface McqAnswerState {
  selectedIndex: number;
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

declare global {
  interface Window {
    COURSE?: LessonContent;
  }
}
