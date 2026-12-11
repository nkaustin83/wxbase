// @wxbase/decide
// The decision lane's shape. Step 1.11. Rows J1, J3, J4, J5, J7, J10.
// The only package allowed to import a model SDK. It imports none: no live model call exists anywhere. The model is off,
// or it is the mock in tests. Each app's port brings its own questions, lines, and cases, and its first live call.
export { band, MissingNumber, type Numbers, type OpenLines } from "./band";
export {
  AnswerCall,
  answersOf,
  failures,
  FloorReason,
  Job,
  JobLines,
  LaneRules,
  Line,
  LineEvidence,
  LinesFile,
  Question,
  QuestionsFile,
  Share,
} from "./formats";
export { type Case, createLane, type Decision, type Lane, type LaneNumber, type LaneOptions, type Learned, type LineState } from "./lane";
export { CallRecord, callLog, type CallLog } from "./log";
export { mockModel, type MockModel, type Scripted } from "./mock";
export { type Answer, type BuiltQuestion, type Model, type ModelCall, off, readAnswer } from "./model";
export { GATEWAY, MODELS } from "./models";
export { buildQuestions, fingerprint, listProblems } from "./questions";
