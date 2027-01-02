// Step 1.45, rows P8 and S14: the app's mount. Nate's pick on wx-lift, Dec 8: "One mount in the base that owns the
// wiring". Its shape is docs/build/mount-shape.md: what an app gives it, what it owns, and what an app may still change.
// It owns the dock, the pane, the floats, getting around, what it keeps for each person on the device, the keys page, and
// the error boundaries. An app changes it only through its inputs. The lab's page held all of this until step 1.45, and
// the lab now mounts it as any app does.
import { type Action, type AgentPort, type PortDraft, type PortTurn, type Annotation, around, type Asking, type Call, type Channel, type Context, type Count, type EntityView, type Card as FeedCard, type Feed, type Glance, type Heard, goneSays, type HistoryEntry, isGone, isNote, isPage, isPlace, type Line, noteRef, type Outcome, type Person, type Pointer, type Proposal, Ref, type Result, type Sentence, sharedWords, textOf, type UsageEvent } from "@wxbase/contracts";
import { byBulk, byGroup, hostHere, hostPort, type Reader, request, type Seam, seamPort } from "@wxbase/seam";
import { looks as baseLooks, type OwnMode, type Theme } from "@wxbase/tokens";
import { Button, Card, FoldKeep, foldMemory, Tag } from "@wxbase/ui";
import { createContext, type ReactNode, use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { agentAnswer } from "./agent-talk";
import { toAsk, askSheet } from "./ask-sheet";
import { GlanceStrip, type PaneTab, PhoneTabs, SidePane, SwapButton, TopBar } from "./bars";
import { answered, NO_ANSWER, STILL_OUT } from "./answer";
import { ASKED_FIRST, formsInRail, type Inputs, letGo, NotDone, notDone, type Pressed, RecordActions } from "./form";
import { StripRoom } from "./strip";
import { Brief, briefCount, type BriefMarks, type FiledCard, namedCount } from "./brief";
import { ONE_CARD } from "./card-parts";
import { LateWords, useLate } from "./late-part";
import { laterPart } from "./later-part";
import { useOneSoon } from "./one-late";
import { marksKey, marksStore, reopened, settledByTalk, stamped, unfiledAsDecisions } from "./brief-marks";
import { type BriefFilter, BriefFilterChoice, briefDated, briefFilterOn, briefTypes, noBriefFilter } from "./brief-filter";
import { ChannelsPlace, type TalkFilter, talkFilters } from "./channels";
import {
  CHAT_WORDS,
  type ChatEvent,
  ChatFull,
  type ChatLine,
  ChatPanel,
  chatTabStore,
  type Cut,
  emptied,
  ChatSaveAsChat,
  ChatSaveAsRecord,
  ChatSaveChoose,
  ChatSaveFirst,
  chatSizeStore,
  ChatSplit,
  type ChatState,
  chatStep,
  chatUnsaved,
  chatWaits,
  ChatWaits,
  firstAsk,
  type ChatWords,
  freshChat,
  type KeptChat,
  KeptChats,
  keptChatStore,
  cutWords,
  tabJoins,
  withCame,
  withLine,
} from "./chat";
import { AskBox, Tray } from "./dock";
import { phoneNow } from "./phone";
import { article, DraftFrame, type DraftPlace, draftStore, type DraftSurfaces, fitDraft, type PlacedDraft } from "./draft";
import { FindAnything, FindButton, type FindPlace, type Kept, showFind } from "./find-door";
import { escapeIsTheBars, firstWaits, planOf, showsOf, whoWords } from "./in-window";
import { askKeeper, asksStore, isLong, liveWords, newTalkId, newTurnId, oneLine, pickedUp as askedAgain, type Pending, steadyStatus, usedWords } from "./live";
import { FloatLayer, type Floats, floatsInRail, unsentInRail, useFloats, usePhone } from "./floats";
import { type AppStore, appStore } from "./kept-keys";
import { type Follow, useKept } from "./kept-state";
import { oneRead } from "./one-read";
import { type OwnModeStore, ownModeStore, withOwnMode } from "./own-mode";
import type { KeptDoor } from "./kept-sync";
import { useStaysCurrent } from "./stays-current";
import { followOf, KeptContext, useKeptHere } from "./use-kept-here";
import { LayerContext, type LayerDoor, openInFloat } from "./layers";
import { CanvasFrame, GoneRecord, RecordFrame, RunFrame, UnreadRecord } from "./layouts";
import { Mentions, Said } from "./mention";
import { Sentences, Whole } from "./sentences";
import { RightClick } from "./menu";
import { KeptList, NoteBody, type NoteDraft, NotesContext, notesOn } from "./notes";
import { FlowPlace, flowPart, useFlowSoon } from "./flow-late";
import { flowStore } from "./flow-store";
import { type Acted, type Group, groupRef, listOfGroup, listStore, type ListStore } from "./list-rows";
import { ListMenu, listScroll, LongList, useListPlace } from "./long-list";
import { OutsideDoor, recordOpened } from "./outside";
import { ReadsContext } from "./reads";
import { atOnce, type Place, placeFromUrl, placeKey, placeMemory, usePlaces } from "./places";
import { joinsBefore, type MountProjects, portIn, projectInUrl, type ProjectNow, projectStore, tabStore, useProject } from "./project";
import { lineOf } from "./project-switch";
import { type AppMark, Rail, type RailItem } from "./rail";
import { leaveRail, showSettings } from "./rail-view";
import { defaultSettings, type FlowWay, flowWayStore, type KeyStore, glanceStore, modeShown, notesKey, notesStore, oneStore, pinsKey, pinsStore, railStore, roomsStore, type Settings, settingsKey, settingsStore, type StripWay, tradeStore, trayKey, trayStore, type Widths, widthsStore } from "./settings";
import { besidePage, Noted, PageFrame, pageGiven, pageOf, pagePlace, PageRows, pagesCount, pagesFound, type PlaceNote, type PlaceWaits, type RecordWaits, type SettingsPage, useRecordWaits, WaitingRecord, WaitsLine } from "./settings-pages";
import { SettingsChoice } from "./settings-panel";
import { type LayoutId, layouts, Shell, type ShellProps } from "./shell";
import { MicKeyListener, WindowKeyListener } from "./mic-key";
import { NoOneHere } from "./no-one";
import { NotRead } from "./not-read";
import { browserRecognizer, type Recognizer, SpeechProvider, useSpeech, windowRecognizer } from "./speech";
import { GuardsContext, type Region, Stopped, type WayBack } from "./stopped";
import { useSystemDark } from "./system-mode";
import { ChannelView, type PersonAsking, StartThread, TalkContext, useTalk } from "./talk";
import { useNow } from "./ago";
import { addressNow, backAt, cursorNow, hereStore, type LeftHere, putCursorBack } from "./left-here";
import { lastInFind, Offer, spotOf, useLeftOff } from "./left-off";
import { useOpenChats } from "./use-open-chats";
import { agoWords, placeOfVisit, type Visited, visitKey } from "./visits";
import { ASK_WORDS, floatKeyOf, keepUnsent, keepUnsentAt, keptElsewhere, unsentOf } from "./unsent";
import { rankSuggested, usageStore } from "./usage";
import { OutputFloat, ProposalCard, StageTag, stageWords, WorkPane } from "./work";
import { takeBack } from "./take-back";
import { useRunsCurrent, useWork } from "./work-session";

/** The app, as the rail and the crumb name it. Its id names its keys on the device: wx.<id>.settings.<person>. */
export type MountApp = {
  id: string;
  name: string;
  /** Its scope line, under its name in the rail. */
  scope: string;
  /** Its mark: a short string, or { image }. */
  mark: AppMark;
  /** The crumb's word between the app's name and the place, like Orders. None: the crumb has two. */
  section?: string | undefined;
  /**
   * Step 2.49, row L1: the app says things two ways, short and plain, and in full, by `detail` beside what it says. Settings then has the
   * choice, Basic or Detail. The same choice stands on whatever is said two ways, with this or without it.
   */
  basicAndDetail?: boolean | undefined;
};

/**
 * One of the app's places: its id, its name, its layout, and what its stage draws. The rail lists them in this order,
 * and so do Find anything and a phone's top row.
 */
export type MountPlace = {
  id: string;
  /** Its name in the rail, a phone's top row, and Find anything. */
  name: string;
  layout: LayoutId;
  /**
   * A Record place's record. The first one is where a bare Record place goes. Step 1.58, Lines' door 18: a Canvas place's
   * own pointer, so an app with two Canvas places tells them apart. A Canvas place with none is the bare Canvas place.
   */
  of?: Pointer | undefined;
  /**
   * Step 2.11: the project this place is in, by its id, for one that leads to a thing of that project. The rail and Find
   * anything list it there and nowhere else. With none given, it is in every project.
   */
  project?: string | undefined;
  /** Find anything's words for it, when they are not its name, like Needs you, the Brief. */
  find?: string | undefined;
  /** What the way back calls it, as in Back to the Brief. A Record's is its title. Row S22. */
  back?: string | undefined;
  /**
   * What the agent looks at here: the tray's dashed chip, row A15. A Record's is its title. Step 2.11: for the Brief of an app
   * with two or more projects, leave it out, and the chip says the project's own line.
   */
  scope?: string | undefined;
  /** Where the rail lists it: home is Needs you, current is with Current work. Places, if none is given. */
  rail?: "home" | "places" | "current" | undefined;
  /**
   * A Collection's list, read through the seam: a page of rows at a time when the app gives `rows`, and whole through resolve when it does
   * not. Row S5: each row opens its float. Step 2.20: an app may have more than one. The first keeps the plain address.
   */
  list?: Pointer | undefined;
  /**
   * Step 2.51: a Flow place's own Flow, read whole through the seam's `flow`. An app may have more than one, and each has an address of its own.
   */
  flow?: Pointer | undefined;
  /**
   * Step 1.52, Lines' door 10: what a Collection says when its list has no rows, in the app's own
   * words, as the Brief says "Nothing needs you right now." With none given, the base's own. Step 2.22: a Run place reads it too. Step 2.51: and a Flow with nothing in it.
   */
  empty?: string | undefined;
  /**
   * The Brief's own words: what it checked, and a line when that is stale. Step 1.54, Lines' door 12: checked is null to
   * leave it out, so the hello says its line alone. With no brief given at all, the hello says it checked the app's name.
   */
  brief?:
    | {
        checked: string | null;
        stale?: string | null | undefined;
        /**
         * Step 2.65, item 102: one thing at a time, a card with its acts side by side and a key for each. "offered" starts on the page of
         * cards, with a switch to it. "first" starts on one card, with a switch to all of them. A person's own choice is kept and wins.
         * Left out, there is no switch.
         */
        oneByOne?: "offered" | "first" | undefined;
      }
    | undefined;
  /** A Canvas place's surface, by its name in surfaces. Row S11. */
  surface?: string | undefined;
  /**
   * Step 1.47, row J10: a Canvas place that opens a draft surface, by its shape's name in drafts. It opens empty, for
   * words typed by hand, so with every model off the same surface still works.
   */
  draft?: string | undefined;
  /** Row S7e: the Channels place, a Collection with the tree beside it. Its tree's root, and its rows from list. */
  channels?: { top: Ref } | undefined;
  /** Step 2.14: a line over what the place shows, with one button if it has one, like "What waits for you shows here once you sign in." */
  note?: PlaceNote | undefined;
  /** Step 2.14: while the app reads what this place shows, or could not read it. Its words stand where the place would be. */
  waits?: PlaceWaits | undefined;
};

/** What a Canvas draws, owned by the app and never styled by the shell. Row S11. */
export type MountSurface = {
  what: string;
  owner: string;
  css?: string | undefined;
  /**
   * Step 1.53, row S11, Nate's pick on canvas-parts: the surface asks to take the page's sheet, so the base's parts draw in
   * it as they draw on the page. Its own css comes after, and wins. With none, the shell gives it nothing.
   */
  parts?: boolean | undefined;
  body: ReactNode;
  /**
   * Step 1.58, Lines' door 20: what a card, a figure, or a row asks this surface to open, by the open of its placeRef, as
   * People in Rules. The mount goes to the place first, as a rail item does, then calls this. With none, the place opens.
   */
  open?: ((what: string) => void) | undefined;
};

/** The seam, row A2. Which records have a channel, row S7e, and the app's own reader of plain words, row J10, if it has them. */
export type MountSeam = Seam & { channels?: ((p: Pointer) => boolean) | undefined; read?: Reader | undefined };

/** What the bench's parts are told: the layout on screen, and a way to go to another. */
export type BenchAt = { layout: LayoutId; go: (layout: LayoutId) => void };

/** Step 2.14: what the rail's foot is told: ways to a page and to Settings, and this person's settings, to show or change. */
export type FootAt = { openPage: (id: string) => void; openSettings: () => void; settings: { value: Settings; onChange: (next: Partial<Settings>) => void } };

/** What a prototype's frame gets: the whole shell, as built, and the glance's figures with what opens them. */
export type MountParts = { regions: ShellProps; glance: { figures: Glance[]; onOpen: (r: Ref, from?: DOMRect) => void } };

export type AppMountProps = {
  app: MountApp;
  /**
   * Step 2.11: the app's projects, when it has more than one. The rail's scope line is then a button that switches. What a
   * person keeps is kept for each project, and settings for them all. A switch starts the page fresh in that project.
   */
  projects?: MountProjects | undefined;
  /** The person using it. Row L1: each person keeps their own. */
  me: Person;
  /** Who a thread may have in it. None: only me, row S7e, and then no thread is offered. */
  people?: readonly Person[] | undefined;
  seam: MountSeam;
  /** The dock's agent, an AgentPort. None: every model is off, row J10, and the dock still asks through the seam. */
  plug?: AgentPort | undefined;
  /** The agent's name, as talk and the dock's chat say it. Step 2.55: an app with no agent leaves it out, and no name is shown. */
  agent?: string | undefined;
  /**
   * Step 1.56, Lines' door 17: the dock's chat. The app's own words for it, its title and the prompt an empty one shows,
   * each the base's if left out. Or false, and the app has no chat: no button, no key, and a tag only asks. None: the
   * base's chat, in its own words. Read once, as the mount mounts. With no plug, or one named "none", the chat is off
   * whatever is given here, row A1, since no one is there to answer in it.
   */
  chat?: ChatWords | false | undefined;
  /**
   * Step 1.64, Lines' door 16: with no plug, what the dock says to an ask it cannot read, in the app's own words, such as
   * the actions it has. None: the base's, which names no action. Read once, as the mount mounts.
   */
  noAgent?: string | undefined;
  places: readonly MountPlace[];
  /**
   * Step 2.65, row S20: the place a new tab opens at, by its id, when the address names none. With none given, or one that is not in the
   * project on screen, it is the Brief. An app that wanted another wrote the address again by hand, and then its page started twice each
   * time a person changed the project. The rail's first item and the last way back stay the Brief.
   */
  opensAt?: string | undefined;
  /**
   * Step 2.14, row S25: Settings' own pages, only the ones this person may see. Each is a place with its own address, in Settings,
   * Find anything and the crumb, and pageRef names it for a card to open. With none given, Settings has the person's own only.
   */
  pages?: readonly SettingsPage[] | undefined;
  /**
   * Step 2.17: the app's own words in place of a record's page, while it reads what the record is in, like a folder of rules, or could not
   * read it. The name is the one the record was asked for by. The record is read through the seam once this gives null. With none given,
   * the base says by itself that it reads the record, or that it could not. Give it from the first draw.
   */
  recordWaits?: ((record: Pointer) => RecordWaits | null | undefined) | undefined;
  /** Step 2.14: the last thing in the rail, under Settings, like who is signed in. It stays at the rail's foot, on a phone too. */
  foot?: ((at: FootAt) => ReactNode) | undefined;
  /** The app's own parts, by name. For now what a Canvas draws. */
  surfaces?: Readonly<Record<string, MountSurface>> | undefined;
  /**
   * Step 1.47, Nate's pick on wx-draft: its draft surfaces, one for each shape its plug may draft, by the shape's name.
   * With each, the shape's parser. A draft that does not parse, or names a shape with none, is refused in words.
   */
  drafts?: DraftSurfaces | undefined;
  /** Its looks, beside the base's: a lookSet. None: the base's looks only. */
  looks?: readonly Theme[] | undefined;
  /** The lane's word for a job, one of row P8's doors from step 1.37, like rule. The draft surfaces read it. */
  noun?: string | undefined;
  /**
   * Step 2.12: the app's own server, for what a person keeps: Done, Later, the card put first, pins, notes, settings and the
   * tray. With it they follow the person to another device. With none, they stay on this one, as before 0.9.0. Leave it out for
   * someone who has not signed in.
   */
  kept?: KeptDoor | undefined;
  /** Where it keeps things for each person. The device's own storage, if none is given. */
  store?: KeyStore | undefined;
  /**
   * Step 1.49, Lines' door 8: where a person the mount has not seen starts, over the base's own. Lines gives
   * `{ mode: "system" }`, so light and dark follow the person's device until they pick one in Settings.
   */
  defaults?: Partial<Settings> | undefined;
  /**
   * The person's settings, when the page around the mount keeps them, as the lab's bench does. None: the mount keeps them
   * for each person on the device, row L1, and puts the look on the page.
   */
  settings?: { value: Settings; onChange: (next: Partial<Settings>) => void } | undefined;
  /**
   * Step 2.45: for an app whose pages from before WX keep light or dark of their own, in the browser's storage. Their key then says it for
   * both sides. WX reads it, a pick in Settings writes it, and it stays on this computer. Give `firstLookTag` the same one, for the first
   * paint. With `settings`, the page around the mount keeps the mode, and this is not read.
   */
  ownMode?: OwnMode | undefined;
  /**
   * A second set of records the seam serves, like the lab's worst-case data. Words not sent and threads being started
   * belong to records, so each set keeps its own, row S7a.
   */
  apart?: string | undefined;
  /**
   * Step 2.20: how a page outside the app is opened, like a commit a row leads to. With none given, the browser opens it in a new tab. An
   * app in a desktop window gives its own way, since the program around the page decides there. It gets https addresses, and the http
   * ones a run may link.
   */
  openOutside?: ((address: string) => void) | undefined;
  /** Who hears the mic. The browser's own, if none is given. Null: no mic. */
  recognizer?: Recognizer | null | undefined;
  /** For a check only: what to draw first inside each guarded region, like a part that throws. Row S14. */
  plant?: ((region: Region) => ReactNode) | undefined;
  /** The page's own bench, like the lab's: a bar above the shell, its own settings, a prototype's frame, and Find's first count. */
  bench?:
    | {
        bar?: ((at: BenchAt) => ReactNode) | undefined;
        settings?: ((at: BenchAt) => ReactNode) | undefined;
        frame?: ((parts: MountParts) => ReactNode) | undefined;
        findPer?: number | undefined;
      }
    | undefined;
};

/**
 * Step 1.32, row J10: with no agent plugged in, a stand-in for the router of step 2.6 takes only an ask that names an
 * action, and the box says so.
 */
const NO_PLUG = "No agent is plugged in. An ask that names an action still works.";
/** Step 2.22: and in an app that reads no ask by itself, so no ask works, the box says that. */
const NO_READER = "No agent is plugged in, so nothing here can answer an ask yet.";
/** Step 2.55: in the desktop window a person can turn the agent off. It is plugged in then, and not on. */
const turnedOff = (words: string) => words.replace("plugged in", "on");
/**
 * Step 1.81, row A1: whether the dock has no chat. The app left it out, or no agent is plugged in: no port at all, or one
 * that names its plug "none".
 */
export const chatOff = (chat: ChatWords | false | undefined, plug: Pick<AgentPort, "plug"> | undefined): boolean => chat === false || (plug?.plug ?? "none") === "none";
/**
 * Step 1.64, Lines' door 16: what the dock says to an ask it cannot read when no agent is plugged in. The base names no
 * action, since only the app knows its own. Before, it named the demo's: close, archive, and send a reminder about.
 */
export const NO_AGENT_WORDS = "No agent is plugged in, so only an ask that names one of this app's actions works.";
/**
 * Step 1.64: the app's own words for that, or the base's. Words that are only spaces are none. Step 2.22: `reads` is false in an app
 * with no reader of its own, where not even an ask that names an action works.
 */
export const noAgentWords = (given?: string, reads = true) => (given?.trim() ? given.trim() : reads ? NO_AGENT_WORDS : NO_READER);
/** Step 2.22: what the box says under it with no agent. In an app that reads no ask, the app's own words, or the base's. `off`: the person turned it off. */
export const noAgentNote = (given?: string, reads = true, off = false) => (off ? turnedOff(reads ? NO_PLUG : NO_READER) : reads ? NO_PLUG : noAgentWords(given, false));
const readNothing: Reader = () => null;
/** Step 2.49: no layer is open. One list, so nothing is drawn again for a new empty one. */
const NO_LAYERS: readonly string[] = [];
const layerDoor = (engine: Seam, asking: Asking): LayerDoor | null => (engine.layer ? async (of, layer, signal) => engine.layer?.(asking, { app: of.app, type: of.type, id: of.id }, layer, signal) : null);
/** Row A10: who gave an answer and what it used, for its line in the chat, when it came from a plan of the person's own. */
const signedBy = (t: { by?: string | undefined; used?: ChatLine["used"] | undefined }): Pick<ChatLine, "by" | "used"> => ({ ...(t.by ? { by: t.by } : {}), ...(t.used ? { used: t.used } : {}) });

/** Step 1.56: the kept chats an app with no chat shows. */
const NO_CHATS: KeptChat[] = [];

/** Step 1.52: what an empty Collection says when its app gives no words of its own. */
const EMPTY_LIST = "Nothing here yet.";
const layoutName = (id: LayoutId) => layouts.find((l) => l.id === id)?.name ?? id;
/** The top bar's crumb. Step 1.50: a place named as its app's section, like the lab's Orders, is said once, not twice. */
const crumbOf = (app: string, section: string | undefined, place: string): string[] => [app, ...(section ? [section] : []), place].filter((w, i, all) => w !== all[i - 1]);

/** Row S28: a new note's id, made when a note is started, never while drawing. */
const newNoteId = () => `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Row S7e: a new line's id, made where it is typed, so a retry never says it twice. */
const newLineId = () => `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
/** An id for one line of the chat, and for a chat a person keeps. */
/** Said when an ask went out and nothing came back. */
const ASK_LOST = "No answer came back, so it may not be done. Look before you ask again.";
const newChatLineId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const newChatId = () => `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Row S7e: the lines that name this person, or none yet. Outside the component, so both compilers leave it as written. */
const namedOf = (heard: Heard | null): Line[] => heard?.named ?? [];

/**
 * The threads being started, by draft id: what each is about. Step 1.28 kept them for the tab. Step 1.31 keeps them on
 * the device for each person, as their words are, so the rail's Words not sent opens one in a new tab too. A tab from
 * before step 1.31 still has its own, which join the device's.
 */
const TAB_THREAD_DRAFTS = "wx.thread-drafts";
const draftsIn = (store: KeyStore, key: string): Record<string, Ref[]> => {
  try {
    const v: unknown = JSON.parse(store.getItem(key) ?? "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, Ref[]> = {};
    for (const [id, records] of Object.entries(v)) {
      const ok = Ref.array().min(1).safeParse(records);
      if (ok.success) out[id] = ok.data;
    }
    return out;
  } catch {
    return {};
  }
};
type Kept2 = { local: KeyStore; tab: KeyStore; home: string };
const readThreadDrafts = (k: Kept2): Record<string, Ref[]> => ({ ...draftsIn(k.tab, TAB_THREAD_DRAFTS), ...draftsIn(k.local, k.home) });
/** The drafts with one taken out, once its thread is started. Outside the component: the compiler reads no computed key. */
const draftsWithout = (drafts: Record<string, Ref[]>, id: string): Record<string, Ref[]> => Object.fromEntries(Object.entries(drafts).filter(([k]) => k !== id));
/**
 * A new thread's name in the rail, by what it is about. Nate's answer on unsent-rail-words: "A new thread's row says what
 * it is about, like "A new thread, about The question from Nov 29". Two drafts read the same today."
 */
const newThreadName = (about: readonly Ref[]): string => {
  const names = about.map((r) => r.label);
  const last = names.pop();
  if (!last) return "A new thread";
  return `A new thread, about ${names.length ? `${names.join(", ")}${names.length > 1 ? "," : ""} and ${last}` : last}`;
};
function keepThreadDrafts(k: Kept2, drafts: Record<string, Ref[]>) {
  try {
    if (Object.keys(drafts).length) k.local.setItem(k.home, JSON.stringify(drafts));
    else k.local.removeItem(k.home);
    k.tab.removeItem(TAB_THREAD_DRAFTS);
  } catch {
    // A browser that refuses storage keeps them for the visit.
  }
}
/** Row S7e: whether a line's record is gone, so its channel is read only. */
const goneOf = (heard: Heard | null, l: Line): boolean => {
  const on = "record" in l.to ? l.to.record : null;
  return !!on && !!heard?.talk.find((t) => t.on.app === on.app && t.on.type === on.type && t.on.id === on.id)?.gone;
};

/**
 * Row S7e: the Channels place. Nate's pick: "a Channels place with the tree beside it". It is a Collection, so it is a
 * Collection place, told apart from Orders by what it is about.
 */
const CHANNELS: Pointer = { app: "wx", type: "place", id: "channels" };
/** The ask line's words for a draft that came back. Step 1.73: shown only while that draft is, since a person can leave it. */
const DRAFT_SHOWS = "The draft is on the stage.";
const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** Step 1.73: the place the app gives a shape's drafts, or null when it gives none. */
function draftHome(all: readonly MountPlace[], shape: string): { key: string; at: DraftPlace } | null {
  const p = all.find((x) => x.draft === shape);
  if (!p) return null;
  const at = placeOf(p);
  return { key: placeKey(at), at };
}
/** The talk about a record that is gone, if any was kept. */
const goneTalkOn = (heard: Heard | null, on: Pointer) => heard?.talk.find((t) => t.gone && t.on.app === on.app && t.on.type === on.type && t.on.id === on.id);
/** Step 2.20: the place that shows this list, by the list's pointer. */
const placeOfList = (all: readonly MountPlace[], on: Pointer): MountPlace | undefined => all.find((p) => p.layout === "collection" && !p.channels && !!p.list && floatKeyOf(p.list) === floatKeyOf(on));
/** The list a place shows: its own, or the first one the app gives. */
const listOf = (here: MountPlace | null, all: readonly MountPlace[]): MountPlace["list"] => here?.list ?? all.find((p) => p.list)?.list;
/** What the app calls the place its drafts of this shape live in. Out here, so both React compilers read it alike, row P6. */
const draftPlaceName = (all: readonly MountPlace[], shape: string): string => all.find((p) => p.draft === shape)?.name ?? "its place";
/** The drafts with one place's put in, or taken out. Outside the component: the compiler reads no computed key. */
const withDraft = (now: Readonly<Record<string, PlacedDraft>>, key: string, d: PlacedDraft | null): Record<string, PlacedDraft> =>
  d ? { ...now, [key]: d } : Object.fromEntries(Object.entries(now).filter(([k]) => k !== key));
/** Step 1.47: a Canvas place that opens a draft, by its pointer. */
const isDraftPlace = (p: Place) => p.layout === "canvas" && p.of?.app === "wx" && p.of.type === "draft";
const isChannels = (p: Place) => p.layout === "collection" && p.of?.app === CHANNELS.app && p.of.type === CHANNELS.type && p.of.id === CHANNELS.id;
/**
 * Row S27, Nate's note on Dec 5: "Find anything still finds Channels when someone types chat." The word is hidden, for
 * Find only. It is never on screen.
 */
// oxlint-disable-next-line wx/no-chat -- Find must find the Channels place by this word, and it is never shown.
const CHANNELS_ALSO = ["chat", "talk", "threads"];
/** When a kept chat was kept, as the Kept tab says a note's day and time. */
const keptWhen = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** Row S7e: a thread line's thread, as a pointer with its title. Outside the component, so both compilers leave it as written. */
const threadOfLine = (app: string, heard: Heard | null, l: Line): Ref | null => {
  if (!("thread" in l.to)) return null;
  const id = l.to.thread;
  const t = heard?.threads.find((x) => x.id === id);
  return t ? { app, type: "thread", id: t.id, label: t.title } : null;
};
const threadTitleOf = (app: string, heard: Heard | null, l: Line): string | null => threadOfLine(app, heard, l)?.label ?? null;
/** Row S7e: the records under it, from the app's list of every row. Outside the component, row P6. */
const recordsOf = (list: EntityView | null): Ref[] => (list?.sections[0]?.rows ?? []).flatMap((r) => recordOpened(r.opens) ?? []);
/** What a read of the record on the stage gave. Step 2.11: gone is the app's word. unread is a read that did not work. */
type RecordRead = EntityView | "gone" | "unread";
const notHere = (e: unknown): { view: "gone" | "unread"; says?: string | undefined } => (isGone(e) ? { view: "gone", says: goneSays(e) } : { view: "unread" });
/** The record a place shows, for a Record place only. Outside the component, row P6. */
const recordOfPlace = (p: Place): Pointer | null => (p.layout === "record" ? (p.of ?? null) : null);
/** Row S7e: a thread's float, and a new thread's, hold talk only. */
const talkOnly = (r: Ref) => r.type === "thread" || r.type === "new-thread";
/** Row S7e: which records have a channel. An app that names none has no channels on records. Outside the component, row P6. */
const hasChannel = (seam: MountSeam, p: Pointer): boolean => (seam.channels ? seam.channels(p) : false);

/**
 * One object for each pointer. An effect that reads a record runs once for it, whatever object the app gave, so places
 * written anew on each draw never read the record again and again.
 */
const pointers = new Map<string, Pointer>();
const oneOf = (p: Pointer | null | undefined): Pointer | null => {
  if (!p) return null;
  const key = `${p.app}/${p.type}/${p.id}`;
  const had = pointers.get(key);
  if (had) return had;
  const bare = { app: p.app, type: p.type, id: p.id };
  pointers.set(key, bare);
  return bare;
};

/**
 * Row S7e: the agent's answer to an ask in talk. Its words are what each record says, read from the app, so no model
 * writes them, row J10. The ask is read by the app's own reader only to tell talk from doing: the box takes talk only.
 */
const answerFrom =
  (seam: MountSeam, asking: PersonAsking, app: string, agentName: string) =>
  async (ask: Line, c: Channel): Promise<Sentence> => {
    const about = c.thread ? c.thread.about : [c.on];
    const seen = await Promise.all(about.map((ref) => seam.resolve(asking, ref).then((view) => ({ ref, view }), () => ({ ref, view: null }))));
    const words = ask.words === undefined ? "" : textOf(ask.words).replace(`@${agentName}`, "").trim();
    const read = seam.read ?? readNothing;
    const doing = read(words, { app, scope: [], selection: [...about], attachments: [] }) !== null;
    return agentAnswer(seen, doing);
  };

/**
 * Step 1.76, row S8: every change the Brief makes to its marks keeps, for each card marked Done, what it asked and when.
 * Outside the component, so both compilers leave it as written, row P6.
 */
const stampedBy = (setMarks: (change: (m: BriefMarks) => BriefMarks) => void, feed: Feed | null) => (change: (m: BriefMarks) => BriefMarks) =>
  setMarks((m) => (feed ? stamped(change(m), feed, new Date().toISOString()) : change(m)));

/** Row S27: the Brief's cards set aside for Later, as Find lists them. Outside the component, so both compilers leave it as written. */
/** Step 2.22: the card on the list that has this action's form for this thing, or null. */
const cardWithForm = (feed: Feed | null, m: BriefMarks, on: Ref, action: string): string | null =>
  feed?.cards.find((c) => c.section === "decide" && !m.done[c.id] && !m.later[c.id] && !!c.about[0] && floatKeyOf(c.about[0]) === floatKeyOf(on) && [c.call, c.waitsOn?.call, ...c.alternates].some((x) => x?.action.id === action))?.id ?? null;
/** Brings a card into view once its place is drawn, and after that place has put its own scroll back. */
const bringUp = (card: string) => requestAnimationFrame(() => requestAnimationFrame(() => (document.getElementById(`card-${card}`) ?? document.getElementById(ONE_CARD))?.scrollIntoView({ block: "start" })));
/**
 * Step 2.22: a card whose call asked first: the proposal it waits on, and what its place on the list says. Step 2.29: or a press on
 * a record's page, with no card. `on` and `action` are what was pressed, so the words of its form go once a yes has done it. Step
 * 2.20: or a press on ticked rows, and then `ticked` is what they open. Step 2.65: or a press on a whole group, and then `group` is that one.
 */
type WaitingCard = { card: string | null; proposal: string; says: Sentence; on?: Ref | undefined; action?: Action | undefined; ticked?: readonly Ref[] | undefined; group?: { is: Group; inputs: Inputs; goesOn: boolean } | undefined };
const waitWords = (p: Proposal): Sentence => around("It asks first: ", p.says, ". It waits for a yes.");
/** For many things at once it says how many. Their names are in the work, where the yes is. Planning's change C5. */
const waitManyWords = (n: Count): Sentence => `It asks first, for ${n === 1 ? "1 thing" : `${typeof n === "number" ? "" : "at least "}${wholeWords.format(typeof n === "number" ? n : n.atLeast)} things`}. Nothing is done until you say yes in the work.`;
/** What an act came back with, as the list keeps it: its run, so Undo can find it, and whether it has Undo. */
const actedOn = (a: Action, run: string, result: Result, says: Sentence): Acted => ({ run, result, says, undo: a.takeBack.way === "undo" });
/** Step 2.65: says in its list what a yes did to what was ticked there, or to a whole group. A list the person has left keeps no word of it. */
const doneInList = (rows: ListStore, w: WaitingCard, run: string, result: Result) => {
  const { on, action, group, ticked } = w;
  if (!on || !action || !(group || ticked)) return;
  const list = listOfGroup(on);
  if (rows.now().of !== floatKeyOf(list)) return rows.doneAway(list, ticked ?? result.changes.map((c) => c.record));
  if (group) rows.actedOnGroup(group.is, action, group.inputs, actedOn(action, run, result, result.says), group.goesOn);
  else rows.acted(ticked ?? [], actedOn(action, run, result, doneByYou(result.says)));
};
const wholeWords = new Intl.NumberFormat("en");
/** Step 2.20: the list a place shows, named as the place is. */
const listNamed = (at: Pointer | null, place: MountPlace | null): Ref => ({ ...(at ?? NO_LIST_AT), label: place?.name ?? "This list" });
const NO_LIST_AT: Pointer = { app: "wx", type: "list", id: "none" };
/** Whether what waits for a yes was pressed on this thing. */
const waitsOn = (w: WaitingCard | null, on: Pointer | null | undefined): boolean => !!w?.on && !!on && floatKeyOf(w.on) === floatKeyOf(on);
/** Whether the pane still holds what the card waits on, with no answer yet. */
const stillWaits = (w: WaitingCard | null, p: Proposal | null): WaitingCard | null => (w && p?.id === w.proposal && p.review.state === "waiting" ? w : null);
/** The marks as the page shows them: a card that waits for a yes is off the list, and nothing of that is kept. */
const withWaiting = (m: BriefMarks, w: WaitingCard | null): BriefMarks => (w && w.card !== null ? { ...m, done: { ...m.done, [w.card]: w.says }, first: m.first === w.card ? null : m.first } : m);
const doneAs = (card: string, says: Sentence) => (m: BriefMarks): BriefMarks => withWaiting(m, { card, proposal: "", says });
/** Step 2.65: a card whose call was taken back is a decision again. Its receipt goes, whatever the app's own line said. */
const withoutDone = (m: BriefMarks, card: string): BriefMarks => (m.done[card] === undefined ? m : { ...m, done: Object.fromEntries(Object.entries(m.done).filter(([id]) => id !== card)) });
const doneByYou = (says: Sentence): Sentence => around("Done by you. ", says);
const laterOf = (feed: Feed | null, marks: BriefMarks): Kept[] =>
  feed ? feed.cards.filter((c) => marks.later[c.id]).flatMap((c) => (c.about[0] ? [{ ref: c.about[0], where: "Later", line: textOf(c.title) }] : [])) : [];

type Asked = { text: string; outcome: Outcome | null };
const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });

/** The Brief, when an app names none of its own. Needs you is the base's: every app's decisions land there, row L4. */
const HOME: MountPlace = { id: "brief", name: "Needs you", layout: "brief", find: "Needs you, the Brief", back: "the Brief", rail: "home" };

/** A Record place: its record, or, when the app names none, a Record with nothing to read. Outside the component, row P6. */
const recordPlace = (of: Pointer | null | undefined): Place => (of ? { layout: "record", of } : { layout: "record" });
/** A place as the stage goes to it. */
// Step 1.47: a place that opens a draft has a pointer of its own, as Channels does, so it is never another Canvas place.
const placeOf = (p: MountPlace): Place => (p.channels ? { layout: "collection", of: CHANNELS } : p.draft ? { layout: p.layout, of: { app: "wx", type: "draft", id: p.draft } } : p.flow && p.layout === "flow" ? { layout: "flow", of: p.flow } : p.of ? { layout: p.layout, of: p.of } : { layout: p.layout });
/** Step 2.11: what the rail's line says for the project the page is in, when there are two or more. */
const lineHere = (project: ProjectNow | null): string | null => {
  const now = project && project.all.length > 1 ? project.all.find((p) => p.id === project.id) : undefined;
  return now ? lineOf(now) : null;
};
/** The name of the project a place is in, when that is not the one the page is in. Null for this one, or for an app with none. */
const otherProject = (at: string | undefined, project: ProjectNow | null): string | null =>
  at === undefined || !project || at === project.id ? null : (project.all.find((p) => p.id === at)?.name ?? "another project");
/** What the agent looks at, by name: the record's title, or the place's own words, or for the Brief the project's line. Row P6. */
const scopeOf = (layout: LayoutId, record: string | null, place: MountPlace | null, project: ProjectNow | null): string | null =>
  layout === "record" ? record : (place?.scope ?? (place?.waits ? place.name : null) ?? (layout === "brief" ? lineHere(project) : null));
/** The app's places in one project: those that name it, and those that name none. An app with no projects has them all. Step 2.11. */
const placesIn = (all: readonly MountPlace[], project: string | undefined): readonly MountPlace[] =>
  project !== undefined && all.some((p) => p.project !== undefined && p.project !== project) ? all.filter((p) => p.project === undefined || p.project === project) : all;
/**
 * Step 2.20: each list after the first is a place of its own, named by the list it shows. Two Collection places had one address, so the
 * second showed the first one's rows. The first keeps the plain address it has always had.
 */
const named = new WeakMap<readonly MountPlace[], readonly MountPlace[]>();
const listsNamed = (all: readonly MountPlace[]): readonly MountPlace[] => {
  const had = named.get(all);
  if (had) return had;
  const lists = all.filter((p) => p.layout === "collection" && !p.channels && p.list);
  const next = lists.length < 2 ? all : all.map((p) => (!p.of && p.list && lists.indexOf(p) > 0 ? { ...p, of: p.list } : p));
  named.set(all, next);
  return next;
};
/** A place with no name of its own: its layout, and what its list is set to. Outside the component, row P6. */
const bareOf = (p: Place): Place => (p.set ? { layout: p.layout, set: p.set } : { layout: p.layout });
/** Step 2.51: an address of a Flow the app does not name goes to its first, and to home when it has none. Outside the component, row P6. */
const firstFlow = (all: readonly MountPlace[]): Place => {
  const first = all.find((p) => p.layout === "flow" && p.flow);
  return first ? placeOf(first) : { layout: "brief" };
};
/** Step 2.65: where a tab opens whose address names no place: the one the app says, when it is here, or the Brief. Outside the component, row P6. */
const firstPlace = (all: readonly MountPlace[], id: string | undefined): Place => {
  const named = id === undefined ? undefined : all.find((p) => p.id === id);
  return named ? placeOf(named) : { layout: "brief" };
};
/** Whether one of the app's places is the place with this key. Outside the component, row P6. */
const isAt = (m: MountPlace, key: string) => placeKey(placeOf(m)) === key;
/** Whether one of the app's places stands for a layout it shares, when the app did not name the place on screen. */
const standsFor = (m: MountPlace, layout: LayoutId) => m.layout === layout && m.layout !== "record" && !m.channels && !m.draft;
/**
 * Step 1.58, Lines' door 18: a Canvas place the app named by its own pointer. It keeps that pointer, as a draft place
 * does, so a second Canvas place is never taken for the first. Step 2.20: so does a second list. Outside the component, row P6.
 */
const isNamedPlace = (all: readonly MountPlace[], p: Place) => (p.layout === "canvas" || p.layout === "collection" || p.layout === "flow") && !!p.of && all.some((m) => m.layout === p.layout && !m.draft && !m.channels && isAt(m, placeKey(p)));
/** Step 1.58, Lines' door 20: the app's place a placeRef names, by its id. Outside the component, row P6. */
const placeNamed = (all: readonly MountPlace[], r: Ref) => all.find((m) => m.id === r.id) ?? null;

/**
 * Where a place on screen is in the app's places: the one with its key, or the first of its layout. A record or a
 * Channels place the app did not name is none, -1. The mount reads the place by this number from the places as given,
 * so what it reads is the app's as given. A place found by a call would read, to both React compilers, as one that
 * changes, and they would keep everything read from it in different ways, row P6. Outside the component.
 */
const placeIndex = (all: readonly MountPlace[], key: string, layout: LayoutId, own: boolean): number => {
  const exact = all.findIndex((m) => isAt(m, key));
  if (exact >= 0 || own) return exact;
  // Step 1.58, door 18: a bare layout is the place of that layout the app did not name, then the first of it.
  const bare = all.findIndex((m) => standsFor(m, layout) && !m.of);
  return bare >= 0 ? bare : all.findIndex((m) => standsFor(m, layout));
};
/** Step 2.14: Channels and a page of Settings are never another place of their layout. Outside the component, row P6. */
const isItsOwn = (p: Place) => isChannels(p) || pageOf(p) !== null;
/** An app that gives no pages has no address for one, so it opens at home. */
const pageOrHome = (pages: readonly SettingsPage[] | undefined, p: Place): Place => (pages ? p : { layout: "brief" });
/** What the place on the stage is called: a page's name, or Settings for one that is not open to this person. */
const pageName = (id: string | null, page: SettingsPage | null): string | null => (id === null ? null : (page?.name ?? "Settings"));
/** The one line over a place, and its words while it waits, when no page of Settings covers it. */
const waitsAt = (place: MountPlace | null): PlaceWaits | null => place?.waits ?? null;
/**
 * Step 2.17: what the app says in place of the record on the stage, while it reads what that record is in. It takes the record's
 * key, and finds the pointer that oneOf kept: given the pointer itself, the two React compilers part ways, row P6.
 */
const waitsOnRecord = (layout: LayoutId, key: string, ask: AppMountProps["recordWaits"]): RecordWaits | null => {
  const of = layout === "record" ? pointers.get(key) : undefined;
  return of && ask ? (ask(of) ?? null) : null;
};
/** A record's name on its page: its title, or while it waits the name it was asked for by. */
const recordName = (waits: RecordWaits | null, view: EntityView | null): string | null => waits?.name ?? view?.title ?? null;
/** Where the rail lists a place: home is Needs you, current is with Current work. */
const railOf = (p: MountPlace) => p.rail ?? (p.layout === "brief" ? "home" : "places");
/**
 * Row S1, Nate's pick on Dec 5: the app's own places get a group of their own, above Pinned. Current work lists the app's
 * runs. Each is current while the stage shows it. Outside the component, row P6.
 */
const railItems = (all: readonly MountPlace[], where: "places" | "current", at: string, normal: (p: Place) => Place, goTo: (p: MountPlace) => void): RailItem[] =>
  all.filter((p) => railOf(p) === where).map((p) => ({ id: p.id, label: p.name, glyph: where === "current" ? "▸" : "•", current: at === placeKey(normal(placeOf(p))), onSelect: () => goTo(p), ...(p.layout === "flow" ? { near: flowPart.get } : {}) }));

/**
 * Puts a person's settings on the page, when the mount keeps them. A page that keeps them puts them there itself. Step
 * 1.49: the mode is the one shown, so a person who follows the system gets the device's light or dark.
 */
const FIRST_LOOK = "wx.look";
function applyToPage(s: Settings, systemDark: boolean) {
  const html = document.documentElement;
  html.dataset["look"] = s.look;
  html.dataset["mode"] = modeShown(s.mode, systemDark);
  html.dataset["spacing"] = s.spacing;
}

/**
 * A person's settings: the page's, when it keeps them, or kept by the mount for each person on the device, row L1, and
 * put on the page. A hook of its own: in the mount's one large part, the two React compilers kept these in different ways.
 */
function useSettings(kept: AppMountProps["settings"], local: AppStore, looks: readonly Theme[], user: string, fallback: Settings, follow: Follow | undefined, ownMode: OwnModeStore | null) {
  // Step 2.12: a change made in another tab, or on another device, shows here too.
  const [thing] = useState(() => {
    const plain = settingsStore(local, looks.map((l) => l.id), fallback);
    const own = ownMode && withOwnMode(plain, ownMode);
    const s = own ?? plain;
    return { key: settingsKey(user), also: ownMode?.key, read: () => s.read(user), write: (v: Settings) => s.write(user, v), follow, keepMode: () => own?.keep(user) };
  });
  const [own, setOwn] = useKept(local, thing);
  const settings = kept ? kept.value : own;
  const change = (next: Partial<Settings>) => (kept ? kept.onChange(next) : setOwn((now) => ({ ...now, ...next })));
  const ownLook = kept ? null : settings;
  const systemDark = useSystemDark();
  useEffect(() => {
    if (ownLook) applyToPage(ownLook, systemDark);
  }, [ownLook, systemDark]);
  // Step 2.24: for the script in the page's head, which puts it on the next page before anything is drawn. first-look.js.
  const { look, mode, spacing } = settings;
  // Step 2.45: what an older page kept is kept here too, so the last pick stays on the day those pages go.
  useEffect(() => {
    try {
      thing.keepMode();
    } catch {
      // No room on the device. The app's own key still says it.
    }
  }, [thing, mode]);
  useEffect(() => {
    try {
      local.setItem(FIRST_LOOK, JSON.stringify({ look, mode, spacing }));
    } catch {
      // No room on the device. The next page puts its look on once it is drawn, as before.
    }
  }, [local, look, mode, spacing]);
  return { settings, change };
}

/**
 * Settings' values reach the rail's panel through a context, and its element is made once, here. Made in the mount's
 * one large part, the two React compilers kept the element, and the rail's suggested list, in different ways.
 */
type SettingsValues = {
  settings: Settings;
  change: (next: Partial<Settings>) => void;
  looks: readonly Theme[];
  more: ((at: BenchAt) => ReactNode) | undefined;
  at: BenchAt;
  /** Step 2.14: Settings' own pages, the one on the stage, and the way to one. */
  pages: readonly SettingsPage[] | undefined;
  page: string | null;
  openPage: (id: string) => void;
  app: string;
  twoWays: boolean;
  foot: ((at: FootAt) => ReactNode) | undefined;
};
const SettingsValuesContext = createContext<SettingsValues | null>(null);
function SettingsHere() {
  const p = use(SettingsValuesContext);
  // Row A8, step 1.72: a browser that cannot hear is offered no key to talk, as the keys page lists none.
  const { supported } = useSpeech();
  // The window has the key to talk, for the whole computer. An app with a recognizer of its own has it for the mic button only.
  const [host] = useState(() => hostHere());
  const late = useLate(laterPart);
  if (!p) return null;
  const more = (
    <>
      {p.pages?.length ? <PageRows pages={p.pages} app={p.app} at={p.page} open={p.openPage} /> : null}
      {p.more ? p.more(p.at) : null}
    </>
  );
  // Step 2.65: a person's own settings come after the page's start. The app's own, and its pages, are here either way.
  if (!late.part)
    return (
      <div data-settings="" className="grid gap-5">
        <LateWords late={late} coming="Reading your settings." failed="Your settings could not be shown. A piece of the page did not load." still="Your settings still could not be shown. A reload gets a fresh page." />
        {more}
      </div>
    );
  return <late.part.SettingsPanel hears={supported} inWindow={host !== null} settings={p.settings} onChange={p.change} looks={p.looks} more={more} twoWays={p.twoWays} />;
}
/** Step 2.14: the rail's foot, from the app. On a phone, a way to a page closes the rail, which is over it. */
function FootHere() {
  const p = use(SettingsValuesContext);
  if (!p?.foot) return null;
  const openPage = (id: string) => {
    leaveRail();
    p.openPage(id);
  };
  return p.foot({ openPage, openSettings: showSettings, settings: { value: p.settings, onChange: p.change } });
}
const footHere = <FootHere />;
const settingsHere = <SettingsHere />;

/** Step 1.24: Channels' four filters, in the filter icon's menu. A part of its own, outside the mount. */
const talkFilterOptions = talkFilters.map((f) => ({ id: f.id, name: f.words }));
function TalkFilterChoice({ value, onChange }: { value: TalkFilter; onChange: (f: TalkFilter) => void }) {
  return <SettingsChoice label="Show" value={value} options={talkFilterOptions} onChange={onChange} />;
}

/** Step 1.25, row F9: the Brief's filter and sort, in the filter icon's menu. A part of its own, outside the mount. */
function BriefFilterHere({ value, onChange, feed, lines }: { value: BriefFilter; onChange: (f: BriefFilter) => void; feed: Feed | null; lines: readonly Line[] }) {
  const cards = feed?.cards ?? [];
  return <BriefFilterChoice value={value} onChange={onChange} types={briefTypes(cards, lines)} dated={briefDated(cards, lines)} />;
}

/** Step 2.24: whether a place is in a project the person has now, or in an app with none. */
const inTheirs = (project: ProjectNow | null) => (p: Visited): boolean => p.project === undefined || !!project?.all.some((x) => x.id === p.project);
/** Step 2.24: a run's second line in a list: what it works on, and when the app last heard from it, kept true. */
function RunLine({ line, heard }: { line?: string | undefined; heard?: string | undefined }) {
  const now = useNow();
  if (!line && !heard) return null;
  return (
    <p data-run-line="" className="m-0 flex flex-wrap gap-x-3 text-sm text-text-2">
      {line ? <span className="min-w-0 wrap-anywhere">{line}</span> : null}
      {heard ? <span data-run-heard="">{`Heard from ${agoWords(heard, now, "a moment ago")}`}</span> : null}
    </p>
  );
}

/** The bench's bar, drawn in a part of its own, so its element is made here and not in the mount's large part. */
function BenchBar({ draw, at }: { draw: (at: BenchAt) => ReactNode; at: BenchAt }) {
  return draw(at);
}

/**
 * The rail, drawn in a part of its own: its suggested list and its current work are made here, not in the mount's large
 * part, where the two React compilers kept them, and much around them, in different ways, row P6.
 */
type MountRailProps = {
  app: MountApp;
  /** Step 2.11: the project the page is in, and the way to another. */
  project: ProjectNow | null;
  /** Step 2.12: something they kept is not on the app's server yet. Undefined: the app gives no door. */
  late: boolean | undefined;
  needsYou: RailItem;
  places: RailItem[];
  pinned: RailItem[];
  used: readonly UsageEvent[];
  today: string;
  inReach: readonly Pointer[];
  open: (r: Ref) => void;
  current: RailItem[];
  floats: Floats;
  phone: boolean;
  threadDrafts: Readonly<Record<string, Ref[]>>;
  /** Step 1.73, door 15: drafts that wait in a place not on screen. */
  waitingDrafts: readonly RailItem[];
  formHere: (on: Ref, action: string) => boolean;
  openForm: (on: Ref, action: string) => void;
  /** Step 2.14: Settings' own row, and whether the app draws a foot. */
  settingsRow: { count: number; current: boolean };
  footed: boolean;
};
function MountRail(p: MountRailProps) {
  return (
    <Rail
      app={{ name: p.app.name, scope: p.app.scope, mark: p.app.mark }}
      project={p.project}
      late={p.late}
      needsYou={p.needsYou}
      places={p.places}
      pinned={p.pinned}
      // Step 1.23: Settings, in the rail. A person's own, from the shell. Then the page's bench, which an app has none of.
      // The bench and Settings read and write the same values, so a change in one shows in the other.
      settings={settingsHere}
      settingsRow={p.settingsRow}
      foot={p.footed ? footHere : undefined}
      // Row S10: ranked from this person's own usage, with no model.
      suggested={rankSuggested(p.used, p.today, { inReach: p.inReach }).map((s) => ({ id: `suggested-${s.target.id}`, label: s.target.label, glyph: "+", why: s.why, onSelect: () => p.open(s.target) }))}
      // This week's runs, and the app's other places of current work. Row S23: the open floats, then Clear all floats,
      // or Bring them back right after. A phone says sheets.
      current={[...p.current, ...floatsInRail(p.floats, p.phone)]}
      // Step 1.31, Nate's answer on unsent-new-tab: Words not sent, under Current work, only while words wait in a place
      // that is closed. His answer on unsent-rail-words: "A new thread's row says what it is about".
      // Step 1.73, door 15: a draft stays in its place, so one that waits in another place is a row here too.
      // Step 2.22: and a form's words, by what it does and to what. A press goes to where the form is.
      unsent={(waiting) => [...p.waitingDrafts, ...formsInRail(waiting, p.formHere, p.openForm), ...unsentInRail(waiting, p.floats, (r) => (r.type === "new-thread" ? newThreadName(p.threadDrafts[r.id] ?? []) : r.label))]}
    />
  );
}

/** What the tray holds after a press here. What was put in or taken out is what this person saw. The rest is what the device holds. */
const trayAfter = (now: Ref[], saw: readonly Ref[], next: readonly Ref[]): Ref[] => {
  const same = (a: Ref) => (b: Ref) => a.app === b.app && a.type === b.type && a.id === b.id;
  const out = saw.filter((r) => !next.some(same(r)));
  const put = next.filter((r) => !saw.some(same(r)) && !now.some(same(r)));
  return out.length || put.length ? [...now.filter((r) => !out.some(same(r))), ...put] : now;
};

/** The glance before its figures are read. */
const NO_FIGURES: Glance[] = [];

/**
 * A prototype's frame, drawn in a part of its own. Called in the mount's large part, the call would read, to both React
 * compilers, as a change to every part of the shell, and they would keep those parts in different ways, row P6.
 */
function BenchFrame({ draw, regions, figures, onOpen }: { draw: (parts: MountParts) => ReactNode; regions: ShellProps; figures: Glance[]; onOpen: (r: Ref, from?: DOMRect) => void }) {
  return draw({ regions, glance: { figures, onOpen } });
}

/** What a person does to go somewhere else on the page. A drag of the scroll bar starts with a press. */
const THEIRS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

/**
 * Puts a page back where it was, and once more when its fonts have come. Step 1.101, row S20, measured on Dec 23: after a
 * reload the page is put back in the spare font. On a phone the real one changed the lines above by a pixel, and the browser
 * moved the scroll with them. Each reload kept that, so the page crept. A person who moves first stays where they went. Gives
 * back what stops the waiting.
 */
function putBack(el: HTMLElement, to: number): () => void {
  el.scrollTop = to;
  let over = false;
  const stop = () => {
    over = true;
    for (const t of THEIRS) window.removeEventListener(t, stop, true);
  };
  for (const t of THEIRS) window.addEventListener(t, stop, { capture: true, passive: true });
  // One frame on, so the fonts that this draw asks for are on their way, and `ready` waits for them too.
  requestAnimationFrame(() =>
    document.fonts.ready.then(() => {
      if (!over && el.isConnected) el.scrollTop = to;
      stop();
    }),
  );
  return stop;
}

/**
 * The app's mount. It reads app, me, seam, plug, agent, chat, and store once, as it mounts: another person, or another
 * engine, is a new mount, with a new key, as the lab gives each person a fresh view.
 */
export function AppMount(props: AppMountProps) {
  const [recognizer] = useState(() => {
    const host = hostHere();
    return props.recognizer === undefined ? (host ? windowRecognizer(host) : browserRecognizer("en-US")) : props.recognizer;
  });
  const [device] = useState<KeyStore>(() => props.store ?? window.localStorage);
  // Step 2.11: another project is a new mount too, so nothing of one is ever on screen in the next.
  const project = useProject(props.projects, device, props.app.id, props.me.id, !!props.seam.rows, !!props.pages);
  return (
    <SpeechProvider recognizer={recognizer}>
      {/* Step 2.20: in a desktop window, the program around the page may open a page outside its own way. */}
      <OutsideDoor value={props.openOutside ?? null}>
        <Mount key={project?.id ?? ""} {...props} places={listsNamed(placesIn(props.places, project?.id))} store={device} project={project} />
      </OutsideDoor>
    </SpeechProvider>
  );
}

function Mount({ projects, project, app: appGiven, me, people, seam, plug, agent: agentName = "Agent", chat: chatGiven, noAgent, places: given, opensAt, pages, recordWaits, foot, surfaces, drafts: draftSurfaces, defaults, looks = baseLooks, store, settings: kept, ownMode, kept: door, apart, plant, bench }: AppMountProps & { project: ProjectNow | null }) {
  // The bench's parts, each read from the props as it is.
  const bar = bench?.bar;
  const benchSettings = bench?.settings;
  const frame = bench?.frame;
  const findPer = bench?.findPer ?? 5;
  // Who acts: the person using it, and the agent for them. Each is read once, as the mount mounts.
  const [app] = useState(() => appGiven);
  const [person] = useState<Person>(() => me);
  // Step 2.11: the agent names who it acts for by their id too, since two people can share a name.
  const [agent] = useState(() => ({ kind: "agent" as const, name: agentName, actingFor: me.name, actingForId: me.id }));
  // Step 2.11, row A2: who is asking, and in which project. It goes first in every call on the seam.
  const [asking] = useState<PersonAsking>(() => (project ? { who: me, project: project.id } : { who: me }));
  // Step 1.56, Lines' door 17: an app with no chat, or with its own words for it. Step 1.81, row A1: "With no plug, the chat
  // is off and the dock says so in words." So the chat is off too when nothing is plugged in to answer in it.
  // Release 0.11.0, row A10: in the desktop window a plan of the person's own may answer, so there the chat comes and goes with who does.
  const [host] = useState(() => hostHere());
  const [neverChat] = useState(() => chatGiven === false || (!host && chatOff(chatGiven, plug)));
  const [chatWords] = useState(() => (chatGiven ? chatGiven : undefined));
  const user = person.id;
  // Step 1.45, row L1: what it keeps names the app, wx.<app>.<what>.<person>. A value under an old key moves by itself.
  const [local] = useState<AppStore>(() => appStore(store ?? window.localStorage, app.id));
  // Step 2.11: what belongs to one project is kept under it: pins, marks, notes, chats, drafts, words not sent, and usage.
  // The person's settings, and how wide and how open things are on this device, are the same in every project.
  const [mine] = useState<AppStore>(() => projectStore(local, project?.id, joinsBefore(projects, project?.id)));
  // What it keeps for the tab only, row S20: places as they were left, and a chat a reload dropped. Those keys stay as they
  // were. A tab holds one page, so one app, and its keys go when the tab does.
  const [tab] = useState<KeyStore>(() => {
    const t = tabStore(window.sessionStorage, project?.id, joinsBefore(projects, project?.id));
    tabJoins(t, door?.was, user);
    return t;
  });
  // The person's settings: the page's, when it keeps them, or kept here for each person on the device, row L1.
  // Step 1.49, Lines' door 8: where a person not seen yet starts, the app's own defaults over the base's.
  const [fallback] = useState<Settings>(() => ({ ...defaultSettings, ...defaults }));
  // Step 2.45: the older pages write to the browser's own storage, wherever the app has the mount keep things.
  const [ownModeHere] = useState<OwnModeStore | null>(() => (ownMode && !kept ? ownModeStore(window.localStorage, ownMode, fallback.mode) : null));
  // Step 2.12, rows S7a, S8, S25 and S28: with the app's door, what this person keeps goes to its server too, and comes back.
  const { keep: following, late } = useKeptHere(door, project, () => ({
    asking,
    me: person,
    local,
    mine,
    apart,
    settings: kept ? null : { ids: looks.map((l) => l.id), fallback, own: ownModeHere },
    project,
  }));
  const { settings, change } = useSettings(kept, local, looks, user, fallback, followOf(following, "settings"), ownModeHere);
  // Step 2.23: a chat that was open in the side pane is there again after a reload, so its pane is too.
  // Step 2.24: so is the pane by itself, on the tab and the run it was on. One the person had closed stays closed. On a phone an open
  // chat is the whole screen, so the pane stays away from it.
  const [tabHere] = useState(() => hereStore(tab));
  const [leftHere] = useState(() => backAt(tabHere.read(user), addressNow()));
  const [pane, setPane] = useState(() => {
    const was = neverChat ? null : chatTabStore(tab).read(user);
    if (phoneNow()) return !!leftHere?.pane && !was?.open;
    // A chat that is open at the side needs its pane. Only a reload of this very page knows better: the person had closed it.
    return !!leftHere?.pane || (!leftHere?.at && !!was?.open && was.size === "side");
  });
  const [paneWas, setPaneWas] = useState(false);
  // Step 1.24: which of Channels' filters is on, for the visit, so its strip and the filter icon's menu agree.
  const [talkFilter, setTalkFilter] = useState<TalkFilter>("all");
  // Step 1.25, row F9: the Brief's filter and sort, for the visit, as Later and Done are. Planning's lean, asked as
  // filter-kept.
  const [briefFilter, setBriefFilter] = useState<BriefFilter>(noBriefFilter);
  // Which of the side pane's tabs is open, Work or Kept. An ask sets it to Work, row S15.
  const [paneTab, setPaneTab] = useState<PaneTab>(leftHere?.tab ?? "work");
  // Row S26: while traded, the place at the side, open or tucked to a strip that names it.
  const [sideOpen, setSideOpen] = useState(true);
  // Row S26, Nate's pick: "A button that remembers." Where the work opens, kept for this person on this device. Row A1:
  // a new person starts with the work at the side.
  const [tradeKept] = useState(() => tradeStore(local));
  const [middle, setMiddle] = useState(() => tradeKept.read(user));
  const phone = usePhone();
  // Step 1.72, row A8: the key this person holds to talk. A phone has none, nor a browser that cannot hear.
  // Release 0.11.0: in the desktop window one key for the whole computer does it, pressed and not held. The window hears it.
  const speech = useSpeech();
  const micKey = phone || !speech.supported || host ? "none" : settings.mic;
  const [widthsKept] = useState(() => widthsStore(local));
  const [widths, setWidths] = useState<Widths | null>(() => widthsKept.read(user));
  // Row S19: this person's rail, open or hidden, kept on this device. Open until they hide it.
  const [railKept] = useState(() => railStore(local));
  const [railOpen, setRailOpen] = useState(() => railKept.read(user));
  // Row S4, Dec 5: this person's glance, open or folded, kept on this device. Folded until they open it.
  const [glanceKept] = useState(() => glanceStore(local));
  const [glanceOpen, setGlanceOpen] = useState(() => glanceKept.read(user));
  const [glanceRooms] = useState(() => roomsStore(local, user));
  // Row S7a: what this person pinned to the rail, kept on this device. A float is kept open, which is another thing.
  const [pinsKept] = useState(() => {
    const s = pinsStore(mine);
    return { key: pinsKey(user), read: () => s.read(user), write: (v: Ref[]) => s.write(user, v), follow: followOf(following, "pins") };
  });
  const [pins, setPins] = useKept(mine, pinsKept);
  const sameThing = (a: Pointer, b: Pointer) => a.app === b.app && a.type === b.type && a.id === b.id;
  const rail = {
    has: (r: Ref) => pins.some((p) => sameThing(p, r)),
    toggle: (r: Ref) => {
      // Which way it goes is what this person saw when they pressed. Step 1.71: the rest is what the device holds.
      const had = pins.some((p) => sameThing(p, r));
      setPins((now) => (had ? now.filter((p) => !sameThing(p, r)) : now.some((p) => sameThing(p, r)) ? now : [...now, r]));
    },
  };
  // The app's places. The Brief is the base's home, so an app that names none still has Needs you.
  const home = given.find((p) => p.layout === "brief") ?? HOME;
  const firstRecord = oneOf(given.find((p) => p.layout === "record" && p.of)?.of);
  const ownRecords = given.flatMap((p) => (p.layout === "record" ? (oneOf(p.of) ?? []) : []));
  // Step 1.7. The Brief runs on the app's seam, so a verb acts through the seam. Row A2.
  // Step 2.53: an app that has `open` is asked once for all that a page asks for at once.
  const [engine] = useState(() => oneRead(seam));
  const [hosted] = useState(() => {
    const how = { read: engine.read ?? readNothing, unread: noAgentWords(noAgent, !!engine.read) };
    const own = plug ?? seamPort(engine, how.read, { plug: "none", unread: how.unread });
    const inWindow = host ? hostPort(engine, own, host, { read: how.read, unread: turnedOff(how.unread), shows: (ask) => showsOf(ask, engine) }) : null;
    return { inWindow, port: portIn(inWindow ?? own, project?.id) };
  });
  const { port, inWindow } = hosted;
  // Who answers here now. Null in a browser, and where the person left the app's own agent on.
  const who = useSyncExternalStore(port.watch, () => inWindow?.who() ?? null);
  const plan = planOf(who);
  const noAgentHere = !plan && (port.plug === "none" || who === "nobody");
  const noChat = neverChat || noAgentHere;
  /** Step 2.50: nothing can answer an ask: no agent, and no reader of the app's own. Each door to an ask says so when pressed. */
  const nobody = noAgentHere && !engine.read;
  const work = useWork(engine, asking, port, leftHere ?? undefined);
  // Step 1.71, row S8: the Brief's marks, kept on the device for each person, so a reload keeps Done, Later, and first.
  const [marksKept] = useState(() => {
    const s = marksStore(mine);
    const key = marksKey(user, apart);
    return { key, read: () => s.read(key), write: (v: BriefMarks) => s.write(key, v), follow: followOf(following, "marks") };
  });
  const [marksNow, setMarks] = useKept(mine, marksKept);
  // Step 2.22: a card whose call asked first waits for a yes in the work. It is off the list while it waits, and nothing of that is
  // kept: a no, other work in the pane, or a reload brings it back, since nothing was done. It was kept as done, with a tick.
  const [waitsForYes, setWaitsForYes] = useState<WaitingCard | null>(null);
  const waitingCard = stillWaits(waitsForYes, work.proposal);
  const marks = withWaiting(marksNow, waitingCard);
  // Step 2.13: the feed and the glance's figures, read again when the app says they changed. Step 1.93: a feed that fails whole says
  // so, and a press reads it again.
  // Step 2.20: the list a Collection shows, read a page at a time when the app gives one, and what of it is ticked.
  const [rows] = useState(() => listStore(engine, asking));
  // Step 2.51: the Flow the stage shows, held the same way.
  const [flows] = useState(() => flowStore(engine, asking));
  const live = useStaysCurrent(engine, asking, marksKept, setMarks, rows, flows);
  // Step 2.56: what draws a Flow comes later. In an app that has one it is asked for once the page has its first answer and is at rest.
  const hasFlow = !!engine.flow && given.some((p) => p.layout === "flow");
  useFlowSoon(hasFlow && (!!live.feed || live.feedFailed));
  // Step 1.101, row J3: a card unfiled with nothing to take back is a decision, everywhere the feed is read.
  const feed = live.feed ? unfiledAsDecisions(live.feed.feed, marks.unfiled) : null;
  // Step 1.18, row S7e: channels. The app keeps the talk. A line that names this person joins Needs you, row L4.
  // Row S7e: the agent answers in a channel or a thread when a person asks it there, for that person. With no agent, no one does.
  const talk = useTalk(engine, asking, { newId: newLineId, where: "web", agent: { actor: agent, answer: noAgentHere ? null : answerFrom(engine, asking, app.id, agent.name) }, marks: marksKept.read });
  const heardNow = talk.said;
  useEffect(() => {
    if (heardNow) setMarks((now) => settledByTalk(now, namedOf(heardNow.heard), heardNow.askedWith));
  }, [heardNow, setMarks]);
  const decisions = (feed ? briefCount(feed, marks) : 0) + namedCount(namedOf(talk.heard), marks);
  // Row S7e: who a thread may have in it. Without the app's people, only this person.
  const threadPeople = people ? [...people] : [person];
  // Step 2.63: with nobody to pick, a thread could never start, so it is not offered.
  const anyoneElse = threadPeople.some((p) => p.id !== person.id);

  // The dock. Row A15: everything the agent is looking at shows as a chip, and taking a chip away takes it out of the next ask.
  // What a person picked for the agent. The scope chip is the place's, read below with the place.
  // Step 2.12: they are kept, on this device and with the app's door on its server, so a reload keeps the tray as it was.
  const [trayKept] = useState(() => {
    const s = trayStore(mine);
    return { key: trayKey(user), read: () => s.read(user), write: (v: Ref[]) => s.write(user, v), follow: followOf(following, "tray") };
  });
  const [picked, setPicked] = useKept(mine, trayKept);
  const [attached, setAttached] = useState<Context["attachments"]>([]);
  const context: Context = { app: app.id, scope: [], selection: picked, attachments: attached };
  // Step 1.28, row S7a, Nate's answer on unsent-cross: words not sent come back after a reload, before anything draws, so
  // a box that opens starts with them. They are this person's, and, step 1.31, the box's words are kept as a float's are.
  const unsentHome = `wx.unsent.${user}${apart ? `.${apart}` : ""}`;
  const [askText, setAskTextNow] = useState(() => {
    keepUnsentAt(mine, unsentHome);
    return unsentOf(ASK_WORDS);
  });
  // Step 1.31: with the rail's Words not sent, a second tab is a common way to work. When another tab keeps or sends
  // words, this one reads them again, so neither tab writes over the other's.
  useEffect(() => {
    const on = (e: StorageEvent) => keptElsewhere(mine.own(e.key));
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [mine]);
  const setAskText = (words: string) => {
    setAskTextNow(words);
    keepUnsent(ASK_WORDS, words);
  };
  const [asked, setAsked] = useState<Asked | null>(null);
  // Step 1.32: every ask goes through the dock's agent port, and so does a yes or a no on what it proposed. With no plug,
  // the seam's own reader takes an ask that names an action, and nothing else, row J10.
  // Step 2.23: without the words of an answer that is still being written, so those draw their own part again, and not the page.
  const [statusNow] = useState(() => steadyStatus(port));
  const portStatus = useSyncExternalStore(port.watch, statusNow);
  const [arrives] = useState(() => liveWords(port));
  // Step 1.34: the asks that are with the agent, so the line offers Stop only while one is. Step 2.23: kept in the tab with the
  // words that came, so after a reload each is picked up, or says that it was cut off.
  const [keeper] = useState(() => askKeeper(port, tab, user));
  const [left] = useState(() => asksStore(tab).read(user));
  const [pending, setPending] = useState<readonly Pending[]>(left);
  const [toPickUp, setToPickUp] = useState<readonly Pending[]>(left);
  useEffect(() => keeper.start(), [keeper]);
  useEffect(() => keeper.set(pending), [keeper, pending]);
  const answering = pending.find((p) => p.turn === portStatus?.turn);
  // The talk of what is fired while a saved chat is the one at hand: nothing fired from the dock is written into that.
  const [fireTalk] = useState(newTalkId);
  // What the last answer on the person's own plan used, for the work pane.
  const [planUsed, setPlanUsed] = useState<string | null>(null);
  // Step 2.46: whether the last ask came back in words alone, whole, for the work pane.
  const [onlyAnswered, setOnlyAnswered] = useState(false);
  // Row A1: an agent that answers in words, and does nothing, answers in one line at the dock.
  const [said, setSaid] = useState<string | null>(null);
  // Step 2.23: an answer to a fired ask that does not fit that one line, or did not reach its end. All of it waits in the chat, so
  // nothing the person does next loses it, and a press opens it.
  const [dockAnswer, setDockAnswer] = useState<{ ask: string; words: string; cut?: Cut | undefined; why?: string | undefined } | null>(null);
  // Asks whose chat the person threw away. What they come to in words goes too.
  const dropped = useRef(new Set<string>());
  /** Step 2.24: the asks of a chat that turned out to be another tab's, as when a person copied the tab. Their answers land there. */
  const notOurs = useRef(new Set<string>());
  // Step 1.35, row S15, Nate's pick: a fired ask leaves the pane closed. "The dock's line says a draft is ready, with Open."
  const [draftReady, setDraftReady] = useState(false);
  // Step 1.35, row A1: the dock's chat, at one of its sizes, or closed. Row S10: the last size used, kept on the device.
  const [chatKept] = useState(() => chatSizeStore(local));
  // Row S8, step 2.23: and as it was, after a reload of this tab.
  const [chatTab] = useState(() => chatTabStore(tab));
  const [chatHeld, setChat] = useState<ChatState>(() => (neverChat ? null : chatTab.read(user)) ?? freshChat(chatKept.read(user)));
  // With nobody left to answer in it, an open chat steps away. It is as it was once someone answers again.
  const chat = noChat && chatHeld.open ? { ...chatHeld, open: false } : chatHeld;
  // It stands open because it did before a reload, and the person has not touched it since.
  const [cameBack, setCameBack] = useState(chat.open);
  useEffect(() => {
    if (noChat) return;
    chatKept.write(user, chatHeld);
    chatTab.write(user, chatHeld);
  }, [chatHeld, chatKept, chatTab, noChat, user]);
  // Step 1.42, row S7e: chats saved as chats, on the side pane's Kept tab, for this person, on this device. A kept chat
  // opened again is the chat, and Nate's answer on save-kept-reopen keeps what is added to it as it comes.
  const [chatsKept] = useState(() => keptChatStore(mine));
  const [keptChats, setKeptChats] = useState<KeptChat[]>(() => chatsKept.read(user));
  const keepChats = setKeptChats;
  // Written to the device as they change, and only written: the acts below change them.
  useEffect(() => chatsKept.write(user, keptChats), [keptChats, chatsKept, user]);
  // Which kept chat the chat is, for a line that lands after an answer's wait, when the chat may have changed.
  const keptNow = useRef<string | null>(null);
  useEffect(() => {
    keptNow.current = chat.kept?.id ?? null;
  }, [chat.kept]);
  // Step 1.42: Save, as it is being answered, in the chat in place of its lines. What follows it: a new chat, or a kept
  // chat opened, when New chat or the Kept tab asked first.
  type Then = { kind: "new" } | { kind: "open"; chat: KeptChat; record?: true };
  type Saving = { step: "choose"; after?: Then } | { step: "keep"; after?: Then } | { step: "record"; lines: ChatLine[]; kept: string | null; after?: Then } | { step: "first"; after: Then };
  const [saving, setSaving] = useState<Saving | null>(null);
  // Row S16: in Split the Brief shows its feed or its index, by a switch.
  const [briefOnly, setBriefOnly] = useState<"feed" | "index">("feed");
  const newLine = (line: Omit<ChatLine, "id" | "at">): ChatLine => ({ ...line, id: newChatLineId(), at: new Date().toISOString() });
  /** Puts a line in the chat it belongs to, by its talk: the one at hand, or a saved one the person has left since. */
  const addLine = (line: Omit<ChatLine, "id" | "at">, talk: string) => {
    const said = newLine(line);
    setChat((s) => (s.talk === talk ? chatStep(s, { type: "line", line: said }) : s));
    // Nate's answer on save-kept-reopen: what is added to a kept chat is kept with it, as it comes.
    const k = standing.current.chat.talk === talk ? keptNow.current : null;
    setKeptChats((list) => (list.some((c) => c.id === k || c.talk === talk) ? list.map((c) => (c.id === k || c.talk === talk ? { ...c, talk, lines: withLine(c.lines, said) } : c)) : list));
  };
  const openAsks = useSyncExternalStore(port.watch, port.open);
  // Step 1.9. The work pane follows a run through the seam: its proposal, its progress, what it made, and the trail.
  // Step 1.47, row J10, Nate's pick on wx-draft: a draft on the stage, in the app's surface for its shape, until the person
  // accepts it or clears it. One they changed is kept on the device through a reload, as words not sent are.
  const [draftKeep] = useState(() => draftStore(mine, user));
  // Step 1.73, Lines' door 15: a draft lives in one place, and shows there alone, so a person can go anywhere and come
  // back to it. Its place is the one the app gives its shape, or, with none, the place it was asked for in.
  const [placed, setPlaced] = useState<Record<string, PlacedDraft>>(() => draftKeep.read(draftSurfaces, (shape) => draftHome(given, shape) ?? { key: placeKey({ layout: "brief" }), at: { layout: "brief" } }));
  const [draftProblem, setDraftProblem] = useState<string | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  // What stands now, for an answer that ends long after it was asked: the chat, the saved ones, the drafts and the pane may have changed.
  const standing = useRef({ chat, keptChats, placed, pane });
  useEffect(() => {
    standing.current = { chat, keptChats, placed, pane };
  });
  const setDraftAt = (key: string, d: PlacedDraft | null) => {
    setPlaced((now) => withDraft(now, key, d));
    draftKeep.keep(key, d);
    setDraftProblem(null);
  };
  // A draft that came back. One that fits opens on the stage, beside the chat. One that does not never reaches a surface:
  // the person is told why, in words, nothing is kept or written, and their words stay in the box to ask again.
  const draftWhat = (shape: string) => (draftSurfaces?.[shape]?.what ?? shape).replace(/^(a|an)\s+/i, "");
  // Where the person is, for a draft that comes back later. The places are made further down.
  const whereNow = useRef<{ key: string; place: Place; go: (p: Place) => void } | null>(null);
  const keepAsked = (raw: string) =>
    setAskTextNow((now) => {
      const words = now || raw;
      keepUnsent(ASK_WORDS, words);
      return words;
    });
  const takeDraft = (d: PortDraft, raw: string, tell: (words: string) => void): boolean => {
    const fit = fitDraft(d, draftSurfaces, agent.name, port.generated === true);
    if ("says" in fit) {
      tell(fit.says);
      keepAsked(raw);
      return false;
    }
    const here = whereNow.current;
    if (!here) return false;
    const home = draftHome(given, d.shape) ?? { key: here.key, at: here.place };
    // Row S7a: what a person wrote is never thrown away, so a draft they changed is not written over by a new one.
    if (standing.current.placed[home.key]?.changed) {
      tell(`You have ${article(draftWhat(d.shape))} you changed and have not accepted${home.key === here.key ? "" : `, in ${draftPlaceName(given, d.shape)}`}. Accept it or clear it first. Nothing changed.`);
      keepAsked(raw);
      return false;
    }
    setDraftAt(home.key, { ...fit.open, at: home.at, ...(home.key === here.key ? {} : { from: here.place }) });
    if (home.key !== here.key) here.go(home.at as Place);
    const at = standing.current.chat;
    if (at.open && at.size === "full") chatDo({ type: "size", size: "split" });
    askSheet.hide();
    return true;
  };
  // The tray takes a record, from a card or, rows S23 and A15, from the foot of its float.
  const inTray = (r: Pointer) => context.selection.some((s) => s.id === r.id && s.type === r.type);
  const trayOf = {
    has: inTray,
    toggle: (r: Ref) => setPicked((now) => trayAfter(now, picked, inTray(r) ? picked.filter((s) => !(s.id === r.id && s.type === r.type)) : [...picked, r])),
  };
  const tray = {
    has: (card: FeedCard) => card.about.some(inTray),
    toggle: (card: FeedCard) => {
      const first = card.about[0];
      if (first) trayOf.toggle(first);
    },
  };
  // The ask: plain words, read by the engine with the context, made by the agent for you, through the seam. Row A2.
  // Row A1, Nate's answer on refused-ask, Dec 6: "On the ask box's line, not in the pane. The pane keeps the last work as
  // it was". The words stay in the box to fix. The pane does not open. The refusal goes when the person types again.
  const [refused, setRefused] = useState<string | null>(null);
  // Step 2.23: how a turn ends, whether it was asked just now or before a reload. `asked` is the ask as it went in.
  const endInChat = (p: Pending, r: PortTurn) => {
    // Step 1.42: the records the agent read for this ask, the tray's, and those its answer changed or stood on. With
    // nothing in the tray, Save as record offers them as the thread's anchor, row S7e.
    const read = p.refs;
    const add = (line: Omit<ChatLine, "id" | "at" | "who" | "turn">) => addLine({ who: "agent", turn: p.turn, ...line }, p.talk);
    if ("says" in r) return add({ words: r.says, refs: read, ...(r.stopped ? { cut: "stopped" as const } : r.broke ? { cut: "lost" as const, why: r.broke } : {}), ...signedBy(r) });
    if ("draft" in r) {
      const said = (words: string) => add({ words, refs: read });
      if (takeDraft(r.draft, p.typed, said)) said(`I drafted this ${draftWhat(r.draft.shape)}. It is on the stage, and it changes nothing until you accept it.`);
      return;
    }
    const out = r.outcome;
    if (out.outcome === "refused") {
      // An ask the person's plan could not take: the words are back in the box, to send once it can.
      if (p.by) keepAsked(p.typed);
      return add({ words: textOf(out.why), refs: read });
    }
    if (out.outcome === "asks") {
      work.ask(out.proposal);
      const changed = [...out.proposal.changes.map((c) => c.record), ...out.proposal.causes.flatMap((c) => c.touches)];
      return add({ words: `I drafted it: ${textOf(out.proposal.says)}.`, proposal: out.proposal, refs: [...read, ...changed] });
    }
    work.follow(out.run, out.result);
    const stood = out.result.evidence.flatMap((e) => (e.link && "record" in e.link ? [e.link.record] : []));
    return add({ words: textOf(out.result.says), refs: [...read, ...stood] });
  };
  // An ask that went through leaves the box. Words typed for the next one, while it was answered, stay.
  const emptyBox = (p: Pending) =>
    setAskTextNow((now) => {
      if (now.trim() !== p.typed.trim()) return now;
      keepUnsent(ASK_WORDS, "");
      return "";
    });
  // Step 2.23, row A1: the question and its answer, in the chat that waits at the dock.
  const waitInChat = (p: Pending, words: string, cut?: Cut, why?: string, by: Pick<ChatLine, "by" | "used"> = {}) => {
    emptyBox(p);
    const both = [newLine({ who: "you", words: p.words, turn: p.turn }), newLine({ who: "agent", words, refs: p.refs, turn: p.turn, ...(cut ? { cut } : {}), ...(why ? { why } : {}), ...by })];
    // A saved chat that is closed stays as it was saved, on the Kept tab. This is a chat of its own, and it waits.
    setChat((s) => {
      const at = s.kept && !s.open ? { ...emptied(s), talk: p.talk } : s.lines.length || s.open ? s : { ...s, talk: p.talk };
      return { ...at, lines: [...at.lines, ...both] };
    });
    const open = standing.current.chat.open ? keptNow.current : null;
    if (open) setKeptChats((list) => list.map((c) => (c.id === open ? { ...c, lines: [...c.lines, ...both] } : c)));
    setDockAnswer({ ask: p.words, words, cut, why });
  };
  const endAtDock = (p: Pending, t: PortTurn) => {
    setDockAnswer(null);
    // Step 1.47: a draft. One that fits opens on the stage and the box empties. One that does not is refused on the box's
    // line, as a refused ask is, row A1, and the words stay in the box.
    if ("draft" in t) {
      setSaid(null);
      if (!takeDraft(t.draft, p.typed, setRefused)) return;
      emptyBox(p);
      setRefused(null);
      // Short, as a phone's one line is: the frame on the stage says the rest.
      setSaid(DRAFT_SHOWS);
      return;
    }
    // Step 1.34: words back, and nothing done. The box empties, as for any ask that went through.
    if ("says" in t) {
      const cut = t.stopped ? ("stopped" as const) : t.broke ? ("lost" as const) : undefined;
      // Step 2.32: with no chat there is no Ask again, so the words of an ask whose agent broke stay in the box.
      if (!(noChat && t.broke)) emptyBox(p);
      setRefused(null);
      if (noChat || !(cut || isLong(t.says))) return setSaid(oneLine([t.says, cutWords({ words: t.says, cut, why: t.broke }), usedWords(t.by, t.used)].filter(Boolean).join("\n\n")));
      setSaid(null);
      return waitInChat(p, t.says, cut, t.broke, signedBy(t));
    }
    const o = t.outcome;
    setSaid(null);
    if (o.outcome === "refused") {
      setRefused(o.why);
      return;
    }
    emptyBox(p);
    setRefused(null);
    // Row S15, from Dec 7, Nate's pick: a fired ask leaves the pane as it was. "The dock's line says a draft is ready,
    // with Open. The count shows on The work." When the pane opens, it opens on Work.
    setAsked({ text: p.words, outcome: o });
    setDraftReady(o.outcome === "asks" && !standing.current.pane);
    if (o.outcome === "done") setSaid(textOf(o.result.says));
    if (o.outcome === "asks") work.ask(o.proposal);
    if (o.outcome === "done") work.follow(o.run, o.result);
  };
  const ended = (p: Pending, t: PortTurn) => {
    if (notOurs.current.has(p.turn)) return;
    setPending((all) => all.filter((x) => x.turn !== p.turn));
    if (dropped.current.delete(p.turn) && "says" in t) return;
    if ("says" in t && t.by) setPlanUsed(usedWords(t.by, t.used));
    setOnlyAnswered("says" in t && !t.stopped && !t.broke);
    if (p.chat && !noChat && hasChat(p)) endInChat(p, t);
    else endAtDock(p, t);
  };
  useEffect(() => (host ? escapeIsTheBars(host) : undefined), [host]);
  // Release 0.11.0, row H1: in the desktop window the app's tab says how many things wait on the person, and whether it is at work.
  const firstOf = host ? firstWaits(feed, marks, namedOf(talk.heard)) : undefined;
  const atWork = pending.length > 0 || work.run?.stage === "working";
  useEffect(() => {
    void host?.say({ say: "tell", waits: decisions, ...(firstOf ? { first: firstOf } : {}), working: atWork }).catch(() => undefined);
  }, [host, decisions, firstOf, atWork]);
  /** Whether the chat an ask was made in is still there: at hand, or saved. One made into a record, or cleared, is not. */
  const hasChat = (p: Pending) => standing.current.chat.talk === p.talk || standing.current.keptChats.some((c) => c.talk === p.talk);
  /** A chat thrown away takes what was being answered in it along: that is stopped, and its words go nowhere. */
  const dropAsks = (talk: string | undefined) => {
    for (const p of pending) {
      if (!p.chat || p.talk !== talk) continue;
      dropped.current.add(p.turn);
      void port.cancel(asking, p.turn);
    }
  };
  // Step 2.23, row S8: what was asked before the page was loaded again. The plug goes on with it when it still holds the turn. When
  // it does not, the words that came are kept, and the page says that the answer was cut off.
  const cutOff = (p: Pending) => {
    if (notOurs.current.has(p.turn)) return;
    setPending((all) => all.filter((x) => x.turn !== p.turn));
    const came = p.soFar?.trim() ?? "";
    if (noChat) setSaid(oneLine([came, cutWords({ words: came, cut: "lost" })].filter(Boolean).join("\n\n")));
    else if (p.chat && hasChat(p)) addLine({ who: "agent", words: came, refs: p.refs, cut: "lost", turn: p.turn, ...(p.by ? { by: p.by } : {}) }, p.talk);
    else waitInChat(p, came, "lost", undefined, p.by ? { by: p.by } : {});
  };
  // Step 1.32: through the port. What comes back is the seam's own outcome, from any plug.
  const send = async (p: Pending) => {
    setPending((now) => [...now, p]);
    const sent = port.send({ words: p.words, context: shown, caller: { ...asking, who: agent, how: "ask", where: "web" }, turn: p.turn, talk: p.talk });
    ended(p, await sent.catch((): PortTurn => ({ turn: p.turn, outcome: { outcome: "refused", why: ASK_LOST } })));
  };
  const sendAsk = async (raw: string) => {
    // Step 1.35, row A1: tagging the agent opens the chat at the last size used. With the chat open, an ask is a line in
    // it. Anything else fires: one line comes back at the dock, and no chat opens.
    const tag = new RegExp(`^@(${[agent.name, ...(plan ? [plan] : []), "agent"].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b[,:]?\\s*`, "i");
    const tagged = tag.test(raw);
    const text = tagged ? raw.replace(tag, "") : raw;
    // Step 1.56, Lines' door 17: with no chat, a tag opens nothing, and its words fire as any ask does.
    if (noChat && !text.trim()) return;
    const inChat = !noChat && (tagged || chat.open);
    const p: Pending = { turn: newTurnId(), talk: !inChat && chat.kept && !chat.open ? fireTalk : chat.talk, words: text, typed: raw, chat: inChat, refs: [...shown.selection], ...(plan ? { by: plan } : {}) };
    setDockAnswer(null);
    if (inChat) {
      if (tagged && !chat.open) chatDo({ type: "open" });
      setAskText("");
      setRefused(null);
      setSaid(null);
      if (!text.trim()) return;
      addLine({ who: "you", words: text, turn: p.turn }, p.talk);
    }
    return send(p);
  };
  // Step 1.10. Floats, from the seam. And the Collection lists every row, each one opening its own float.
  // Step 1.12. Usage, kept for this person on this device, and sent nowhere. Row S10. Every float opened or pinned counts.
  const [usage] = useState(() => usageStore(mine, user, app.id));
  const [used, setUsed] = useState(() => usage.events());
  const [today] = useState(() => new Date().toISOString());
  const tally = (did: UsageEvent["did"], target: Ref) => {
    usage.record(did, target, new Date().toISOString());
    setUsed(usage.events());
  };
  // Row S20: places. A place is what the stage shows. Each one is kept as it was left, for this tab: its floats, its
  // open folds, and its scroll. A float kept open travels to the next place. A reload brings the place back as it was.
  // One form for each place: a Record with no record named is the first record, so it is one place, not two.
  // Step 1.47: a place that opens a draft keeps its pointer, as Channels does. Step 1.58, Lines' door 18: so does a Canvas
  // place the app named by its own pointer.
  const normal = (p: Place): Place => (p.layout === "record" ? recordPlace(p.of ?? firstRecord) : isChannels(p) ? { layout: "collection", of: CHANNELS } : pageOf(p) !== null ? pageOrHome(pages, p) : isDraftPlace(p) || isNamedPlace(given, p) ? p : p.layout === "flow" ? firstFlow(given) : bareOf(p));
  const [startPlace] = useState<Place>(() => normal(placeFromUrl(new URL(window.location.href), firstPlace(given, opensAt), !!pages, !!engine.rows, !!engine.flow)));
  const [memory] = useState(() => placeMemory(tab));
  const [folds] = useState(() => {
    const f = foldMemory();
    f.load(memory.read(placeKey(startPlace)).folds);
    return f;
  });
  // Where a place's stage is to be scrolled back to.
  const scrollTo = useRef<number | null>(memory.read(placeKey(startPlace)).scroll || null);
  const stageEl = () => document.querySelector<HTMLElement>('[data-region="stage"]');
  // Step 1.101: while a kept scroll still waits for its stage, that is the place's scroll. The 0 of an empty stage is not.
  /** Stops the last put back, while it waits for the fonts. */
  const settle = useRef<(() => void) | null>(null);
  const scrollNow = () => scrollTo.current ?? stageEl()?.scrollTop ?? 0;
  // Step 1.17, row S28: this person's notes, kept on this device, row S25. A note not yet written is a draft, kept only
  // in memory: a note with no words is not kept.
  const [notesKept] = useState(() => {
    const s = notesStore(mine);
    return { key: notesKey(user), read: () => s.read(user), write: (v: Annotation[]) => s.write(user, v), follow: followOf(following, "notes") };
  });
  const [notes, keepNotes] = useKept(mine, notesKept);
  const [drafts, setDrafts] = useState<Record<string, NoteDraft>>({});
  // Row A15: a thread being started, by its draft's id: the tray's records when Start a thread was pressed. Step 1.28:
  // kept, so a reload that brings the float back brings back what it was about too. Step 1.31: on the device, for each
  // person, so a new tab has them, and read again when another tab starts one.
  const draftsHome: Kept2 = { local: mine, tab, home: `wx.thread-drafts.${user}${apart ? `.${apart}` : ""}` };
  const draftsKey = draftsHome.home;
  const [threadDrafts, setThreadDrafts] = useState<Record<string, Ref[]>>(() => readThreadDrafts(draftsHome));
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (mine.own(e.key) === draftsKey) setThreadDrafts(readThreadDrafts({ local: mine, tab, home: draftsKey }));
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [draftsKey, mine, tab]);
  const [gone, setGone] = useState<Record<string, boolean>>({});
  const noteBy = (id: string): NoteDraft | null => notes.find((n) => n.id === id) ?? drafts[id] ?? null;
  const addNote = (anchor: Ref) => {
    const id = newNoteId();
    setDrafts((d) => ({ ...d, [id]: { id, anchor, words: "", comments: [], at: new Date().toISOString() } }));
    // Nate's answer: "A link, plus the thing's name and one line as they were". The line is the first row of its view.
    void engine
      .resolve(asking, anchor)
      .then((v) => {
        const row = v.sections[0]?.rows[0];
        if (row) setDrafts((d) => (d[id] ? { ...d, [id]: { ...d[id], line: `${row.label}: ${row.value}` } } : d));
      })
      .catch(() => undefined);
    floats.open(noteRef({ id, anchor }));
  };
  const writeNote = (id: string, words: string) => {
    const was = noteBy(id);
    if (!was) return;
    if (!words.trim()) {
      // Emptied, it is not kept, and its float stays open to be written again.
      setDrafts((d) => ({ ...d, [id]: { ...was, words } }));
      if (notes.some((n) => n.id === id)) keepNotes((now) => now.filter((n) => n.id !== id));
      return;
    }
    const n: Annotation = { id, anchor: was.anchor, ...(was.line ? { line: was.line } : {}), words, by: person, at: was.at, comments: was.comments, ...(was.shared ? { shared: was.shared } : {}) };
    keepNotes((now) => (now.some((x) => x.id === id) ? now.map((x) => (x.id === id ? n : x)) : [...now, n]));
  };
  const commentNote = (id: string, words: string) => keepNotes((now) => now.map((n) => (n.id === id ? { ...n, comments: [...n.comments, { words, at: new Date().toISOString() }] } : n)));
  const removeNote = (r: Ref) => {
    keepNotes((now) => now.filter((n) => n.id !== r.id));
    if (rail.has(r)) rail.toggle(r);
    floats.close(`${r.app}/${r.type}/${r.id}`);
  };
  // Nate's answer: "It stays in the Kept list, says its thing is gone, and you remove it". The app says whether it is gone.
  useEffect(() => {
    for (const n of notes)
      void engine.resolve(asking, n.anchor).then(
        () => setGone((g) => (g[n.id] ? { ...g, [n.id]: false } : g)),
        // Step 2.11: only what the app says is gone. A lost connection said so of every note's thing.
        (e: unknown) => setGone((g) => (g[n.id] || !isGone(e) ? g : { ...g, [n.id]: true })),
      );
  }, [engine, asking, notes]);
  // Row S28 from step 1.18, Nate's answer: "Its own thing, mine, with a way to share it into the channel as a line". The
  // line is the note's words after a link back to it. The note stays this person's, and remembers the line.
  const shareNote = async (n: NoteDraft): Promise<string | null> => {
    const id = newLineId();
    const words = n.words.trim();
    let why: string | null;
    try {
      why = await talk.post(n.anchor, { do: "say", id, to: { record: n.anchor }, words: sharedWords({ ...n, words }), names: [] });
    } catch {
      why = "It could not be shared just now. The note is as it was.";
    }
    if (!why) keepNotes((now) => now.map((x) => (x.id === n.id ? { ...x, shared: [...(x.shared ?? []), { line: id, at: new Date().toISOString(), words }] } : x)));
    return why;
  };
  const noteBody = (r: Ref) => {
    const n = noteBy(r.id);
    // A note stays with the person who wrote it. A link to someone else's, from a line they shared, opens to this.
    if (!n) return <p className="m-0 text-text-2"><Sentences words="Only the person who wrote a note can open it. If this one was yours, you removed it." /></p>;
    const shares = notes.some((x) => x.id === n.id) && hasChannel(engine, n.anchor);
    return (
      <NoteBody
        note={n}
        gone={!!gone[n.id]}
        onWords={(w) => writeNote(n.id, w)}
        onComment={(w) => commentNote(n.id, w)}
        onAnchor={(a, from) => floats.open(a, from)}
        share={shares ? { share: () => shareNote(n), open: (line) => floats.openTalk(n.anchor, undefined, undefined, line) } : undefined}
      />
    );
  };
  // Step 1.69: the same reading, for Preview in the right click menu. One function for the mount's life, so a look reads once.
  const [readRecord] = useState(() => (p: Pointer) => engine.resolve(asking, p));
  // Step 2.49: and for a layer that comes later. An app whose layers all come with the record gives no way to.
  const [readLayer] = useState<LayerDoor | null>(() => layerDoor(engine, asking));
  const floats = useFloats(
    readRecord,
    {
      // A new thread's float is a draft, not a thing a person opens again, so it is not usage, row S10.
      open: (r) => (r.type === "new-thread" ? undefined : tally("open", r)),
      pin: (r, pinned) => tally(pinned ? "pin" : "unpin", r),
      // Step 2.49: the layers a person opened in the float are open on the page too.
      full: (r) => {
        const open = openInFloat(r, folds.opened());
        places.go({ layout: "record", of: r, ...(open.length ? { open } : {}) });
      },
      rail,
      tray: trayOf,
      find: showFind,
      notes: { add: addNote, body: noteBody, remove: removeNote },
      // Row S7e: a record's channel, in its float first.
      talk: {
        has: (r) => hasChannel(engine, r),
        always: talkOnly,
        body: (r, line, stacked, at) =>
          r.type === "new-thread" ? (
            threadDrafts[r.id] ? (
              // Row A15: a thread starts from the tray's records. Once started, its own float takes this one's place.
              <StartThread
                t={talk}
                about={threadDrafts[r.id] ?? []}
                people={threadPeople}
                // Row S7a: its title and first line, typed and not said, are kept for the visit with its float.
                draft={floatKeyOf(r)}
                onStarted={(th) => {
                  floats.close(`${r.app}/${r.type}/${r.id}`);
                  floats.openTalk(th);
                  // Step 1.31: started, so the draft is done, here and on the device.
                  const rest = draftsWithout({ ...readThreadDrafts(draftsHome), ...threadDrafts }, r.id);
                  keepThreadDrafts(draftsHome, rest);
                  setThreadDrafts(rest);
                }}
              />
            ) : (
              <p className="m-0 text-text-2">This thread was never started.</p>
            )
          ) : (
            <ChannelView t={talk} on={r} line={line} at={at} people={threadPeople} stacked={stacked} />
          ),
      },
    },
    memory.read(placeKey(startPlace)).floats,
  );
  // Step 2.25, his pick on narrow-sheet: on a phone, the open sheet steps aside for The work, and is back when it closes.
  if (pane !== paneWas) {
    setPaneWas(pane);
    floats.stepAside(pane && phone);
  }
  // Row F11, Nate's answer on here-kept: where you are on the Brief "Goes with the place, as its scroll does". Kept for
  // this tab with the place, row S20. A card gone on coming back has no ring: the Brief checks.
  const [here, setHere] = useState<string | null>(() => memory.read(placeKey(startPlace)).here ?? null);
  const hereKept = here ? { here } : {};
  // A list that is not read yet has nothing to keep, so what was kept of it stays.
  const listNow = (key: string) => ({ list: rows.kept(listScroll()) ?? memory.read(key).list });
  const keepPlace = (key: string, at: Place) => memory.write(key, { floats: floats.floats, folds: folds.opened(), scroll: scrollNow(), open: at.open, ...listNow(key), ...hereKept });
  const asksOn = (p: Place) => pageGiven(pages, pageOf(p))?.asks;
  const places = usePlaces(startPlace, {
    asks: asksOn,
    pages: !!pages,
    lists: !!engine.rows,
    flows: !!engine.flow,
    was: (key) => {
      const m = memory.read(key);
      return { set: m.list?.set, open: m.open };
    },
    project: project?.id,
    elsewhere: (url) => (projectInUrl(url, projects) ?? project?.id) !== project?.id,
    away: (key, at) => memory.write(key, { floats: floats.snapshot(), folds: folds.opened(), scroll: scrollNow(), open: at.open, ...listNow(key), ...hereKept }),
    normal,
    leave: (key, at) => memory.write(key, { floats: floats.snapshot().filter((f) => !f.pinned), folds: folds.opened(), scroll: scrollNow(), open: at.open, ...listNow(key), ...hereKept }),
    enter: (key) => {
      const m = memory.read(key);
      const kept = floats.snapshot().filter((f) => f.pinned);
      floats.restore([...kept, ...m.floats.filter((f) => !kept.some((k) => k.key === f.key))]);
      folds.load(m.folds);
      scrollTo.current = m.scroll;
      setHere(m.here ?? null);
    },
  });
  useEffect(() => {
    whereNow.current = { key: places.key, place: places.place, go: places.go };
  });
  // Step 2.11: the way to another project. The place is kept as it is first, so Back finds it so.
  const projectHere = project
    ? {
        ...project,
        go: (id: string, at?: Place, then?: () => void) =>
          (asksOn(places.place) ?? atOnce)(() => {
            keepPlace(places.key, places.place);
            then?.();
            project.go(id, at);
          }),
      }
    : null;
  const layout = places.place.layout;
  // The app's place on screen, by what it is: the one the app named, or the first of its layout. A record or a Channels
  // place the app did not name is none. Found in the app's places, as given, so what is read from it is the app's as
  // given too: to both React compilers a value made here would read as one that changes, row P6.
  const channelsHere = isChannels(places.place);
  const placeHere = given[placeIndex(given, places.key, layout, isItsOwn(places.place))] ?? null;
  // Step 2.14: the page of Settings on the stage, by its id, and the page itself, when the app gives it to this person.
  const pageId = pageOf(places.place);
  const page = pageGiven(pages, pageId);
  const onPage = pageId !== null;
  useEffect(() => besidePage(onPage, phone), [onPage, phone]);
  // Record: one thing, all the way down, from the engine. Its actions act through the seam and land in its own history.
  // Only a Record place names its record. The Channels place's pointer names the place, row S7e.
  // Step 2.53, item 93: on any other place no record is asked for. Every place asked for the app's first one, three asks of its six.
  const recordAt = layout === "record" ? (oneOf(recordOfPlace(places.place)) ?? firstRecord) : null;
  // Step 2.17: the app's own words in place of the record, while it reads what the record is in. The record is read once they go.
  const atKey = recordAt ? `${recordAt.app}/${recordAt.type}/${recordAt.id}` : "";
  const recordSays = waitsOnRecord(layout, atKey, recordWaits);
  const recordHeld = recordSays !== null;
  // The place on screen is written for this tab as it changes, so a reload finds it. Its scroll is read as the page goes.
  useEffect(() => {
    keepPlace(places.key, places.place);
    const away = () => keepPlace(places.key, places.place);
    window.addEventListener("pagehide", away);
    return () => window.removeEventListener("pagehide", away);
  });
  // Step 2.24: and what stands open beside it, with where the cursor is, so a reload finds those too.
  const waitsHere = work.proposal?.review.state === "waiting" ? work.proposal.id : null;
  const { following: followed } = work;
  useEffect(() => {
    const now = (): LeftHere => ({ at: addressNow(), ...(pane ? { pane: true } : {}), ...(paneTab === "kept" ? { tab: "kept" } : {}), ...(followed ? { run: followed } : {}), ...(waitsHere ? { proposal: waitsHere } : {}) });
    tabHere.write(user, now());
    const away = () => {
      const cursor = cursorNow();
      tabHere.write(user, cursor ? { ...now(), cursor } : now());
    };
    // A browser that ends a page it has put away says nothing as it does, so it is written as the page is put away too.
    const hidden = () => (document.visibilityState === "hidden" ? away() : undefined);
    window.addEventListener("pagehide", away);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", away);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [tabHere, user, pane, paneTab, followed, waitsHere, places.key]);
  // The cursor is back where it was, on a desktop. On a phone it would raise the keyboard.
  useEffect(() => (leftHere?.cursor && !phoneNow() ? putCursorBack(leftHere.cursor) : undefined), [leftHere]);
  // A place comes back where it was scrolled to, once its stage is drawn. The target is kept until the frame runs, so a
  // draw in between cannot drop it. Step 1.101: the Brief is drawn once its feed is read. After a reload that comes later than
  // the first frame, so the page went to 0 and stayed there.
  const stageRead = layout !== "brief" || feed !== null;
  useEffect(() => {
    const to = scrollTo.current;
    if (to === null || !stageRead) return;
    const id = window.requestAnimationFrame(() => {
      scrollTo.current = null;
      settle.current?.();
      const el = stageEl();
      if (el) settle.current = putBack(el, to);
    });
    return () => window.cancelAnimationFrame(id);
  });
  // Step 1.93, row J5: a Run place reads its runs however a person came to it. It read them only on the way from the rail, so
  // one opened by its link, or after a reload, said there were none.
  const { refreshRuns } = work;
  useEffect(() => {
    if (layout === "run") void refreshRuns();
  }, [layout, places.key, refreshRuns]);
  useRunsCurrent(layout === "run", refreshRuns, [live.feed?.feed, live.figures]);
  // Step 1.93: a list with the pointer it was read for, as a record is below. So a place never shows another list's rows while
  // its own is read, and a list the app cannot read says so.
  const [listRead, setListRead] = useState<{ of: string; view: EntityView | "failed" } | null>(null);
  // The glance's figures come from the app, counted from what each one opens. They are counted again when a run ends.
  const figures = live.figures ?? NO_FIGURES;
  const countFigures = live.ask.count;
  useEffect(() => countFigures(), [countFigures, asking, layout, work.result]);
  // The list a Collection shows, and the Channels place's tree: this place's, or the first the app names.
  const listAt = oneOf(listOf(placeHere, given));
  const listKey = listAt ? `${listAt.app}/${listAt.type}/${listAt.id}` : "";
  const listRef = listNamed(listAt, placeHere);
  const itemList = listRead?.of === listKey && listRead.view !== "failed" ? listRead.view : null;
  // Step 2.20: a Collection's own list is read by its store. This one is read whole, for the Channels place's tree.
  const treeAt = channelsHere ? listAt : null;
  useListPlace(rows, layout === "collection" && !channelsHere ? listAt : null, places.place.set, () => memory.read(places.key).list);
  const rowsDoor = useSyncExternalStore(rows.watch, rows.door, rows.door);
  // Step 2.51: the Flow on the stage, by the pointer the app gave its place. It is read while the place is up, and let go as it is left.
  const flowAt = oneOf(layout === "flow" ? placeHere?.flow : undefined);
  useEffect(() => {
    if (!flowAt) return undefined;
    flows.show(flowAt);
    return flows.hide;
  }, [flows, flowAt]);
  // Step 2.65, item 102: one thing at a time in Needs you, in an app that offers it.
  const [onesKept] = useState(() => oneStore(local));
  const oneOffered = !!home.brief?.oneByOne;
  const [oneNow, setOneNow] = useState<boolean>(() => onesKept.read(user) ?? home.brief?.oneByOne === "first");
  useOneSoon(oneOffered, oneOffered && oneNow && places.place.layout === "brief", !!live.feed || live.feedFailed);
  const [flowWays] = useState(() => flowWayStore(local));
  const [flowWay, setFlowWay] = useState<FlowWay>(() => flowWays.read(user));
  useEffect(() => {
    if (!treeAt) return undefined;
    const listAt = treeAt;
    const of = `${listAt.app}/${listAt.type}/${listAt.id}`;
    // An answer about the list a person has left, come late, never lands over the one they are on.
    let here = true;
    void engine.resolve(asking, listAt).then(
      (v) => (here ? setListRead({ of, view: v }) : undefined),
      () => (here ? setListRead({ of, view: "failed" }) : undefined),
    );
    return () => {
      here = false;
    };
  }, [engine, asking, treeAt]);
  // The record read for the place, with the pointer it was read for, so the stage never shows one record under another's
  // address. Row S7e: what is gone says so. Step 2.11: only what the app says is gone. Any other read that fails says it could
  // not be read, with a way to try again. Before, a lost connection read as a deleted record.
  const [read, setRead] = useState<{ of: string; view: RecordRead; says?: string | undefined } | null>(null);
  const [recordTry, setRecordTry] = useState(0);
  // Step 2.17: a read that failed before the app said why is not what the page says after.
  if (recordHeld && typeof read?.view === "string") setRead(null);
  const readHere = !recordHeld && read?.of === atKey ? read.view : null;
  const view = typeof readHere === "string" ? null : readHere;
  const recordGone = readHere === "gone";
  const recordWaiting = useRecordWaits(atKey, recordSays, layout === "record" && readHere === null);
  const goneTalk = recordGone && recordAt ? goneTalkOn(talk.heard, recordAt) : undefined;
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [recordActions, setRecordActions] = useState<Action[]>([]);
  useEffect(() => {
    if (!recordAt || recordHeld) return undefined;
    const of = `${recordAt.app}/${recordAt.type}/${recordAt.id}`;
    // Step 1.93: nor does a late answer about the last record, its history, or what can be done to it.
    let here = true;
    const land = (set: () => void) => {
      if (here) set();
    };
    void engine.resolve(asking, recordAt).then(
      (v) => land(() => setRead({ of, view: v })),
      (e: unknown) => land(() => setRead({ of, ...notHere(e) })),
    );
    void engine.history(asking, recordAt).then(
      (h) => land(() => setHistory(h)),
      () => land(() => setHistory([])),
    );
    void engine.actions(asking, [recordAt]).then(
      (a) => land(() => setRecordActions(a)),
      () => land(() => setRecordActions([])),
    );
    return () => {
      here = false;
    };
  }, [engine, asking, recordAt, recordHeld, layout, recordTry]);
  // Row A15, Nate on Dec 4: "the tray persists." The scope chip follows the place, and the chips a person picked stay.
  // It is read from the place in the same draw, so it never lags the stage. A scope chip taken away stays away in that
  // place, and the next place brings its own.
  const [scopeTaken, setScopeTaken] = useState<string[]>([]);
  const recordCalled = recordName(recordWaiting, view);
  const scopeLabel = scopeOf(layout, recordCalled, placeHere, project);
  const shown: Context = { ...context, scope: scopeLabel && !scopeTaken.includes(places.key) ? [{ app: app.id, type: "scope", id: places.key, label: scopeLabel }] : [] };
  const changeTray = (next: Context) => {
    if (shown.scope.length && !next.scope.length) setScopeTaken((t) => [...t, places.key]);
    setPicked((now) => trayAfter(now, picked, next.selection));
    setAttached(next.attachments);
  };
  // Step 1.88, rows W2 and S15, Nate's pick, Dec 21: "Yes, the pane follows it." What a person's own click did shows in the pane
  // as an ask's work does. The pane is not opened: it "stays closed if it was closed".
  const showWork = (o: Outcome) => {
    if (o.outcome === "asks") work.ask(o.proposal);
    if (o.outcome === "done") work.follow(o.run, o.result);
  };
  // Step 2.22: it gives back why it was not done, or null. A refusal said nothing.
  const actOnRecord = async (a: Action, inputs: Inputs): Promise<Pressed> => {
    if (!recordAt || !view) return null;
    const on = view.ref;
    const o = await engine.act({ request: request(a.id, [recordAt], inputs), caller: { ...asking, how: "click", where: "web" } });
    showWork(o);
    // Read again whatever came back, since a refusal often means that it is not as this page shows it. The list too: what was done
    // here may be what a card on it asks for, and the count beside Needs you stood as it was.
    setRecordTry((n) => n + 1);
    live.ask.feed();
    // Step 2.29: a press here that asked first said nothing on the page, and let the form's words go before anything was done.
    if (o.outcome === "asks") {
      setWaitsForYes({ card: null, proposal: o.proposal.id, says: waitWords(o.proposal), on, action: a });
      return ASKED_FIRST;
    }
    return o.outcome === "refused" ? notDone(o.why) : null;
  };

  // Step 2.20, rows J4 and S5: what a person does to the rows they ticked. Many at once asks first, by the app's rule. The ticks go
  // only from what was done, so a refusal, a no, or a part that failed leaves them.
  const actOnTicked = async (a: Action, on: readonly Ref[], inputs: Inputs): Promise<Pressed> => {
    const o = await engine.act(byBulk(asking, a.id, on, "web", inputs));
    showWork(o);
    live.ask.feed();
    if (o.outcome === "asks") {
      setWaitsForYes({ card: null, proposal: o.proposal.id, says: waitManyWords(on.length), on: listRef, action: a, ticked: on });
      return ASKED_FIRST;
    }
    if (o.outcome === "refused") return notDone(o.why);
    rows.acted(on, actedOn(a, o.run, o.result, doneByYou(o.result.says)));
    return null;
  };
  // Step 2.65, rows S5 and J4: a press on the button beside a group's name. It names the group and no row, since the page has not read them
  // all. A refusal may mean that the group is not what its button says, so the list is read again.
  const actOnGroup = async (g: Group, a: Action, inputs: Inputs, goesOn: boolean): Promise<Pressed> => {
    const o = await engine.act(byGroup(asking, a.id, listRef, g.ask, "web", inputs));
    showWork(o);
    live.ask.feed();
    if (o.outcome === "asks") {
      setWaitsForYes({ card: null, proposal: o.proposal.id, says: waitManyWords(g.part.count), on: groupRef(listRef, g.by, g.part), action: a, group: { is: g, inputs, goesOn } });
      return ASKED_FIRST;
    }
    if (o.outcome === "refused") {
      rows.refresh();
      return notDone(o.why);
    }
    rows.actedOnGroup(g, a, inputs, actedOn(a, o.run, o.result, o.result.says), goesOn);
    return null;
  };
  // Nate's pick on undo-stays, Dec 31: Undo stands where the person pressed. What was taken back is told to the pane, the cards and the list.
  const undoRuns = async (runs: readonly string[]): Promise<Sentence | null> => {
    const t = await takeBack(engine, asking, runs);
    for (const b of t.back) {
      void work.heardUndone(b.run, b.result);
      setMarks((m) => reopened(m, feed, b.act));
    }
    if (t.back.length) live.ask.feed();
    rows.tookBack(t.back.map((b) => b.run));
    isTakenBack(t.back.map((b) => b.run));
    return t.why;
  };

  // Step 2.65: the run of each card's call that can be undone, for the visit, so Undo stands where it was pressed. Since step 2.67 on the page of cards too.
  const [cardRuns, setCardRuns] = useState<Readonly<Record<string, string>>>({});
  const keepRun = (card: string, a: Action | undefined, run: string) => (a?.takeBack.way === "undo" ? setCardRuns((m) => ({ ...m, [card]: run })) : undefined);
  const undoCard = async (card: string): Promise<Sentence | null> => {
    const run = cardRuns[card];
    if (!run) return "It could not be undone from here. It is in the history, in the work.";
    const why = await undoRuns([run]);
    if (why === null) setMarks((m) => withoutDone(m, card));
    return why;
  };
  const cardUndo = { can: (card: string) => !!cardRuns[card], run: undoCard };
  const isTakenBack = (runs: readonly string[]) => setCardRuns((m) => (Object.values(m).some((r) => runs.includes(r)) ? Object.fromEntries(Object.entries(m).filter(([, r]) => !runs.includes(r))) : m));

  // The receipt. Row S21: a record its words name stays a mention. Step 2.22: a refusal is told from what was done.
  const call = async (card: FeedCard, c: Call, inputs: Inputs = {}): Promise<Sentence | { refused: Sentence } | null> => {
    const first = card.about[0];
    const o = await engine.act({ request: request(c.action.id, card.about, inputs), caller: { ...asking, how: "click", where: "web" } });
    showWork(o);
    if (o.outcome === "done") {
      // Step 2.22: counted once it is done. A press the app refused was counted too, and the rail said "You acted on it".
      if (first) tally("act", first);
      keepRun(card.id, c.action, o.run);
      return doneByYou(o.result.says);
    }
    if (o.outcome === "refused") {
      // A refusal often means that the list is behind, so it is read again.
      live.ask.feed();
      return { refused: notDone(o.why) };
    }
    setWaitsForYes({ card: card.id, proposal: o.proposal.id, says: waitWords(o.proposal), on: first, action: c.action });
    return null;
  };
  // A yes or a no on the pane's proposal. A card that waited for it is done once it is, and is back on the list if it is not.
  const decide = (yes: boolean) =>
    work.decide(yes, (proposal, o) => {
      // Step 2.23: a line of a chat that made this draft says what came of it, in a saved chat and after a reload too.
      if (!yes || o?.outcome === "done") {
        const came = yes ? "yes" : "no";
        setChat((s) => chatStep(s, { type: "came", proposal, came }));
        setKeptChats((list) => (list.some((c) => c.lines.some((l) => l.proposal?.id === proposal)) ? list.map((c) => ({ ...c, lines: withCame(c.lines, proposal, came) })) : list));
      }
      if (yes && o?.outcome === "done") for (const c of work.proposal?.changes ?? []) tally("act", c.record);
      if (waitsForYes?.proposal !== proposal || o?.outcome !== "done") return;
      if (waitsForYes.card !== null) {
        stampedBy(setMarks, feed)(doneAs(waitsForYes.card, doneByYou(o.result.says)));
        keepRun(waitsForYes.card, waitsForYes.action, o.run);
      }
      // Step 2.29, row S7a: the words of its form were kept while it waited, so a no brought them back. Now they are done with.
      if (waitsForYes.on && waitsForYes.action) letGo(waitsForYes.on, waitsForYes.action);
      doneInList(rows, waitsForYes, o.run, o.result);
      // The page of what it was pressed on is read again, as after a press on the page itself.
      setRecordTry((n) => n + 1);
    });

  // Step 2.26, row S7b: once an act is taken back in the pane, its card is a decision again, and the feed and the figures are read.
  const takenBack = (line: HistoryEntry) => {
    setMarks((m) => reopened(m, feed, line.act));
    live.ask.feed();
    rows.tookBack(line.run ? [line.run] : []);
    isTakenBack(line.run ? [line.run] : []);
  };

  // Step 1.101, row J3: Undo on a filed card. What was done is taken back through the seam, by the line that did it, and the
  // feed is read again, so what the app asks about it now is there. A card that changed nothing is a decision again here.
  const unfile = async (card: FiledCard): Promise<Sentence | null> => {
    if (card.call.action.effect.reach === "nothing") {
      setMarks((m) => ({ ...m, unfiled: { ...m.unfiled, [card.id]: true } }));
      return null;
    }
    if (!card.line) return "It could not be undone. The app did not say what filed it.";
    const o = await engine.undo(asking, card.line);
    if (o.outcome === "done") {
      live.ask.feed();
      return null;
    }
    if (o.outcome === "refused") return o.why;
    showWork(o);
    return around("It asks first: ", o.proposal.says, ". It waits for a yes.");
  };

  // Row S2, as amended Dec 4: a rail item, a tab, a pin, Back and Forward, and Open the full record change the stage.
  const go = (next: LayoutId) => places.go(next === "record" && firstRecord ? { layout: next, of: firstRecord } : { layout: next });
  const goTo = (p: MountPlace) => places.go(placeOf(p));
  /** Step 1.58, door 20: the key of the place a placeRef names, or null when the app has no such place. */
  const placeKeyOf = (r: Ref) => {
    if (isPage(r)) return placeKey(pagePlace(r.id));
    const m = placeNamed(given, r);
    return m ? placeKey(normal(placeOf(m))) : null;
  };
  // Row S22, Nate's pick on Dec 5: "A worded button in the record's header that names where it goes, like Back to the
  // Brief." It does what Back does. A record is named by its title, read from the engine. With nowhere to go back to,
  // as in a new tab, it goes to the Brief.
  const behind = places.behind;
  const behindIn = otherProject(behind?.project, project);
  const [behindTitle, setBehindTitle] = useState<{ key: string; title: string } | null>(null);
  useEffect(() => {
    // Step 2.11: one in another project is not this app's to read here. It is named by its project, below.
    if (behind?.layout !== "record" || !behind.of || behindIn) return;
    const key = placeKey(behind);
    // A record gone since is not named. Back still goes there, and says only Go back.
    void engine.resolve(asking, behind.of).then(
      (v) => setBehindTitle({ key, title: v.title }),
      () => undefined,
    );
  }, [engine, asking, behind, behindIn]);
  const behindName = !behind ? null : behindIn !== null ? behindIn : behind.layout === "record" ? (behindTitle?.key === placeKey(behind) ? behindTitle.title : null) : (pageGiven(pages, pageOf(behind))?.name ?? given[placeIndex(given, placeKey(behind), behind.layout, isItsOwn(behind))]?.back ?? null);
  const away: WayBack = places.canBack ? { label: behindName ? `Back to ${behindName}` : "Go back", go: places.back } : { label: `Go to ${home.back ?? home.name}`, go: () => goTo(home) };

  // Row S26, the swap. Nate's pick: "Way 2. They trade places." With the work open and the choice made, the work takes
  // the wide middle and the place goes to the side. A swap is not a visit, row S20, so nothing here touches the places.
  // A Canvas is never shown cut off, row S11: on one, the work goes back to the side by itself, and a line says so.
  // Leaving it trades them again. A phone does not change.
  const tradeOn = middle && pane && !phone;
  const traded = tradeOn && layout !== "canvas";
  // Nate's answer on explainer-lines, Dec 8: no line says so. Swap is still held on a Canvas.
  const held = tradeOn && layout === "canvas";
  // Nate's pick, Dec 5: "The place's name, like Brief." A record is named by its title, as the crumb names it.
  // Step 1.50, Lines' door 9: a Collection or a Canvas place is named by its own name, as Lines' Rules and Drafts are, not
  // by its layout. Nate's pick of Dec 5 named the place, like Brief, and Brief is the Brief's layout and its name.
  // Step 1.85: so is a Run place. The rail said This week's runs, and the top bar said Run.
  const named = (layout === "collection" || layout === "canvas" || layout === "run" || layout === "flow") && placeHere ? placeHere.name : null;
  const placeName = pageName(pageId, page) ?? (layout === "record" && recordCalled ? recordCalled : channelsHere ? (placeHere?.name ?? "Channels") : (named ?? layoutName(layout)));
  // Step 1.45, row S14: the way back from a pane, a float, or the dock that stopped, by the place's name.
  const hereName = layout === "record" ? placeName : (placeHere?.back ?? placeHere?.name ?? placeName);
  const backHere = `Back to ${hereName}`;
  // Swap, from either column. Untraded, it puts the work in the middle, opening it if it was tucked. Traded, it puts
  // the work back at the side. Either way the choice is kept for next time.
  const trade = () => {
    const next = !traded;
    setMiddle(next);
    tradeKept.write(user, next);
    if (next) {
      setSideOpen(true);
      setPane(true);
    }
  };
  // Step 1.35, row A1: one act on the chat. Nothing changes its size by itself, row S10.
  const chatDo = (e: ChatEvent) => {
    // A phone has no columns, row S16, so its chat has one size. Nate's pick on phone-chat-layer, Dec 8: there it is its
    // own screen, so the pane closes as it opens. One layer at a time.
    const fit = (s: ChatState) => (phone && s.open && s.size !== "side" ? { ...s, size: "side" as const } : s);
    const next = fit(chatStep(standing.current.chat, e));
    if (e.type === "clear") dropAsks(standing.current.chat.talk);
    setCameBack(false);
    // Row S26: the chat takes the stage, so a work traded to the middle goes back to the side first.
    if (next.open && next.size !== "side" && traded) trade();
    if (phone && next.open) setPane(false);
    // Row W2: in the side pane the chat is on the Work tab, one stream with the work.
    if (!phone && next.open && next.size === "side") {
      setPaneTab("work");
      setPane(true);
    }
    setDockAnswer(null);
    // Step 1.42: a save in hand ends when the chat closes.
    if (!next.open) setSaving(null);
    setChat((s) => fit(chatStep(s, e)));
  };
  // Step 2.23: each ask from before a reload, once, as the page comes back.
  // Step 2.24: and what was still being answered in a chat this tab took up, from a tab that is gone.
  const pickedUp = useRef(new Set<string>());
  useEffect(() => {
    for (const p of toPickUp) {
      if (pickedUp.current.has(p.turn)) continue;
      pickedUp.current.add(p.turn);
      void (async () => {
        const t = await askedAgain(port, asking, p.turn);
        if (t) ended(p, t);
        else cutOff(p);
      })();
    }
  });
  // Step 2.24, row S8: a chat that was not saved stays on this device when its tab goes, and waits at the dock of the next.
  useOpenChats({
    off: noChat,
    store: mine,
    user,
    was: door?.was,
    chat,
    pending,
    asks: keeper.now,
    take: (c) => {
      setChat({ ...c.chat, open: false });
      setPending((all) => [...all, ...c.asks.filter((a) => !all.some((p) => p.turn === a.turn))]);
      setToPickUp(c.asks);
    },
    // What was being answered in it is that tab's too. It is not stopped: that tab waits for it.
    empty: (talk) => {
      for (const p of pending) if (p.talk === talk) notOurs.current.add(p.turn);
      setPending((all) => all.filter((p) => p.talk !== talk));
      setChat((s) => (s.talk === talk ? { ...emptied(s), open: false } : s));
    },
  });
  // Step 1.42, Save. Nate's answers of Dec 8, kept in docs/build/rulings/2026-12-08-save-answers.md, and row S7e.
  // What a save or a clear leads to: a new chat, or a kept chat opened, and on to as record when the Kept tab asked it.
  const proceed = (after?: Then) => {
    setSaving(null);
    if (!after) return;
    if (after.kind === "new") return setChat(emptied);
    chatDo({ type: "load", chat: after.chat });
    if (after.record) setSaving({ step: "record", lines: after.chat.lines, kept: after.chat.id });
  };
  // Save, from the chat's head or the line where a chat waits. A closed chat opens at the last size used, to be saved.
  const openSave = () => {
    if (!chat.open) chatDo({ type: "open" });
    setSaving({ step: "choose" });
  };
  const saveAsChat = (name: string, after?: Then) => {
    const id = newChatId();
    keepChats([{ id, name, at: new Date().toISOString(), lines: chat.lines, talk: chat.talk }, ...keptChats]);
    setChat((s) => chatStep(s, { type: "keep", id, name }));
    proceed(after);
  };
  // As record: the thread opens in its float, and the chat it came from is gone from the dock and from the Kept tab.
  const savedAsRecord = (thread: Ref, from: { kept: string | null }, after?: Then) => {
    if (from.kept) keepChats(keptChats.filter((c) => c.id !== from.kept));
    setChat(emptied);
    floats.openTalk(thread);
    proceed(after);
  };
  // New chat. Nate's answer on save-new-chat: with lines not saved, it asks first. Otherwise it just starts.
  const newChat = () => (chatUnsaved(chat) ? setSaving({ step: "first", after: { kind: "new" } }) : proceed({ kind: "new" }));
  // A kept chat, from the Kept tab. His answer on save-kept-reopen: it becomes the chat again. With another not saved, it
  // asks first. His answer on save-kept-to-record: the Kept tab offers as record too, with the same preview and picker.
  const openKept = (c: KeptChat, record?: true) => {
    const then: Then = record ? { kind: "open", chat: c, record } : { kind: "open", chat: c };
    if (chatUnsaved(chat)) {
      if (!chat.open) chatDo({ type: "open" });
      return setSaving({ step: "first", after: then });
    }
    proceed(then);
  };
  // Removed only after he says so, in the Kept tab. A kept chat that is the chat now leaves the dock too.
  const removeKept = (c: KeptChat) => {
    keepChats(keptChats.filter((k) => k.id !== c.id));
    if (chat.kept?.id === c.id) {
      dropAsks(chat.talk);
      setChat(emptied);
    }
  };
  const chatOver =
    saving?.step === "choose" ? (
      <ChatSaveChoose kept={!!chat.kept} onChat={() => setSaving({ step: "keep", ...(saving.after ? { after: saving.after } : {}) })} onRecord={() => setSaving({ step: "record", lines: chat.lines, kept: chat.kept?.id ?? null, ...(saving.after ? { after: saving.after } : {}) })} onBack={() => setSaving(null)} />
    ) : saving?.step === "keep" ? (
      <ChatSaveAsChat lines={chat.lines} onSave={(name) => saveAsChat(name, saving.after)} onBack={() => setSaving(null)} />
    ) : saving?.step === "record" ? (
      <ChatSaveAsRecord t={talk} agent={agent.name} lines={saving.lines} tray={context.selection} people={threadPeople} onSaved={(th) => savedAsRecord(th, { kept: saving.kept }, saving.after)} onBack={() => setSaving(null)} />
    ) : saving?.step === "first" ? (
      <ChatSaveFirst
        onChat={() => setSaving({ step: "keep", after: saving.after })}
        onRecord={() => setSaving({ step: "record", lines: chat.lines, kept: null, after: saving.after })}
        onClear={() => {
          dropAsks(chat.talk);
          setChat(emptied);
          proceed(saving.after);
        }}
        onBack={() => setSaving(null)}
      />
    ) : null;
  const chatAt = chat.open && !phone && chat.size !== "side" ? chat.size : null;
  const chatInPane = chat.open && !phone && chat.size === "side";
  // Nate's pick on phone-chat-layer, Dec 8: on a phone the open chat is its own screen, with a draft as the work's card.
  const chatScreen = chat.open && phone;
  // Nate's pick on full-back: "The place's name. "Back to Needs you"". The Brief is Needs you, as the rail names it.
  const chatPlace = layout === "brief" ? home.name : placeName;
  // Nate on Dec 5: "The Stage always has a swap button too." On a Canvas it has none: a Canvas never goes to the side.
  // Step 1.35, row S26: with the chat at the stage, Swap puts the chat in the side pane, and the stage comes back.
  const stageSwap = chatAt ? <SwapButton at="stage" onSwap={() => chatDo({ type: "swap" })} /> : !traded && layout !== "canvas" ? <SwapButton at="stage" onSwap={trade} /> : null;
  // Step 1.10. Every row and figure opens a float from where it was clicked. Row S2: the layout under it stays.
  // Step 1.58, Lines' door 20: one that names a place of the app's own goes there, as a rail item does, and asks the
  // place's surface to open what it names. A placeRef that names no place of the app's opens a float, which says so.
  const open = (r: Ref, from?: DOMRect) => {
    // Step 2.14: a page of Settings, by pageRef.
    if (isPage(r)) return places.go(pagePlace(r.id));
    const to = isPlace(r) ? placeNamed(given, r) : null;
    if (!to) return floats.open(r, from);
    goTo(to);
    if (r.open && to.surface) surfaces?.[to.surface]?.open?.(r.open);
  };
  // Ask on a card puts the card in the tray and takes you to the ask box. Step 1.29: on a phone, its sheet.
  const ask = (card: FeedCard) => {
    if (!tray.has(card)) tray.toggle(card);
    toAsk();
  };
  // Row A15: Start a thread takes the tray's records, and the person picks the people, in the new thread's float.
  const startThread = (records: Ref[]) => {
    // Row S7a, Nate's ruling of Dec 7: words not sent are never thrown away. A draft is named by what it is about, so
    // starting a thread from the same records again opens the same draft, with its words.
    const id = `new-${records.map((r) => `${r.app}.${r.type}.${r.id}`).join("+")}`;
    // What another tab started joins this tab's, so neither writes over the other's.
    const next = { ...readThreadDrafts(draftsHome), ...threadDrafts, [id]: records };
    keepThreadDrafts(draftsHome, next);
    setThreadDrafts(next);
    floats.open({ app: "wx", type: "new-thread", id, label: "A new thread" });
  };
  // Step 1.45, row S14: a Canvas place's surface, the app's own, with its own boundary. Its way back is the place's.
  const surface = placeHere?.surface ? surfaces?.[placeHere.surface] : undefined;
  const surfaceGuard = { back: away, plant: plant ? plant("surface") : null };
  // Step 1.47, row J10: the draft on the stage. An agent's, or, on a place that opens one, a new one typed by hand.
  const placeDraft: PlacedDraft | null = placeHere?.draft && draftSurfaces?.[placeHere.draft] ? { shape: placeHere.draft, value: draftSurfaces[placeHere.draft]?.empty, by: null, model: false, changed: false, at: places.place } : null;
  const draftShown = placed[places.key] ?? placeDraft;
  const draftSurface = draftShown ? draftSurfaces?.[draftShown.shape] : undefined;
  const saidNow = said === DRAFT_SHOWS && !placed[places.key] ? null : said;
  // Accepted or cleared, it is gone from its place, and a person who was brought to it goes back to where they asked.
  const doneWithDraft = (d: PlacedDraft) => {
    const key = placeKey(d.at as Place);
    setDraftAt(key, null);
    if (d.from && places.key === key) places.go(d.from as Place);
  };
  // Accept is the person's own act, a click, and it calls the app's seam. The draft is parsed again first, since the person
  // may have changed it, and a problem is said on the frame. The draft stays until the seam takes it.
  const acceptDraft = async () => {
    if (!draftShown || !draftSurface) return;
    const fit = draftSurface.parse(draftShown.value);
    if ("problem" in fit) return setDraftProblem(`It does not fit ${draftSurface.what} yet: ${fit.problem}.`);
    const asks = draftSurface.accept(fit.value);
    if ("problem" in asks) return setDraftProblem(asks.problem);
    setDraftBusy(true);
    const o = await answered(engine.act({ request: request(asks.action, asks.targets, asks.inputs ?? {}), caller: { ...asking, how: "click", where: "web" } }), () => {
      setDraftBusy(false);
      setDraftProblem(STILL_OUT);
    })
      .catch(() => null)
      .finally(() => setDraftBusy(false));
    if (!o) return setDraftProblem(NO_ANSWER);
    if (o.outcome === "refused") return setDraftProblem(textOf(o.why));
    doneWithDraft(draftShown);
    showWork(o);
    if (o.outcome === "asks") {
      setSaid(`It asks first: ${textOf(o.proposal.says)}. It waits for a yes.`);
      return;
    }
    setSaid(`Done by you. ${textOf(o.result.says)}`);
  };
  // Step 2.22: where a form that holds words is: on its card, while the Brief has it, or on its record's own page.
  // Step 2.29: nor one that was sent and waits for a yes. Its words are kept, and they are not "not sent".
  const formHere = (on: Ref, action: string) => waitsOn(waitingCard, on) || (layout === "brief" ? cardWithForm(feed, marks, on, action) !== null : layout === "collection" ? listKey === floatKeyOf(listOfGroup(on)) : layout === "record" && atKey === floatKeyOf(on));
  const openForm = (on: Ref, action: string) => {
    // Step 2.20: one for ticked rows is on its list's own place.
    const list = placeOfList(given, listOfGroup(on));
    if (list) return goTo(list);
    const id = cardWithForm(feed, marks, on, action);
    if (id === null) return places.go({ layout: "record", of: { app: on.app, type: on.type, id: on.id } });
    goTo(home);
    // Step 2.65: one thing at a time goes to where a person is said to be.
    if (oneOffered && oneNow) setHere(id);
    bringUp(id);
  };
  const waitingDrafts: RailItem[] = Object.entries(placed)
    .filter(([key]) => key !== places.key)
    .map(([key, d]) => ({ id: `draft-${key}`, glyph: "✎", label: `${sentence(article(draftWhat(d.shape)))}, not accepted yet`, onSelect: () => places.go(d.at as Place) }));
  const draftOnStage =
    draftShown && draftSurface ? (
      <DraftFrame
        draft={draftShown}
        surface={draftSurface}
        problem={draftProblem}
        busy={draftBusy}
        onChange={(value) => setDraftAt(places.key, { ...draftShown, value, changed: true })}
        onAccept={() => void acceptDraft()}
        onClear={() => doneWithDraft(draftShown)}
        guard={surfaceGuard}
      />
    ) : null;
  const brief = home.brief;

  // Step 2.24, rows S8 and S20: where the person is, kept for a new tab and for their other devices, and the last place, offered.
  const spotName = onPage ? null : layout === "brief" ? home.name : layout === "record" ? (view?.title ?? null) : placeName;
  const leftOff = useLeftOff({
    local,
    tab,
    user,
    follow: followOf(following, "visits"),
    spot: spotOf(places.place, spotName, { project: project?.id, run: work.following, work: pane && paneTab === "work" }),
    here: { ...places.place, project: project?.id },
    may: inTheirs(project),
    has: { pages: !!pages, lists: !!engine.rows },
  });
  const projectOfVisit = (p: Visited) => otherProject(p.project, project);
  /** Goes there, with the run that was followed and the pane that stood open. A phone's pane would cover the place, so there it stays closed. */
  const goToVisit = (p: Visited) => {
    const beside = !!p.work && !phone;
    if (p.project !== undefined && project && p.project !== project.id) {
      // The page starts again in that project, and finds this in the tab, as after a reload.
      const there = hereStore(tabStore(window.sessionStorage, p.project, joinsBefore(projects, p.project)));
      return projectHere?.go(p.project, placeOfVisit(p), () => there.write(user, { ...(beside ? { pane: true } : {}), ...(p.run ? { run: p.run } : {}) }));
    }
    // Only once they are on their way: a page that holds words not saved may ask first, and they may stay.
    return places.go(placeOfVisit(p), () => {
      stageEl()?.focus({ preventScroll: true });
      if (p.run) work.follow(p.run);
      if (!beside) return;
      setPaneTab("work");
      setPane(true);
    });
  };
  /** The button that was pressed goes with the line, so the page takes the focus, and Tab goes on from there. */
  const closeOffer = () => {
    stageEl()?.focus({ preventScroll: true });
    leftOff.close();
  };
  // His pick on offer-where, Dec 27: "Over the page". It has room for a long name there, and it is in one place on every device.
  const offered = leftOff.offer;
  const offer = offered ? <Offer place={offered} on={leftOff.on} project={projectOfVisit(offered)} onGo={() => goToVisit(offered)} onClose={closeOffer} /> : null;

  /** Where what waits for a yes is. */
  const toWork = () => {
    setPaneTab("work");
    setPane(true);
  };

  const stage = {
    brief: feed ? (
      <Brief
        app={app.name}
        feed={feed}
        marks={marks}
        setMarks={stampedBy(setMarks, feed)}
        // Door 12: a null checked is the app's own choice, kept. Only a Brief with no words of the app's falls back.
        checked={brief ? brief.checked : app.name}
        greeting={greet()}
        lastChecked={clock(feed.asOf)}
        stale={brief?.stale ?? null}
        note={home.note}
        above={offer}
        onCall={call}
        waits={waitingCard?.card ?? undefined}
        onUnfile={unfile}
        onAsk={ask}
        onOpen={open}
        // Row F1: the person looking. A card that waits on them leads with Open it.
        me={person.id}
        tray={tray}
        pin={{ has: (card) => (card.about[0] ? rail.has(card.about[0]) : false), toggle: (card) => (card.about[0] ? rail.toggle(card.about[0]) : undefined) }}
        filter={{ value: briefFilter, set: setBriefFilter }}
        calm={{ now: live.feed?.calm ?? null, drop: live.ask.drop }}
        split={chatAt === "split" ? { only: briefOnly, onOnly: setBriefOnly } : undefined}
        undo={cardUndo}
        // Row S7e: the lines that name this person. Answering one opens its channel, replying to it.
        one={
          oneOffered
            ? {
                on: oneNow,
                set: (on) => {
                  setOneNow(on);
                  onesKept.write(user, on);
                },
                undo: cardUndo,
                toWork,
              }
            : undefined
        }
        named={{
          lines: namedOf(talk.heard),
          answer: (l, from) => {
            const on = "record" in l.to ? l.to.record : threadOfLine(app.id, talk.heard, l);
            if (on) floats.openTalk(on, from, l.id);
          },
          thread: (l) => threadTitleOf(app.id, talk.heard, l),
          gone: (l) => goneOf(talk.heard, l),
        }}
        // Row F11: where you are, kept with the place for this tab, row S20.
        here={{ at: here, set: setHere }}
        // Row S10, Nate's answer on first-usage: "Yes, Do this first and Later both, on the device, sent nowhere".
        // A card's press is kept on what it is about. A line's, on its record or its thread.
        use={(did, what) => {
          const target = "card" in what ? what.card.about[0] : "record" in what.line.to ? what.line.to.record : threadOfLine(app.id, talk.heard, what.line);
          if (target) tally(did, target);
        }}
      />
    ) : live.feedFailed ? (
      <Noted note={home.note}>
        <NotRead says="The feed could not be read." again={live.ask.feed} />
      </Noted>
    ) : (
      <>
        <StripRoom />
        <p className="m-0 text-text-2">Reading the feed.</p>
      </>
    ),
    collection:
      channelsHere && placeHere?.channels ? (
        // Row S7e: the Channels place, a Collection with the tree beside it. Each row opens its channel or thread as a float.
        <ChannelsPlace
          heard={talk.heard}
          me={person.id}
          tree={{ top: placeHere.channels.top, records: recordsOf(itemList) }}
          open={(r, from) => floats.openTalk(r, from)}
          // Step 1.24: the mount keeps which filter is on, so the filter icon's menu shows the same one.
          filter={talkFilter}
          onFilter={setTalkFilter}
        />
      ) : (
        // Row S5, Nate's answer on orders-filters, Dec 6: "Take them off until a port owns them". Filters and picking that
        // did nothing were a dead end. Step 2.20: an app that answers a page of rows owns them, and says which it has.
        <LongList
          store={rows}
          // Step 1.52, Lines' door 10: a list with no rows says so, in the app's words.
          empty={placeHere?.empty ?? EMPTY_LIST}
          acts={{
            on: listRef,
            actions: (on) => engine.actions(asking, on),
            act: actOnTicked,
            asks: waitsOn(waitingCard, listRef) ? (waitingCard?.says ?? null) : null,
            toWork,
            actOnGroup,
            groupAsks: (on) => (waitsOn(waitingCard, on) ? (waitingCard?.says ?? null) : null),
            undo: (did) => undoRuns(did.runs.map((r) => r.id)),
          }}
          onSet={places.setList}
          onOpen={open}
        />
      ),
    // Step 2.51: work that moves through steps the app names. The time in the address is where it is shown, and nothing can be done to it there.
    flow: (
      <FlowPlace
        key={places.key}
        store={flows}
        name={placeName}
        empty={placeHere?.empty}
        time={places.place.time ? Date.parse(places.place.time) : null}
        onTime={(t) => places.setTime(t === null ? null : new Date(t).toISOString())}
        way={flowWay}
        onWay={(way) => {
          setFlowWay(way);
          flowWays.write(user, way);
        }}
        seen={leftOff.seen}
        onOpen={open}
      />
    ),
    canvas: surface ? (
      <CanvasFrame app={surface.owner} what={surface.what} css={surface.css ?? ""} parts={surface.parts} guard={surfaceGuard}>
        {surface.body}
      </CanvasFrame>
    ) : (
      <p className="m-0 text-text-2"><Sentences words="Nothing is drawn here. The app gives no surface for this place." /></p>
    ),
    // Row W2: the Run layout lists pieces of work over time, newest first, each one opening in the pane.
    run: (
      <RunFrame
        runs={
          work.runs.length ? (
            [...work.runs].reverse().map((r) => (
              <Card key={r.id} data-run={r.id}>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <StageTag stage={r.stage} />
                  {r.trouble.trouble === "stale" ? <Tag tone="caution">Stale</Tag> : null}
                  {r.trouble.trouble === "interrupted" ? <Tag tone="caution">Interrupted</Tag> : null}
                </div>
                <div className="grid gap-px">
                  <p className="m-0 font-label wrap-anywhere">
                    <Said s={r.title} />
                  </p>
                  <RunLine line={r.line} heard={r.heard} />
                </div>
                {r.trouble.trouble === "partly-failed" ? (
                  <p className="m-0 text-text-2">
                    <Sentences words={`${r.trouble.done} done, ${r.trouble.failed} failed. ${r.trouble.kept}`} />
                  </p>
                ) : null}
                <div>
                  <Button
                    tone="quiet"
                    edge="start"
                    onClick={() => {
                      work.follow(r.id);
                      // As an ask does, row S15: what it shows is on the Work tab, never behind Kept.
                      setPaneTab("work");
                      setPane(true);
                    }}
                  >
                    {/* Step 2.24: a reload brings the pane back, so the list says which one it is on. Step 2.33: a phone calls the pane Work. */}
                    {pane && paneTab === "work" && work.following === r.id ? `In ${phone ? "Work" : "the pane"} now` : `Show it in ${phone ? "Work" : "the pane"}`}
                  </Button>
                </div>
              </Card>
            ))
          ) : work.runsKnown === "failed" ? (
            <NotRead says="The runs could not be read." again={() => void refreshRuns()} />
          ) : work.runsKnown ? (
            // Step 2.22: the app's own words, as a Collection has. The base's named a dock that may not answer and cards an app may not have.
            <p className="m-0 text-text-2"><Sentences words={placeHere?.empty ?? "No runs yet. Each one shows here once it starts."} /></p>
          ) : null
        }
      />
    ),
    record: recordWaiting ? (
      <>
        {recordWaiting.state === "reading" ? <StripRoom /> : null}
        <WaitingRecord waits={recordWaiting} away={away} />
      </>
    ) : view ? (
      <RecordFrame
        view={view}
        history={history}
        onOpen={open}
        away={away}
        layers={{ ids: places.place.open ?? NO_LAYERS, set: places.setOpen }}
        // Row S7e: the full record opens its channel, as Nate's pick said: "In its record's float and full record".
        talk={hasChannel(engine, view.ref) ? { open: (from) => floats.openTalk(view.ref, from) } : undefined}
        actions={(end, again) => <RecordActions key={atKey} on={view.ref} actions={recordActions} act={actOnRecord} asks={waitsOn(waitingCard, view.ref) ? waitingCard?.says : null} toWork={toWork} end={end} again={again} />}
      />
    ) : recordGone ? (
      // Row S7e: a gone record's place says so, with the name its talk still knows, and opens its channel read only.
      <GoneRecord name={goneTalk?.on.label} says={read?.says} away={away} talk={goneTalk ? { open: (from) => floats.openTalk(goneTalk.on, from) } : undefined} />
    ) : readHere === "unread" ? (
      <UnreadRecord
        away={away}
        again={() => {
          setRead(null);
          setRecordTry((n) => n + 1);
        }}
      />
    ) : (
      <>
        <StripRoom />
        <p className="m-0 text-text-2">Reading the record.</p>
      </>
    ),
  } satisfies Record<LayoutId, unknown>;

  // Row S27: what this person kept, for Find anything: pins, the tray, Later, and the floats open now. And the places.
  const kept2: Kept[] = [
    ...pins.map((ref) => ({ ref, where: "Pinned" })),
    ...context.selection.map((ref) => ({ ref, where: "In the tray" })),
    ...laterOf(feed, marks),
    ...floats.floats.map((f) => ({ ref: f.ref, where: "Open now" })),
    // Row S28: Find anything finds a note by its words.
    ...notes.map((n) => ({ ref: noteRef(n), where: "Note", line: n.words })),
  ];
  const findPlaces: FindPlace[] = [
    // The app's places, in its order. Row S7e: the Channels place. Row S27: Find finds it by its hidden words too.
    ...given.map((p) => ({ id: p.id, label: p.find ?? p.name, ...(p.channels ? { also: CHANNELS_ALSO } : {}), go: () => goTo(p) })),
    // Step 1.23, planning's lean, asked as find-settings: Find finds Settings, which opens in the rail.
    { id: "settings", label: "Settings, in the rail", also: ["look", "mode", "spacing", "dark", "light", ...(app.basicAndDetail ? ["basic", "detail"] : [])], go: showSettings },
    // Step 2.14: Settings' own pages, each by its name.
    ...pagesFound(pages, places.go),
  ];

  // Row S1, Nate's pick on Dec 5: the app's own places get a group of their own, above Pinned. Nate's Dec 7 handoff: a
  // phone's top row draws the same two lists, so the rail and the top row never disagree. Row S7e: the Channels place is
  // one of them. Talk is never a count, row L4.
  const placeItems: RailItem[] = [...railItems(given, "places", places.key, normal, goTo)];
  // Row S7a: what this person pinned, and only that. A pin, clicked in the rail, goes to its place, and Back comes back.
  // Each one comes out by its ×, or its menu.
  const pinItems: RailItem[] = pins.map((r) => ({
    id: `pin-${r.app}-${r.type}-${r.id}`,
    label: r.label,
    glyph: "•",
    current: isPlace(r) || isPage(r) ? placeKeyOf(r) === places.key : !isNote(r) && places.key === placeKey({ layout: "record", of: r }),
    // Row S28, Nate's answer: "Open the note as a float, with a link to its thing"
    // Step 1.58, door 20: a pinned place goes to the place.
    onSelect: () => (isNote(r) ? floats.open(r) : isPlace(r) || isPage(r) ? open(r) : places.go({ layout: "record", of: r })),
    unpin: () => rail.toggle(r),
    // Row S7e, Nate's pick on channel-more-ways: a pin's menu offers Open its channel.
    on: r,
  }));
  // Step 1.27: a pin's tab carries its Unpin, for the menu a press and hold opens, as the rail's pin row does.
  const tabOf = (i: RailItem, pin = false) => ({ id: i.id, label: i.label, onSelect: i.onSelect, near: i.near, ...(i.current ? { current: true } : {}), ...(pin ? { pin } : {}), ...(pin && i.unpin ? { unpin: i.unpin } : {}) });

  // Step 2.24: a place under Current work has no tab, so on a phone nothing in the top row said where the person was. Its name is there
  // while they are on it, marked.
  const workItems: RailItem[] = railItems(given, "current", places.key, normal, goTo);

  // Step 1.35: the chat itself, the same at every size. A draft it made is the work's own card, row A3. In the pane the
  // work's card is just below the chat, one stream, row W2, so the chat shows the card only at the stage, and on a
  // phone's chat screen, where the pane is closed. Step 1.45, row S14: it is the dock's, so the dock's boundary guards
  // it wherever it is drawn, and its way back closes it.
  const chatBack: WayBack = { label: backHere, go: () => chatDo({ type: "close" }) };
  const chatPanel = (
    <Stopped region="dock" back={chatBack}>
      <ChatPanel
        state={chat}
        agent={agent.name}
        speaker={plan ?? undefined}
        words={chatWords}
        onEvent={chatDo}
        phone={phone}
        onSave={openSave}
        onNew={newChat}
        arriving={answering?.chat && answering.talk === chat.talk ? { live: arrives, turn: answering.turn, by: answering.by } : undefined}
        waits={(p) => (work.proposal?.id === p.id && work.proposal.review.state === "waiting") || openAsks.some((a) => a.kind === "yes-no" && a.proposal.id === p.id)}
        onAgain={(words) => void sendAsk(words)}
        over={chatOver}
        capped={chatInPane}
        proposal={(p) =>
          (chatAt || chatScreen) && work.proposal && work.proposal.id === p.id ? (
            <>
              <ProposalCard
                proposal={work.proposal}
                busy={work.busy}
                onDecide={(yes) => void decide(yes)}
                onOpen={open}
              />
              {work.notDone ? <NotDone says={work.notDone} /> : null}
            </>
          ) : null
        }
      />
    </Stopped>
  );
  // Step 1.35: what the dock's line says before its own words. A chat that
  // waits, with Open and Clear, row A1. A fired ask's draft, with Open, row S15.
  const lineButton = "wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-1 text-text hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]";
  // Step 2.23: while the dock shows an answer that waits there, it does not say too that a chat waits.
  // Step 2.55: with nobody to answer in it, the chat has stepped away, so the line offers no way to it.
  const answerHere = noChat || chat.open || !chat.lines.length ? null : dockAnswer;
  const chatStands = !noChat && chatWaits(chat);
  const dockAside = answerHere ? null : chatStands ? (
    <ChatWaits about={firstAsk(chat.lines, 32)} onOpen={() => chatDo({ type: "open" })} onSave={openSave} onClear={() => chatDo({ type: "clear" })} />
  ) : draftReady && openAsks.length && !pane ? (
    <span data-draft-ready="">
      {"A draft is ready. "}
      <button
        type="button"
        data-draft-open=""
        className={lineButton}
        onClick={() => {
          setPaneTab("work");
          setPane(true);
          setDraftReady(false);
          askSheet.hide();
        }}
      >
        Open
      </button>{" "}
    </span>
  ) : undefined;

  // Step 1.45, row S14: the place on the stage, with its own boundary. A new place is a new boundary, so its way back,
  // which goes to another place, draws that one fresh.
  const placeOnStage = (
    <Stopped key={places.key} region="stage" back={away} plant={plant ? plant("stage") : null}>
      {onPage ? <PageFrame page={page} away={away} /> : <Noted note={layout === "brief" ? undefined : placeHere?.note} above={layout === "brief" ? null : offer}>{waitsAt(placeHere) ? <WaitsLine waits={waitsAt(placeHere)} /> : (draftOnStage ?? stage[layout])}</Noted>}
    </Stopped>
  );
  const benchAt: BenchAt = { layout, go };
  // Step 1.45, row S14: the dock's way back closes the chat, or a phone's ask sheet, back to the place.
  const outputBack: WayBack = { label: backHere, go: () => work.open(null) };
  const dockBack: WayBack = { label: backHere, go: () => (chat.open ? chatDo({ type: "close" }) : askSheet.hide()) };

  // The shell's regions, as built. A prototype frame gets them as they are, and the pane in parts.
  const regions: Omit<ShellProps, "pane"> = {
    layout,
    rail: (
      <MountRail
        app={app}
        project={projectHere}
        late={door ? late : undefined}
        needsYou={{ id: "needs", label: home.name, glyph: "!", ...(decisions ? { count: decisions } : {}), current: layout === "brief", onSelect: () => goTo(home) }}
        places={placeItems}
        pinned={pinItems}
        used={used}
        today={today}
        // Row S10: what is pinned or open now is in reach already, so it is not suggested. Step 1.101: the pins were left out.
        // Step 2.53: and every record that has a place of its own in the rail. Before, only the first one was, by the way it was asked for.
        inReach={[...pins, ...ownRecords, ...(recordAt ? [recordAt] : []), ...floats.floats.map((f) => f.ref)]}
        open={open}
        current={workItems}
        floats={floats}
        phone={phone}
        threadDrafts={threadDrafts}
        waitingDrafts={waitingDrafts}
        formHere={formHere}
        openForm={openForm}
        settingsRow={{ count: pagesCount(pages), current: onPage }}
        footed={!!foot}
      />
    ),
    // Row S15, Dec 4: "One control: with the strip there, the top bar's Show the pane goes." On a phone, the tabs open it.
    top: (
      <TopBar crumb={crumbOf(app.name, onPage ? "Settings" : app.section, placeName)}>
        <FindButton />
        {stageSwap}
      </TopBar>
    ),
    glance: (
      <GlanceStrip
        figures={figures}
        reading={live.figures === null}
        again={live.glanceFailed ? live.ask.glance : undefined}
        rooms={glanceRooms}
        onOpen={open}
        open={glanceOpen}
        onFold={(next) => {
          setGlanceOpen(next);
          glanceKept.write(user, next);
        }}
      />
    ),
    // Step 1.35, row A1: Split puts the chat where the place's main content was and the content beside it, row S16. Full
    // is the chat alone, with the way back. Otherwise the place, as it was.
    stage: chatAt === "split" ? <ChatSplit chat={chatPanel} side={placeOnStage} /> : chatAt === "full" ? <ChatFull chat={chatPanel} place={chatPlace} onBack={() => chatDo({ type: "swap" })} /> : placeOnStage,
    chatAt,
    phoneChat: chatScreen ? chatPanel : null,
    noChat,
    hasFlow,
    hasOne: oneOffered,
    micKey,
    steps: { canBack: places.canBack, canForward: places.canForward, onBack: places.back, onForward: places.forward },
    floats: (
      <>
        <FloatLayer f={floats} traded={traded} />
        {/* Row S23: right click, anywhere in the shell. Its one new action is Clear all floats. */}
        <RightClick f={floats} open={open} read={readRecord} />
        {/* Row A8, step 1.72: a key that holds the mic, from anywhere in the page. */}
        <MicKeyListener id={micKey} />
        {host ? <WindowKeyListener host={host} /> : null}
        {/* Row S27: Find anything. What this person kept and the app's places, here. The app's records, through the seam. */}
        <FindAnything
          app={app.name}
          kept={kept2}
          places={findPlaces}
          search={(words, signal) => engine.search(asking, words, signal)}
          use={(r) => used.filter((u) => u.target.type === r.type && u.target.id === r.id).length}
          open={(r, keep) => floats.openFound(r, keep)}
          tray={trayOf}
          // Row S7e, Nate's pick on channel-more-ways: Shift Enter opens a result's channel. Row S27: a line found by its
          // words opens its channel at that line, as Find opens what it found.
          talk={{ has: (r) => hasChannel(engine, r), open: (r, at) => (at ? floats.openFound(r, at.keep, at.line) : floats.openTalk(r)) }}
          ask={(words) => {
            setAskText(words);
            window.requestAnimationFrame(toAsk);
          }}
          per={findPer}
          last={lastInFind(leftOff, projectOfVisit)}
          onLast={(id) => {
            const p = leftOff.last.find((v) => visitKey(v) === id);
            if (p) goToVisit(p);
          }}
        />
        {work.opened ? (
          <Stopped region="float" back={outputBack}>
            <OutputFloat output={work.opened} onClose={() => work.open(null)} />
          </Stopped>
        ) : null}
      </>
    ),
    dock: (
      <Stopped region="dock" back={dockBack} plant={plant ? plant("dock") : null}>
        <div className="grid gap-2 pb-1 max-desk:pb-0">
          <Tray context={shown} onChange={changeTray} start={anyoneElse ? startThread : undefined} />
          <AskBox
            value={askText}
            onChange={(v) => {
              setAskText(v);
              setRefused(null);
              setSaid(null);
              // The answer stays in the chat, and the line says that a chat waits.
              setDockAnswer(null);
            }}
            onAsk={(t) => void sendAsk(t)}
            refused={refused}
            // Step 1.35, row A1: the toggle for the chat, and Esc steps it down while it is open.
            chat={noChat ? undefined : { open: chat.open, onToggle: () => chatDo(chat.open ? { type: "close" } : { type: "open" }) }}
            onEscape={chat.open ? () => chatDo({ type: "down" }) : undefined}
            aside={dockAside}
            // Step 1.35: on a phone the box's own words carry the line, in the same order.
            line={answerHere ? (answerHere.cut === "stopped" ? CHAT_WORDS.stopped : answerHere.cut ? CHAT_WORDS.wasCut : CHAT_WORDS.ready) : chatStands ? CHAT_WORDS.waits : draftReady && openAsks.length && !pane ? "A draft is ready." : (saidNow ?? undefined)}
            // On a phone the box names what it is about: the place's scope, unless the person took it away.
            about={shown.scope[0]?.label}
            // Step 1.32: with no plug, the box says so in words, row J10.
            note={saidNow ?? (noAgentHere ? noAgentNote(noAgent, !!engine.read, who === "nobody") : undefined)}
            who={inWindow ? { says: whoWords(who, port.plug !== "none"), onChoose: inWindow.choose } : undefined}
            // Step 2.32: and with no plug and no reader of the app's own, nothing can answer, so the box is quiet.
            closed={nobody}
            // Step 2.23: an answer to a fired ask, as its words come, and one that does not fit the line.
            live={answering && !answering.chat ? { live: arrives, turn: answering.turn } : undefined}
            quiet={cameBack}
            answer={
              answerHere
                ? {
                    words: answerHere.words,
                    cut: answerHere.cut,
                    why: answerHere.why,
                    onRead: () => {
                      askSheet.hide();
                      chatDo({ type: "open" });
                    },
                    ...(answerHere.cut === "lost" ? { onAgain: () => void sendAsk(answerHere.ask) } : {}),
                  }
                : undefined
            }
            // Step 1.34, row A1: while the agent works on an ask, the line says so, with Stop.
            onStop={pending.length > 0 && portStatus?.stage === "working" ? () => void port.cancel(asking, portStatus.turn) : undefined}
            // Step 1.29: on a phone the tray lives in the ask sheet, every chip with its x, and Start a thread with it.
            tray={{ context: shown, onChange: changeTray, start: anyoneElse ? startThread : undefined }}
          />
        </div>
      </Stopped>
    ),
    // A phone's top row: Needs you with its count, which stays put at the left, then the places, then the pins. Runs is
    // in the rail's Current work. The work is the bottom row's right corner.
    tabs: <PhoneTabs tabs={[{ id: "needs", label: home.name, ...(decisions ? { count: decisions } : {}), home: true, current: layout === "brief", onSelect: () => goTo(home) }, ...placeItems.map((i) => tabOf(i)), ...workItems.filter((i) => i.current).map((i) => tabOf(i)), ...pinItems.map((i) => tabOf(i, true))]} />,
  };
  // Row S15: where the work is, for the tucked strip, and how many things wait for a yes. Step 1.32: what waits is the
  // port's open asks.
  // Step 1.88: and a proposal a person's own click left waiting, which the port never asked for. The pane holds it, so its
  // strip says so and counts it, as it does an ask's.
  const seamWaits = work.proposal?.review.state === "waiting" && !openAsks.some((a) => a.kind === "yes-no" && a.proposal.id === work.proposal?.id);
  const waiting = openAsks.length + (seamWaits ? 1 : 0);
  const paneStatus = waiting ? "Waits for a yes" : work.run ? stageWords[work.run.stage] : "Nothing yet";
  // Step 1.45, row S14: the pane's way back closes it, back to the place.
  const paneBack: WayBack = { label: backHere, go: () => setPane(false) };
  // Step 1.88: the last ask's words stand over its own work alone. With other work in the pane, they would say it was asked for.
  const askedHere = asked && (asked.outcome?.outcome === "done" ? asked.outcome.run === work.following : asked.outcome?.outcome === "asks" ? work.shown?.id === asked.outcome.proposal.id : true) ? asked : null;
  const paneBody = (
    <Stopped region="pane" back={paneBack} plant={plant ? plant("pane") : null}>
      {/* Step 1.35, row W2: in the side pane the chat is on the Work tab. The talk and the work it makes are one stream. */}
      {/* Step 1.42: capped, it takes its own height, and its lines or Save's form scroll within most of the screen. */}
      {chatInPane ? <div className="grid">{chatPanel}</div> : null}
      {askedHere ? (
        <div className="grid gap-2 text-sm" data-asked="">
          <p className="m-0 rounded-sm bg-bg-2 px-3 py-2 wrap-anywhere">{askedHere.text}</p>
          {askedHere.outcome?.outcome === "done" ? (
            <p className="m-0" data-ask-outcome="done">
              <Said s={askedHere.outcome.result.says} />
            </p>
          ) : null}
          {askedHere.outcome?.outcome === "asks" ? (
            <p className="m-0" data-ask-outcome="asks">
              <Whole>
                It asks first: <Said s={askedHere.outcome.proposal.says} then="." />
              </Whole>{" "}
              <Whole>It waits for a yes.</Whole>
            </p>
          ) : null}
        </div>
      ) : null}
      <WorkPane
        proposal={work.shown}
        busy={work.busy}
        onDecide={(yes) => void decide(yes)}
        run={work.run}
        events={work.events}
        result={work.result}
        effect={work.effect}
        answered={onlyAnswered}
        outputs={work.outputs}
        trail={work.trail}
        canUndo={work.canUndo}
        notDone={work.notDone}
        writing={!!answering && portStatus?.stage === "working"}
        plan={work.shown || work.run ? undefined : (planUsed ?? undefined)}
        onResume={() => void work.resume()}
        onUndo={(line) => void work.undo(line, () => takenBack(line))}
        onOpenOutput={work.open}
        onOpen={open}
      />
    </Stopped>
  );

  // Row S16: this person's column widths, kept on this device. Null is the tokens' widths.
  const keep = (w: Widths | null, done: boolean) => {
    setWidths(w);
    if (!done) return;
    if (w) widthsKept.write(user, w);
    else widthsKept.forget(user);
  };
  const shell: ShellProps = {
    ...regions,
    pane: (
      <SidePane
        // Nate, Dec 8: "Just "Work" is sufficient."
        title="Work"
        open={pane}
        // Row S15, from Dec 7: when the pane opens, it opens on Work, so a draft that waits for a yes is never behind Kept.
        onOpen={() => {
          if (waiting) setPaneTab("work");
          setPane(true);
        }}
        onClose={() => setPane(false)}
        status={paneStatus}
        waiting={waiting}
        // Step 1.35, row S26: with the chat in the pane, Swap puts it in the stage at Split or Full, whichever was last.
        // Nate on Dec 8: in the pane the chat offers no sizes, so its Swap is its only way to the stage. It shows on a
        // Canvas too, since a Canvas holds the work at the side, not the chat.
        trade={chatInPane ? { traded, onTrade: () => chatDo({ type: "swap" }), held: false } : { traded, onTrade: trade, held }}
        tab={paneTab}
        onTab={setPaneTab}
        // Row S28: every note, newest first, in the side pane's second tab.
        // Step 1.42: the chats he kept, above his notes. Row S7e: his alone.
        kept={
          <Stopped region="pane" back={paneBack} plant={plant ? plant("pane") : null}>
            <div className="grid gap-4">
              {/* Step 1.56: an app with no chat shows none, and keeps them for when it has one. */}
              <KeptChats chats={noChat ? NO_CHATS : keptChats} when={(at) => keptWhen.format(new Date(at))} onOpen={(c) => openKept(c)} onRecord={(c) => openKept(c, true)} onRemove={removeKept} />
              {notes.length || noChat || !keptChats.length ? <KeptList notes={[...notes].sort((a, b) => b.at.localeCompare(a.at))} gone={(n) => !!gone[n.id]} onOpen={(n, from) => floats.open(noteRef(n), from)} /> : null}
            </div>
          </Stopped>
        }
      >
        {paneBody}
      </SidePane>
    ),
    trade: { traded, sideOpen, place: placeName, onSide: setSideOpen, onTrade: trade },
    // Step 1.62, row S14: the page's one top heading. A record draws its own, its title. Every other page, and a record
    // still being read, gets the shell's, the place's name.
    heading: placeName,
    // Step 1.85: on a phone the top row's marked tab says where a person is. A place with no tab there, as This week's runs
    // has none, shows its name as the page's title instead.
    titled: layout !== "brief" && ![...placeItems, ...workItems, ...pinItems].some((i) => i.current),
    headed: onPage || layout === "record" && (recordWaiting != null || view != null || recordGone || readHere === "unread"),
    sideFloats: <FloatLayer f={floats} side />,
    widths,
    onWidths: keep,
    paneOpen: pane,
    railOpen,
    onRail: (isOpen: boolean) => {
      setRailOpen(isOpen);
      railKept.write(user, isOpen);
    },
    needs: decisions,
    // A phone's The work, at the bottom right, with the count of what waits for a yes. Rows S15 and L4.
    onPane: (isOpen: boolean) => {
      if (isOpen && waiting) setPaneTab("work");
      setPane(isOpen);
    },
    waiting,
    // Step 1.24: the strip's way, the person's fourth setting, changed in the filter icon's menu.
    strip: { way: settings.strip, onWay: (strip: StripWay) => change({ strip }) },
    // What the filter icon opens here. The Brief and a record have a strip. Channels has its strip and its four filters.
    // Orders, the schedule, and Runs have neither, so no icon. Row S5: a filter that does nothing is a dead end.
    filter:
      layout === "brief"
        ? { strip: true, on: briefFilterOn(briefFilter), body: <BriefFilterHere value={briefFilter} onChange={setBriefFilter} feed={feed} lines={namedOf(talk.heard)} /> }
        : layout === "record"
          ? { strip: true, on: false }
          : channelsHere
            ? { strip: true, on: talkFilter !== "all", body: <TalkFilterChoice value={talkFilter} onChange={setTalkFilter} /> }
            : layout === "collection" && rowsDoor !== "none"
              ? { strip: false, on: rowsDoor === "on", body: <ListMenu store={rows} onSet={places.setList} /> }
              : null,
  };

  return (
    <>
      {bar ? <BenchBar draw={bar} at={benchAt} /> : null}
      <NoOneHere none={noAgentHere} reads={!nobody}>
      {/* Row S21: a click on a mention anywhere in the shell opens its record as a float. */}
      <FoldKeep value={folds}>
        <Mentions onOpen={open}>
          {/* Row S28: every mark reads this person's notes. */}
          <NotesContext value={{ of: (p) => notesOn(notes, p), open: (n) => floats.open(noteRef(n)) }}>
            {/* Row S7e: every speech mark reads what this person has heard. */}
            <TalkContext value={{ of: talk.of, open: (r, from) => floats.openTalk(r, from) }}>
              {/* Step 1.23: Settings' values, for the rail's panel. */}
              <SettingsValuesContext value={{ settings, change, looks, more: benchSettings, at: benchAt, pages, page: pageId, openPage: (id) => places.go(pagePlace(id)), app: app.name, twoWays: app.basicAndDetail === true, foot }}>
                {/* Step 1.45, row S14: what each float's boundary needs. */}
                <GuardsContext value={{ back: backHere, plant }}>
                  <KeptContext value={following}>
                    {/* Step 2.49: how this person reads, and the way to a layer that comes later. */}
                    <ReadsContext value={{ way: settings.reads, set: (reads) => change({ reads }) }}>
                      <LayerContext value={readLayer}>{frame ? <BenchFrame draw={frame} regions={shell} figures={figures} onOpen={open} /> : <Shell {...shell} />}</LayerContext>
                    </ReadsContext>
                  </KeptContext>
                </GuardsContext>
              </SettingsValuesContext>
            </TalkContext>
          </NotesContext>
        </Mentions>
      </FoldKeep>
      </NoOneHere>
    </>
  );
}
