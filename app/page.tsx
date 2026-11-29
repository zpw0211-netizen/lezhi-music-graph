"use client";

export const dynamic = "force-static";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, FormEvent } from "react";
import nextDynamic from "next/dynamic";
import { designTokenCssVariables } from "./design-tokens";
import { semanticPaletteCssVariables } from "./semantic-palette";
import { AppTopNav, type NavView } from "./components/AppTopNav";
import { StageBookPicker } from "./components/StageBookPicker";
import { ViewLoading } from "./components/ViewLoading";
import type { AssistantPage as AssistantPageComponent } from "./components/assistant/AssistantPage";
import type { LabPage as LabPageComponent } from "./components/lab/LabPage";
import type {
  ExplorerSidebar as ExplorerSidebarComponent,
  GraphExplorer as GraphExplorerComponent,
} from "./components/explorer/GraphExplorer";
import { useGraphExplorer } from "./components/explorer/useGraphExplorer";
import { HomePortal } from "./components/home/HomePortal";
import type { LessonPage as LessonPageComponent } from "./components/lesson/LessonPage";
import type { PlanPage as PlanPageComponent } from "./components/lesson/PlanPage";
import type { WorkGraph as WorkGraphComponent } from "./components/records/WorkGraph";
import type { WorkLibrary as WorkLibraryComponent } from "./components/records/WorkLibrary";
import type { ResearchAnalysis as ResearchAnalysisComponent } from "./components/ResearchAnalysis";
import { ExplorationPage } from "./components/exploration/ExplorationPage";
import { ExplorationToolsContext, type ExplorationView } from "./components/exploration/exploration-tools";
import { ResearchInfo } from "./components/ResearchInfo";
import { useAppRoute } from "./hooks/useAppRoute";
import { useBookData, useGraphIndex } from "./hooks/useGraphIndex";
import { useKnowledgeSearch, type SearchResult } from "./hooks/useKnowledgeSearch";
import { useScrollReveal } from "./hooks/useScrollReveal";
import { publicAssetUrl } from "./lib/app/assets";
import { BRAND_NAME, SITE_NAME } from "./lib/app/brand";
import {
  BOOK_STAGE_STORAGE_KEY,
  PUBLISHED_BOOK_COUNT_LABEL,
  PUBLISHED_BOOKS,
  PUBLISHED_BOOK_KEYS,
  PUBLISHED_BOOK_SHORT_NAMES,
  availableBookStages,
  bookStageForKey,
  booksForStage,
  defaultBookStage,
  gradeTermLabel,
  isBookStage,
  type BookStage,
} from "./lib/app/books";
import type { AppView } from "./lib/app/routing";
import { bareWorkName, isWorkType, type BookDirectory, type Entity } from "./lib/app/types";

// Only the home page ships in the first script. Every other page is its own
// chunk, loaded when opened and prefetched in the background once the data is in.
type PropsOf<C> = C extends (props: infer P) => unknown ? P : never;
const viewLoading = ({ error }: { error?: Error | null }) => <ViewLoading error={error} />;

function initialBookStage(): BookStage {
  const fallback = defaultBookStage(PUBLISHED_BOOKS);
  if (typeof window === "undefined") return fallback;
  try {
    const stages = availableBookStages(PUBLISHED_BOOKS);
    const saved = window.localStorage.getItem(BOOK_STAGE_STORAGE_KEY);
    if (isBookStage(saved) && stages.includes(saved)) return saved;
    if (saved !== null) window.localStorage.setItem(BOOK_STAGE_STORAGE_KEY, fallback);
  } catch { /* Storage may be unavailable or disabled. */ }
  return fallback;
}
function RecordsStartup({ failed = false }: { failed?: boolean }) {
  return <>
    <section aria-busy={!failed} aria-labelledby="records-startup-title" className="work-library records-startup">
      <header className="records-book-hero">
        <figure aria-hidden="true" className="records-book-hero-art" />
        <div className="records-book-hero-copy">
          <p className="records-book-kicker">按课学习 · 正在读取</p>
          <p aria-hidden="true" className="records-book-brush">音乐 ·</p>
          <h1 id="records-startup-title">正在读取本册</h1>
          <p aria-live="polite" className="records-book-intro" role="status">正在读取本册目录与作品资料…</p>
          <div aria-hidden="true" className="records-book-directory records-book-directory-placeholder" />
        </div>
      </header>
      {failed && <div className="records-data-status" role="status">
        <p>已发布教材索引读取失败，请检查网络后重试。</p>
        <button onClick={() => window.location.reload()} type="button">重试</button>
      </div>}
    </section>
  </>;
}

