// @wxbase/shell
// The shell frame: rail, top bar, glance strip, stage, dock, side pane, five layouts, and the phone reflow. Row S14.
// Step 1.14: places, mentions, and right click, rows S20 to S23.
// Styled with Tailwind utilities from @wxbase/tokens/tailwind.css, plus @wxbase/shell/shell.css.
export { type Asked, Brief, briefCount, type BriefMarks, type BriefProps, countWords, type FiledCard, lineMark, namedCount, noMarks } from "./brief";
export { needsWords } from "./needs";
export { AskBox, type AskBoxProps, chipsOf, Tray, type TrayProps, withoutChip } from "./dock";
export { CHAT_WORDS, chatPrompt, chatTitle, type ChatWords, type ChatEvent, ChatFull, type ChatLine, ChatPanel, type ChatPanelProps, chatRecords, ChatSaveAsChat, ChatSaveAsRecord, ChatSaveChoose, ChatSaveFirst, type ChatSize, chatSizes, chatSizesOffered, chatSizeStore, ChatSplit, type ChatState, chatStep, ChatToggle, chatUnsaved, chatWaits, ChatWaits, firstAsk, freshChat, type KeptChat, KeptChats, keptChatStore } from "./chat";
export { askSheet, toAsk, useAskSheet } from "./ask-sheet";
export { type BrowserRecognition, browserRecognizer, type Listen, type Recognizer, type Speech, SpeechProvider, standInRecognizer, useSpeech, windowRecognizer } from "./speech";
export { EntityBody, type FloatItem, FloatLayer, type Floats, floatsInRail, type FloatUse, KEEP_OPEN, LASTS, unsentInRail, useFloats, usePhone } from "./floats";
export { ASK_WORDS, floatKeyOf, forgetUnsent, holdsUnsent, keepUnsent, keepUnsentAt, keptElsewhere, unsentKey, unsentOf, type UnsentPlace } from "./unsent";
export { Mention, Mentions, Said } from "./mention";
// Step 2.15, Lines' door 33: Sentences for plain words, and Whole with sentencesOf for words that hold a link.
export { Sentences, sentencesOf, Whole } from "./sentences";
export { anchorAt, KeptList, NoteBody, type NoteDraft, NoteMark, type NoteShare, NotesContext, type NotesApi, notesOn, NoteSpot } from "./notes";
export { RightClick } from "./menu";
export { ChannelView, LineWords, mayRemove, removedWords, saidBy, StartThread, type Talk, type TalkAgent, type TalkApi, TalkContext, TalkMark, type TalkSeam, useTalk } from "./talk";
export { agentAnswer, DOING_STAYS, type Seen } from "./agent-talk";
export { ChannelsPlace, type TalkFilter, talkFilters } from "./channels";
export { opensRef, recordAt, recordOn } from "./opens";
export { useSystemDark } from "./system-mode";
export { defaultSettings, glanceStore, type HeldRooms, roomsStore, type ModeSetting, modeSettings, modeShown, notesStore, pinsStore, type KeyStore, memoryStore, type MicKeyId, micKeyIds, parseSettings, type Settings, railStore, settingsStore, spacingIds, type StripWay, stripWays, tradeStore, type Widths, widthsStore } from "./settings";
export { KEEP, learned, rankSuggested, type Suggestion, usageStore, type UsageStore } from "./usage";
export { type Box, type Columns, columnLimits, drawAt, fitColumns, FLOAT_MIN, type FloatEdge, moveTo, openAt, type Rect, resizeFloat, type Side, snapAt, snapRect, tallest } from "./geometry";
export { Edge, type EdgeProps } from "./edge";
export { FindAnything, FindButton, type FindPlace, type FindProps, type Kept, showFind } from "./find-door";
export { KeysPage, showKeys, typing } from "./keys";
export { type KeyGroup, type KeyRow, KEYS } from "./keys-table";
export { GlanceStrip, type PaneTab, PhoneTabs, SidePane, type SidePaneProps, SWAP_TO_SIDE, SWAP_TO_WORKSPACE, SwapButton, type Tab, TopBar } from "./bars";
export { BriefFrame, type BriefOnly, CanvasFrame, CanvasSurface, CollectionFrame, GoneRecord, RecordFrame, RunFrame } from "./layouts";
export { type AppMark, Rail, type RailItem, type RailProps } from "./rail";
export { railView, type RailView, showSettings, useRailView } from "./rail-view";
export type { PlaceNote, PlaceWaits, Press, RecordWaits, SettingsPage } from "./settings-pages";
export { SettingsPanel } from "./settings-own";
export { SettingsChoice, SettingsGroup, SettingsSwitch } from "./settings-panel";
export { FilterDoor, OnStrip, StripSlot, StripWays, useFilterDoor, useStripSlot, useStripWay } from "./strip";
export {
  type BriefDate,
  briefDated,
  type BriefFilter,
  BriefFilterChoice,
  briefFilterNames,
  briefFilterOn,
  briefMatches,
  type BriefSort,
  briefSort,
  type BriefStatus,
  type BriefThing,
  briefTypes,
  NAMED_TYPE,
  noBriefFilter,
} from "./brief-filter";
export type { MountProject, MountProjects, ProjectNow } from "./project";
// Step 2.12: what a person keeps goes where they go, by the app's door. The entries and the rule are in the contracts.
export { KEPT_LATE, type KeptDoor } from "./kept-sync";
export { useForget } from "./use-kept-here";
export { type Place, placeFromUrl, placeKey, type PlaceMemory, placeMemory, type Places, type PlaceWatch, urlOf, usePlaces } from "./places";
export { type LayoutId, layouts, Shell, ShellPage, type ShellProps } from "./shell";
export { OutputFloat, OutsideLink, ProposalCard, SnapshotView, stageWords, WorkPane, type WorkPaneProps } from "./work";
export { useWork } from "./work-session";
// Step 1.45: the app's mount, rows P8 and S14. Its keys name the app, row L1, and it owns the error boundaries.
export { AppMount, type AppMountProps, type BenchAt, type FootAt, type MountApp, type MountParts, type MountPlace, type MountSeam, type MountSurface, NO_AGENT_WORDS, noAgentNote, noAgentWords } from "./app-mount";
export { type DraftAccept, type DraftFit, DraftFrame, type DraftSurface, type DraftSurfaces, draftsMissing, draftWords, fitDraft, type OpenDraft, type PlacedDraft } from "./draft";
export { appKey, type AppStore, appStore } from "./kept-keys";
export { plantFromUrl } from "./plant";
export { keepClear } from "./stuck";
export { FloatGuard, type Guards, GuardsContext, type Region, regions, Stopped, STOPPED_WORDS, type WayBack } from "./stopped";
export { LongWords } from "./long";
// Step 2.49: layers, and Basic or Detail.
export { LayerContext, type LayerDoor, Layers, type OpenLayers } from "./layers";
export { BasicOrDetail, type Reads, ReadsContext, readsNames, readsWays } from "./reads";
