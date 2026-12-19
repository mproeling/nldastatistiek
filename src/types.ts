export type UserRole = 'admin' | 'student';

export interface Student {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Huidige level (PostgreSQL kolom users.level). */
  level: number;
  /** Totale verdiende XP (PostgreSQL kolom users.xp_total). */
  xpTotal: number;
  learningStyle: LearningStyle;
  studyTimePerDay: number;
  explanationMode: 'hints' | 'direct';
  difficultTopics: string[];
  /** Afgeleide leerregistratie (server JSONB); vorm is vrij, meestal een array. */
  learningHistory: unknown[];
  hintMode?: 'hints' | 'direct';
  timePerDay?: string;
  isAuthenticated: boolean;
  isOnboarded: boolean;
}

export type LearningStyle = 'visual' | 'reading' | 'auditory' | 'kinesthetic';

export interface Module {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  icon?: string;
  colorClass?: string;
  accentColor?: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  topics: Topic[];
  flashcards?: RichFlashcard[];
  /** Eerste / legacy grafiek; blijft gesynchroniseerd met `visuals[0]` wanneer die bestaat. */
  visual?: VisualData;
  /** Meerdere grafieken (volgorde = op de modulepagina). Oud: alleen `visual`. */
  visuals?: VisualData[];
  summary?: string;
  estimatedTime: number;
  progress: number;
  /** Eigen module (API), niet uit de ingebouwde catalogus. */
  isCustom?: boolean;
}

export interface Topic {
  id: string;
  title: string;
  content: string;
  flashcards: Flashcard[];
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
}

export interface RichFlashcard {
  front: string;
  back: string;
}

/** Welke grafiek op de module-tab ('visual') wordt getoond. */
export type VisualKind = 'bar' | 'line' | 'pie' | 'scatter' | 'boxplot';

export interface VisualCommon {
  title: string;
  description: string;
  insights: string[];
}

export interface ChartDataPoint {
  label: string;
  count: number;
}

/** Staven: label = categorie, count = hoogte (frequentie of andere maat). */
export interface BarVisual extends VisualCommon {
  kind: 'bar';
  chartData: ChartDataPoint[];
  /** Optionele verticale lijnen op een bestaand label (bijv. mediaan, μ). */
  referenceLines?: { atLabel: string; color: string; label?: string }[];
}

/** Lijn:zelfde data als staven, count = y per categorie (trend). */
export interface LineVisual extends VisualCommon {
  kind: 'line';
  chartData: ChartDataPoint[];
}

/** Cirkel: count = segmentgrootte (bijv. procent of frequentie), label = sector. */
export interface PieVisual extends VisualCommon {
  kind: 'pie';
  chartData: ChartDataPoint[];
}

export interface ScatterPoint {
  x: number;
  y: number;
  /** Toon in tooltip; mag leeg. */
  label?: string;
}

export interface ScatterVisual extends VisualCommon {
  kind: 'scatter';
  points: ScatterPoint[];
  xAxisLabel?: string;
  yAxisLabel?: string;
}

/** Eenvoudige box per groep (min, kwartielen, max). */
export interface BoxplotRow {
  label: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

export interface BoxplotVisual extends VisualCommon {
  kind: 'boxplot';
  boxes: BoxplotRow[];
  yAxisLabel?: string;
}

export type VisualData = BarVisual | LineVisual | PieVisual | ScatterVisual | BoxplotVisual;

export interface Quiz {
  id: string;
  moduleId: string;
  title: string;
  questions: Question[];
}

/** Actieve oefentoetsvraag voor Aton-chatcontext (geen antwoord oplossing meesturen). */
export interface QuizChatQuestionSnapshot {
  module_id: string;
  quiz_title: string;
  /** 1-based voor de leerling */
  question_number: number;
  question_total: number;
  question_id: string;
  question_type: 'mcq' | 'open';
  question_text: string;
  mcq_options?: { num: number; text: string }[];
}

export interface Question {
  id: string;
  type: 'mcq' | 'open';
  question: string;
  options?: string[];
  correct?: number;
  /** Open vraag: enige tekst waartegen het antwoord van de leerling automatisch wordt gecontroleerd. */
  correctAnswer?: string;
  explanation: string;
  wrongExplanation?: string;
  /** Open vraag (oefentoets): verwacht antwoord in woorden, na controle. */
  answerText?: string;
  /** Open vraag (oefentoets): uitgewerkte berekening of stappen. */
  calculationText?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface AIResponse {
  answer: string;
  followUpQuestions?: string[];
  relatedTopics?: string[];
}

export interface ProtectedRouteProps {
  children: React.ReactNode;
}