function RecordsBookPicker({
  books,
  selectedBookKey,
  onSelect,
}: {
  books: BookDirectory[];
  selectedBookKey: string;
  onSelect: (bookKey: string) => void;
}) {
  const [squeezed, setSqueezed] = useState(false);
  const selectedIndex = Math.max(0, books.findIndex((book) => book.key === selectedBookKey));
  const chooseBook = (book: BookDirectory) => {
    setSqueezed(true);
    window.setTimeout(() => setSqueezed(false), 140);
    onSelect(book.key);
  };

  return <nav
    aria-busy={books.length === 0}
    aria-label="教材分册"
    className={`records-book-picker records-top-book-picker${squeezed ? " is-squeezed" : ""}`}
    style={{ "--book-index": selectedIndex } as CSSProperties}
  >
    {books.length > 0 && <span aria-hidden="true" className="records-top-book-drop" />}
    {books.length > 0
      ? books.map((book) => {
        const label = PUBLISHED_BOOK_SHORT_NAMES[book.key] ?? `${book.grade}${book.semester.replace(/册$/, "")}`;
        const active = book.key === selectedBookKey;
        return <button
          aria-current={active ? "page" : undefined}
          aria-label={gradeTermLabel(book)}
          className={active ? "is-active" : ""}
          key={book.key}
          onClick={() => chooseBook(book)}
          type="button"
        >{label}</button>;
      })
      : Array.from({ length: PUBLISHED_BOOK_KEYS.length }, (_, index) => <span aria-hidden="true" className="records-book-loading-tab" key={index} />)}
  </nav>;
}
const GraphExplorer = nextDynamic<PropsOf<typeof GraphExplorerComponent>>(
  () => import("./components/explorer/GraphExplorer").then((module) => module.GraphExplorer),
  { loading: viewLoading },
);
const ExplorerSidebar = nextDynamic<PropsOf<typeof ExplorerSidebarComponent>>(
  () => import("./components/explorer/GraphExplorer").then((module) => module.ExplorerSidebar),
);
const WorkLibrary = nextDynamic<PropsOf<typeof WorkLibraryComponent>>(
  () => import("./components/records/WorkLibrary").then((module) => module.WorkLibrary),
  { loading: ({ error }) => error ? <ViewLoading error={error} /> : <RecordsStartup /> },
);
const LessonPage = nextDynamic<PropsOf<typeof LessonPageComponent>>(
  () => import("./components/lesson/LessonPage").then((module) => module.LessonPage),
  { loading: viewLoading },
);
const PlanPage = nextDynamic<PropsOf<typeof PlanPageComponent>>(
  () => import("./components/lesson/PlanPage").then((module) => module.PlanPage),
  { loading: viewLoading },
);
const KMapPage = nextDynamic(
  () => import("./components/kmap/KMapPage").then((module) => module.KMapPage),
  { loading: viewLoading },
);
const WorkGraph = nextDynamic<PropsOf<typeof WorkGraphComponent>>(
  () => import("./components/records/WorkGraph").then((module) => module.WorkGraph),
  { loading: viewLoading },
);
const AssistantPage = nextDynamic<PropsOf<typeof AssistantPageComponent>>(
  () => import("./components/assistant/AssistantPage").then((module) => module.AssistantPage),
  { loading: viewLoading },
);
const ComposePage = nextDynamic(
  () => import("./components/compose/ComposePage").then((module) => module.ComposePage),
  { loading: viewLoading },
);
const LabPage = nextDynamic<PropsOf<typeof LabPageComponent>>(
  () => import("./components/lab/LabPage").then((module) => module.LabPage),
  { loading: viewLoading },
);
const EarPage = nextDynamic(
  () => import("./components/ear/EarPage").then((module) => module.EarPage),
  { loading: viewLoading },
);
const VaryPage = nextDynamic(
  () => import("./components/vary/VaryPage").then((module) => module.VaryPage),
  { loading: viewLoading },
);
const ChoirPage = nextDynamic(
  () => import("./components/choir/ChoirPage").then((module) => module.ChoirPage),
  { loading: viewLoading },
);
const PuzzlePage = nextDynamic(
  () => import("./components/puzzle/PuzzlePage").then((module) => module.PuzzlePage),
  { loading: viewLoading },
);
const BeatPage = nextDynamic(
  () => import("./components/beat/BeatPage").then((module) => module.BeatPage),
  { loading: viewLoading },
);
const RhythmPage = nextDynamic(
  () => import("./components/rhythm/RhythmPage").then((module) => module.RhythmPage),
  { loading: viewLoading },
);
const ResearchAnalysis = nextDynamic<PropsOf<typeof ResearchAnalysisComponent>>(
  () => import("./components/ResearchAnalysis").then((module) => module.ResearchAnalysis),
  { loading: viewLoading },
);
const ImportView = nextDynamic(
  () => import("./components/import/ImportView").then((module) => module.ImportView),
  { loading: viewLoading },
);
/** Warm the page chunks so the first switch to a page is instant. */
const prefetchPages = () => {
  // A failed warm-up is harmless: the page fetches its code again when it is opened.
  void import("./components/records/WorkLibrary").catch(() => undefined);
  void import("./components/lesson/LessonPage").catch(() => undefined);
  void import("./components/explorer/GraphExplorer").catch(() => undefined);
  void import("./components/records/WorkGraph").catch(() => undefined);
  void import("./components/assistant/AssistantPage").catch(() => undefined);
  void import("./components/ResearchAnalysis").catch(() => undefined);
};

