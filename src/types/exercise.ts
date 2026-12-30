export type ExerciseType = 'fill_blank' | 'choice' | 'reorder' | 'transform';

export interface BaseItem {
  id: string;
  prompt: string;
  explanation: string;
  hint?: string;
}

export interface FillBlankItem extends BaseItem {
  /** One array of accepted variants per `___` blank in `prompt`. */
  acceptedAnswers: string[][];
}

export interface ChoiceItem extends BaseItem {
  choices: string[];
  acceptedAnswers: string[];
}

export interface ReorderItem extends BaseItem {
  tokens: string[];
  acceptedAnswers: string[];
}

export interface TransformItem extends BaseItem {
  acceptedAnswers: string[];
}

interface ExerciseBase {
  id: string;
  title: string;
  instruction: string;
  wordBank?: string[];
  grammarTip?: string;
}

export interface FillBlankExercise extends ExerciseBase {
  type: 'fill_blank';
  items: FillBlankItem[];
}

export interface ChoiceExercise extends ExerciseBase {
  type: 'choice';
  items: ChoiceItem[];
}

export interface ReorderExercise extends ExerciseBase {
  type: 'reorder';
  items: ReorderItem[];
}

export interface TransformExercise extends ExerciseBase {
  type: 'transform';
  items: TransformItem[];
}

export type Exercise =
  | FillBlankExercise
  | ChoiceExercise
  | ReorderExercise
  | TransformExercise;

export type ExerciseItem =
  | FillBlankItem
  | ChoiceItem
  | ReorderItem
  | TransformItem;

export interface Chapter {
  bookId: string;
  bookTitle: string;
  chapterId: string;
  title: string;
  verifiedByHuman: boolean;
  exercises: Exercise[];
}