const EMPTY_BOOKS: BookDirectory[] = [];
const SITE_TITLE = SITE_NAME;
const VIEW_TITLES: Record<AppView, string> = {
  home: "",
  compose: "音乐探索与创造 · 旋律创编",
  lab: "音乐探索与创造 · 五声律坊",
  ear: "音乐探索与创造 · 听音训练",
  rhythm: "音乐探索与创造 · 节奏训练",
  beat: "音乐探索与创造 · 节奏创编",
  vary: "音乐探索与创造 · 旋律变奏",
  choir: "音乐探索与创造 · 声部和鸣",
  puzzle: "音乐探索与创造 · 乐句拼图",
  graph: "知识图谱",
  assistant: "智能问答",
  research: "研究分析",
  records: "按课学习",
  plan: "智能备课",
  kmap: "知识图谱 · 核心知识点",
  lesson: "按课学习",
  work: "作品图谱",
  import: "教材数据导入",
};

export default function Home() {
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const workspaceRef = useRef<HTMLElement>(null);
  const viewContainerRef = useRef<HTMLDivElement>(null);
  const { route, routeRef, navigate, pushQuietly, back, replaceQuietly } = useAppRoute(() => workspaceRef.current);
  useScrollReveal();
  const view = route.view;
  const routeTransitionKey = `${route.view}:${route.book ?? ""}:${route.work ?? ""}`;
  const previousRouteTransitionKey = useRef<string | null>(null);
  const [query, setQuery] = useState("");
  const [assistantEntry, setAssistantEntry] = useState({ question: "", token: 0 });
  const [researchInfoOpen, setResearchInfoOpen] = useState(false);
  const [bookStage, setBookStage] = useState<BookStage>(initialBookStage);
  const [recordsBook, setRecordsBook] = useState("g7s1");

  const openAssistant = (question = "") => {
    setAssistantEntry((current) => ({ question, token: current.token + 1 }));
    navigate({ view: "assistant" });
  };
  const openLessonPage = (work: Entity, preferredBookKey?: string) => {
    const workBookKeys = work.bookKeys ?? (work.bookKey ? [work.bookKey] : []);
    const bookKey = preferredBookKey && workBookKeys.includes(preferredBookKey)
      ? preferredBookKey
      : workBookKeys.includes(selectedRecordsKey)
        ? selectedRecordsKey
        : workBookKeys.length === 1 ? workBookKeys[0] : undefined;
    navigate({ view: "lesson", ...(bookKey ? { book: bookKey } : {}), work: bareWorkName(work.name) });
  };

  const index = useGraphIndex();
  const { dataset, canonicalGraph } = index;
  const books = useMemo(
    () => dataset?.books.filter((book) => PUBLISHED_BOOK_KEYS.includes(book.key)) ?? EMPTY_BOOKS,
    [dataset],
  );
  const routeBookStage = route.book && books.some((book) => book.key === route.book)
    ? bookStageForKey(route.book)
    : null;
  const activeBookStage = routeBookStage && availableBookStages(books).includes(routeBookStage) ? routeBookStage : bookStage;
  const stageBooks = useMemo(() => booksForStage(books, activeBookStage), [books, activeBookStage]);
  const persistBookStage = useCallback((stage: BookStage) => {
    if (!availableBookStages(PUBLISHED_BOOKS).includes(stage)) return;
    setBookStage(stage);
    try { window.localStorage.setItem(BOOK_STAGE_STORAGE_KEY, stage); } catch { /* Storage may be unavailable or disabled. */ }
  }, []);
  const setStageForBook = useCallback((bookKey: string) => {
    const stage = bookStageForKey(bookKey);
    if (stage && PUBLISHED_BOOKS.some((book) => book.key === bookKey)) persistBookStage(stage);
  }, [persistBookStage]);
  const requestedRecordsKey = route.book ?? recordsBook;
  const selectedRecordsKey = books.some((book) => book.key === requestedRecordsKey)
    && bookStageForKey(requestedRecordsKey) === activeBookStage
    ? requestedRecordsKey
    : stageBooks[0]?.key ?? books[0]?.key ?? requestedRecordsKey;
  const recordsNavBookKey = books.find((book) => book.key === selectedRecordsKey)?.key ?? books[0]?.key ?? selectedRecordsKey;
  const recordsBookData = useBookData(selectedRecordsKey, books, view === "records");
  const explorer = useGraphExplorer(
    dataset,
    canonicalGraph,
    {
      showGraph: () => {
        if (routeRef.current.view !== "graph") navigate({ view: "graph" });
      },
      openLesson: openLessonPage,
      openRecords: () => navigate({ view: "records" }),
      ask: openAssistant,
    },
    route.node,
    view === "graph",
  );
  const searchResults = useKnowledgeSearch(canonicalGraph, query);

  // Lesson and work pages are addressed by the bare work title (?work=歌唱祖国). Full- and half-width brackets match
  // each other. The graph can also omit a comma printed in a book's title.
  const titleKey = (title: string) => title.replace(/（/g, "(").replace(/）/g, ")").replace(/[,，]/g, "");
  const { worksByTitle, worksByTitleAndBook } = useMemo(() => {
    const byTitle = new Map<string, Entity>();
    const byTitleAndBook = new Map<string, Entity>();
    for (const entity of canonicalGraph?.entities ?? []) {
      if (!entity.name.startsWith("《")) continue;
      const title = titleKey(bareWorkName(entity.name));
      if (!byTitle.has(title) || isWorkType(entity.type)) byTitle.set(title, entity);
      for (const bookKey of entity.bookKeys ?? []) {
        byTitleAndBook.set(`${bookKey}\u0000${title}`, entity);
      }
    }
    return { worksByTitle: byTitle, worksByTitleAndBook: byTitleAndBook };
  }, [canonicalGraph]);
  const routeWork = route.work
    ? route.book
      ? worksByTitleAndBook.get(`${route.book}\u0000${titleKey(route.work)}`)
      : worksByTitle.get(titleKey(route.work))
    : undefined;
  const entityById = (id: string) => explorer.canonicalEntityById.get(id);

  // Keep the inspected graph node in the URL so a refresh or a shared link reopens it.
  const graphNode = view === "graph" && explorer.inspectorOpen ? explorer.selected?.id : undefined;
  useEffect(() => {
    if (index.status === "ready" && view === "graph") replaceQuietly({ view: "graph", node: graphNode });
  }, [graphNode, index.status, replaceQuietly, view]);
  useEffect(() => {
    if (index.status !== "ready") return;
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(prefetchPages);
    return () => cancel(handle);
  }, [index.status]);
  useEffect(() => {
    // 作品名本身以书名号开头时（《卡门》序曲），路由里去掉的只有开头那个《，补回来就行，不再加结尾的》。
    const workTitle = route.work && /^[^《]*》/.test(route.work) ? `《${route.work}` : `《${route.work}》`;
    const page = view === "lesson" || view === "work" ? (route.work ? `${workTitle} · ${VIEW_TITLES[view]}` : "") : VIEW_TITLES[view];
    document.title = page ? `${page} · ${BRAND_NAME}` : SITE_TITLE;
  }, [route.work, view]);
  useLayoutEffect(() => {
    const previous = previousRouteTransitionKey.current;
    previousRouteTransitionKey.current = routeTransitionKey;
    const element = viewContainerRef.current;
    if (!previous || previous === routeTransitionKey || !element) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    const animation = element.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      // "backwards" applies the first frame immediately but drops the effect once finished,
      // so the container doesn't stay an animated layer after every route change.
      { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
    );
    const stopForReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) animation.cancel();
    };
    reducedMotion.addEventListener("change", stopForReducedMotion);
    return () => {
      reducedMotion.removeEventListener("change", stopForReducedMotion);
      animation.cancel();
    };
  }, [routeTransitionKey]);

  const pickSearchResult = (entity: Entity) => {
    setQuery("");
    if (explorer.canonicalBook) explorer.selectSearchResult(entity, explorer.canonicalBook);
  };
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const top: SearchResult | undefined = searchResults[0];
    if (top) pickSearchResult(top.entity);
  };
  const goTo = (target: NavView | "graph") => {
    // 顶栏的“知识图谱”先到核心知识点图；完整图谱从那一页里进。
    if (target === "graph") navigate({ view: "kmap" });
    else if (target === "assistant") openAssistant();
    else navigate({ view: target });
  };
  const openRecordsBook = (bookKey: string, replace = false) => {
    setRecordsBook(bookKey);
    setStageForBook(bookKey);
    navigate({ view: "records", book: bookKey }, { replace });
  };
  const openRecordsWork = useCallback((routeTitle: string, bookKey: string) => {
    setRecordsBook(bookKey);
    setStageForBook(bookKey);
    pushQuietly({ view: "records", book: bookKey, work: routeTitle });
  }, [pushQuietly, setStageForBook]);
  const openRecordsKnowledge = (name: string, type?: string) => {
    const candidates = canonicalGraph?.entities.filter((item) => item.name === name || item.aliases?.includes(name)) ?? [];
    const entity = candidates.find((item) => item.type === type || item.rawTypes?.includes(type ?? "")) ?? candidates[0];
    if (entity) navigate({ view: "graph", node: entity.id });
  };

  const needsData = view !== "home" && view !== "import" && view !== "compose" && view !== "ear" && view !== "rhythm" && view !== "beat" && view !== "vary" && view !== "choir" && view !== "puzzle";
  const dataStatus =
    needsData && view !== "records" && view !== "lab" && index.status !== "ready" ? (
      <div className="app-view-status" role="status" aria-live="polite">
        {index.status === "error" ? "教材数据加载失败，请检查网络后刷新页面。" : `正在载入${PUBLISHED_BOOK_COUNT_LABEL}教材数据…`}
      </div>
    ) : null;
  const missingWork =
    (view === "lesson" || view === "work") && index.status === "ready" && !routeWork ? (
      <div className="app-view-status" role="status">
        <p>没有找到《{route.work}》这一课。</p>
        <button type="button" onClick={() => navigate({ view: "records" })}>
          返回按课学习
        </button>
      </div>
    ) : null;

  // The 律坊 waits for data inside the exploration panel, so the shared heading never jumps when the data lands.
  const renderExplorationTool = (tool: ExplorationView) => <>
    {tool === "compose" && <ComposePage />}
    {tool === "lab" && !canonicalGraph && <div className="app-view-status exploration-loading" role="status" aria-live="polite">{index.status === "error" ? "教材数据加载失败，请检查网络后刷新页面。" : "正在准备律盘…"}</div>}
    {tool === "lab" && canonicalGraph && <LabPage books={books} stage={activeBookStage} onStageChange={persistBookStage} graph={canonicalGraph} onOpenWork={(work, bookKey) => {
      const entity = (bookKey ? worksByTitleAndBook.get(`${bookKey}\u0000${titleKey(work)}`) : undefined) ?? worksByTitle.get(titleKey(work));
      if (entity) openLessonPage(entity, bookKey);
      else navigate({ view: "lesson", ...(bookKey ? { book: bookKey } : {}), work });
    }} />}
    {tool === "ear" && <EarPage bookKeys={books.map((book) => book.key)} />}
    {tool === "rhythm" && <RhythmPage />}
    {tool === "beat" && <BeatPage />}
    {tool === "vary" && <VaryPage />}
    {tool === "choir" && <ChoirPage />}
    {tool === "puzzle" && <PuzzlePage />}
  </>;

  if (!hydrated)
    return (
      <div className="app-loading" aria-busy="true">
        正在载入芽谱…
      </div>
    );
  return (
    <ExplorationToolsContext.Provider value={renderExplorationTool}>
    <main
      className={`app-shell theme-light ${explorer.knowledgeDetailOpen && view === "graph" ? "detail-open" : ""} ${explorer.inspectorOpen ? "inspector-open" : "inspector-closed"} schema-open ${view === "assistant" ? "assistant-mode" : ""} ${view === "home" ? "home-mode" : ""} ${view === "graph" || view === "research" ? "graph-first" : ""} ${view === "graph" ? "network-mode" : "nav-mode"} ink-app`}
      style={{ ...designTokenCssVariables, ...semanticPaletteCssVariables } as CSSProperties}
    >
      {view === "graph" && canonicalGraph && (
        <ExplorerSidebar explorer={explorer} onView={(value) => goTo(value as NavView)} />
      )}
      <section className="workspace" ref={workspaceRef}>
        {view !== "home" && (
          <AppTopNav
            active={
              view === "lesson" || view === "work"
                ? "records"
                : view === "import"
                  ? null
                  : view === "compose" || view === "lab" || view === "ear" || view === "rhythm" || view === "beat" || view === "vary" || view === "choir" || view === "puzzle"
                    ? "compose"
                  : view === "kmap" ? "graph"
                  : view
            }
            onNavigate={goTo}
            onAbout={() => setResearchInfoOpen(true)}
            centerSlot={view === "records" ? availableBookStages(books).length > 1
              ? <StageBookPicker
                ariaLabel="按学段和教材册别筛选"
                bookListClassName="records-top-book-picker"
                books={books}
                className="stage-book-picker--top"
                onSelectBook={openRecordsBook}
                onStageChange={persistBookStage}
                selectedBookKey={recordsNavBookKey}
                stage={activeBookStage}
              />
              : <RecordsBookPicker books={books} selectedBookKey={recordsNavBookKey} onSelect={openRecordsBook} /> : undefined}
            search={{
              query,
              onQuery: setQuery,
              onSubmit: submitSearch,
              hits: searchResults.slice(0, 8).map(({ entity, book, relationCount }) => ({
                key: `${book.key}-${entity.id}`,
                title: entity.name,
                meta: `${gradeTermLabel(book)} · ${entity.type} · ${relationCount} 条知识联系`,
                onPick: () => pickSearchResult(entity),
              })),
            }}
          />
        )}
        <div className={`route-view${view === "compose" || view === "lab" || view === "ear" || view === "rhythm" || view === "beat" || view === "vary" || view === "choir" || view === "puzzle" ? " route-view-exploration" : ""}`} ref={viewContainerRef}>
          {(view === "kmap" || view === "graph") && (
            // 两种知识图谱都保留：核心知识点图和完整图谱，在这里来回切换。
            <nav className="graph-tabs" aria-label="知识图谱的两种看法">
              <button type="button" aria-current={view === "kmap" ? "page" : undefined} onClick={() => navigate({ view: "kmap" })}>
                <strong>核心知识点</strong><small>精选知识点，带讲解、谱例和课例</small>
              </button>
              <button type="button" aria-current={view === "graph" ? "page" : undefined} onClick={() => { if (view !== "graph") explorer.chooseFullGraph(); }}>
                <strong>完整图谱</strong><small>全部知识点、作品和它们的联系</small>
              </button>
            </nav>
          )}
          {dataStatus}
          {missingWork}
          {/* 按课学习 needs only the book directory, which arrives well before the full graph. */}
          {view === "records" && !dataset && <RecordsStartup failed={index.status === "error"} />}
          {view === "home" && (
            <HomePortal
            books={books}
            bookStage={activeBookStage}
            graph={canonicalGraph}
            query={query}
            onQuery={setQuery}
            results={searchResults}
            onPickResult={pickSearchResult}
            onSearch={submitSearch}
            onOpenBook={(bookKey) => openRecordsBook(bookKey)}
            onStageChange={persistBookStage}
            onOpenFullGraph={() => goTo("graph")}
            onView={(value) => (value === "assistant" ? openAssistant() : navigate({ view: value }))}
            onPickEntityName={(name) => {
              const entity = explorer.canonicalBook?.entities.find((item) => item.name === name);
              if (entity) pickSearchResult(entity);
            }}
            onResearchInfo={() => setResearchInfoOpen(true)}
            />
          )}
          {view === "graph" && canonicalGraph && <GraphExplorer explorer={explorer} stage={activeBookStage} onStageChange={persistBookStage} />}
          {view === "assistant" && canonicalGraph && (
            <AssistantPage
              key={assistantEntry.token}
              graph={canonicalGraph}
              assetUrl={publicAssetUrl}
              initialQuestion={assistantEntry.question}
              onGraphFocus={explorer.focusAnswer}
            />
          )}
          {view === "research" && canonicalGraph && (
            <ResearchAnalysis
              books={canonicalGraph.books}
              entities={canonicalGraph.entities}
              relationships={canonicalGraph.relationships}
              quality={canonicalGraph.quality}
              onSelectPair={(_left, _right, entityIds) => explorer.openResearchPair(entityIds)}
              onSelectEntity={explorer.openResearchEntity}
            />
          )}
          {view === "records" && dataset && (
            <WorkLibrary
              books={books}
              bookKey={selectedRecordsKey}
              bookData={recordsBookData.book}
              bookDataStatus={recordsBookData.status}
              onRetryBookData={recordsBookData.retry}
              detailWork={route.view === "records" ? route.work : undefined}
              onOpen={openRecordsWork}
              onClose={() => back({ view: "records", book: selectedRecordsKey })}
              onLearn={(workId) => {
                const work = recordsBookData.book?.entities.find((entity) => entity.id === workId);
                // This entity comes from the selected book and has no canonical bookKeys.
                if (work && isWorkType(work.type)) navigate({ view: "lesson", book: selectedRecordsKey, work: bareWorkName(work.name) });
              }}
              onKnowledge={openRecordsKnowledge}
              onOpenBook={(key) => openRecordsBook(key)}
            />
          )}
          {view === "lesson" && canonicalGraph && routeWork && (
            <LessonPage
            key={`${routeWork.id}:${route.book ?? ""}`}
            bookKey={route.book}
            workId={routeWork.id}
            entities={canonicalGraph.entities}
            relationships={canonicalGraph.relationships}
            assetUrl={publicAssetUrl}
            onBack={() => back({ view: "records", book: route.book ?? routeWork.bookKeys?.[0] })}
            onOpenLesson={(id) => {
              const work = entityById(id);
              if (work) openLessonPage(work, route.book);
            }}
            onWorkGraph={(id) => {
              const work = entityById(id);
              if (work) navigate({ view: "work", ...(route.book ? { book: route.book } : {}), work: bareWorkName(work.name) });
            }}
            onPlan={(lessonBookKey) => {
              const bookKey = lessonBookKey ?? route.book ?? routeWork.bookKeys?.[0];
              navigate({ view: "plan", ...(bookKey ? { book: bookKey, work: bareWorkName(routeWork.name) } : {}) });
            }}
            onKnowledge={(lessonBookKey, point) => {
              const bookKey = lessonBookKey ?? route.book ?? routeWork.bookKeys?.[0];
              if (bookKey) navigate({ view: "kmap", book: bookKey, work: point ?? bareWorkName(routeWork.name) });
            }}
            />
          )}
          {view === "plan" && canonicalGraph && (
            <PlanPage
            graph={canonicalGraph}
            books={books}
            bookKey={route.book}
            work={route.work}
            assetUrl={publicAssetUrl}
            onRoute={(bookKey, work) => navigate({ view: "plan", book: bookKey, ...(work ? { work } : {}) }, { replace: true })}
            onOpenLesson={(work, bookKey) => navigate({ view: "lesson", book: bookKey, work })}
            />
          )}
          {view === "kmap" && canonicalGraph && (
            <KMapPage
            graph={canonicalGraph}
            books={books}
            bookKey={route.book}
            fallbackBook={selectedRecordsKey}
            point={route.work}
            assetUrl={publicAssetUrl}
            onRoute={(bookKey, point) => navigate({ view: "kmap", book: bookKey, ...(point ? { work: point } : {}) }, { replace: true })}
            onOpenLesson={(work, bookKey) => navigate({ view: "lesson", book: bookKey, work })}
            onPlan={(work, bookKey) => navigate({ view: "plan", book: bookKey, work })}
            onTool={(tool) => navigate({ view: tool })}
            />
          )}
          {view === "work" && canonicalGraph && routeWork && (
            <WorkGraph
            workId={routeWork.id}
            entities={canonicalGraph.entities}
            relationships={canonicalGraph.relationships}
            books={books}
            assetUrl={publicAssetUrl}
            onBack={() => back({ view: "lesson", ...(route.book ? { book: route.book } : {}), work: route.work })}
            onOpenWork={(id) => {
              const work = entityById(id);
              if (work) {
                const bookKey = route.book && work.bookKeys?.includes(route.book)
                  ? route.book
                  : work.bookKeys?.includes(selectedRecordsKey)
                    ? selectedRecordsKey
                    : work.bookKeys?.length === 1 ? work.bookKeys[0] : undefined;
                navigate({ view: "work", ...(bookKey ? { book: bookKey } : {}), work: bareWorkName(work.name) });
              }
            }}
            onLocate={explorer.locateCanonical}
            />
          )}
          {view === "import" && <ImportView />}
          {(view === "compose" || view === "lab" || view === "ear" || view === "rhythm" || view === "beat" || view === "vary" || view === "choir" || view === "puzzle") && <ExplorationPage
            activeView={view}
            onViewChange={nextView => navigate({ view: nextView })}
          >
            {renderExplorationTool(view)}
          </ExplorationPage>}
        </div>
      </section>
      <ResearchInfo
        open={researchInfoOpen}
        version={canonicalGraph?.version ?? "V2.2"}
        generatedAt={index.generatedAt}
        onClose={() => setResearchInfoOpen(false)}
      />
    </main>
    </ExplorationToolsContext.Provider>
  );
}
