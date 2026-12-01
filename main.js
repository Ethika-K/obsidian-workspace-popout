/* Workspace Popout — 저장된 워크스페이스를 새 창으로 연다 (로컬 플러그인, 2026-11-28)
 * - Workspaces Plus 전환 창의 행을 우클릭 → 「새 창으로 열기」
 * - 명령 「워크스페이스를 새 창으로 열기」 (단축키 지정 가능)
 * 현재 창의 배치는 건드리지 않는다. 워크스페이스 정의는 코어 Workspaces 플러그인 것을 읽기만 한다.
 */
const obsidian = require("obsidian");

// UI 문구 — Obsidian 언어나 시스템 언어가 한국어면 한국어, 그 밖에는 영어
const LANG = [typeof obsidian.getLanguage === "function" ? obsidian.getLanguage() : window.localStorage.getItem("language"), navigator.language]
  .some((l) => /^ko/i.test(l || "")) ? "ko" : "en";
const STR = {
  en: {
    placeholder: "Workspace to open in a new window",
    command: "Open workspace in new window",
    noWorkspaces: "No saved workspaces",
    menu: "Open in new window",
    noSidebar: "This window has no sidebar pane",
    notFound: (n) => `Workspace "${n}" not found`,
    failed: (m) => `Failed to open in new window: ${m}`,
  },
  ko: {
    placeholder: "새 창으로 열 워크스페이스",
    command: "워크스페이스를 새 창으로 열기",
    noWorkspaces: "저장된 워크스페이스가 없습니다",
    menu: "새 창으로 열기",
    noSidebar: "이 창에는 사이드바 칸이 없습니다",
    notFound: (n) => `워크스페이스 「${n}」을 찾지 못했습니다`,
    failed: (m) => `새 창으로 열다 실패: ${m}`,
  },
};
const T = STR[LANG] || STR.en;

/* 새 창 왼쪽 사이드바 (2026-12-01)
 * 새 창(팝아웃)에는 Obsidian 사이드바가 없다 — 사이드바는 메인 창에 하나뿐인 구조다.
 * 그래서 새 창 맨 왼쪽에 탐색기·검색·북마크 탭 묶음을 넣고, 사이드바와 같은 CSS 변수로 모양을 맞춘다.
 * 이미 있으면(첫 칸이 이 세 종류로만 된 탭 묶음) 다시 만들지 않는다. 사용자가 세 탭을 다 닫으면 그 창엔 다시 붙이지 않는다.
 * 접기/펴기는 기본 명령 「Toggle left sidebar」(같은 단축키)가 새 창에서는 이 칸을 접도록 가로챈다.
 */
const SIDEBAR_TYPES = ["file-explorer", "search", "bookmarks"];
const SIDEBAR_CLS = "wp-sidebar";
const COLLAPSED_CLS = "is-wp-collapsed";
const TOGGLE_CLS = "wp-sidebar-toggle";

class WorkspacePickModal extends obsidian.FuzzySuggestModal {
  constructor(app, names, onPick) {
    super(app);
    this.names = names;
    this.onPick = onPick;
    this.setPlaceholder(T.placeholder);
  }
  getItems() { return this.names; }
  getItemText(name) { return name; }
  onChooseItem(name) { this.onPick(name); }
}

module.exports = class WorkspacePopoutPlugin extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({ sidebarWidth: 0 }, await this.loadData());
    this.sidebarDone = new WeakSet(); // 이번 실행에서 사이드바를 붙였거나 확인한 창
    this.sidebarPending = new WeakSet();
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.workspace.on("window-open", (win) => this.ensureSidebarSoon(win)));
      this.registerEvent(this.app.workspace.on("layout-change", () => this.refreshSidebars()));
      for (const win of this.app.workspace.floatingSplit.children) this.ensureSidebarSoon(win);
      this.patchToggleCommand();
    });

    this.addCommand({
      id: "open-workspace-in-new-window",
      name: T.command,
      callback: () => {
        const names = Object.keys(this.getWorkspaces());
        if (!names.length) return new obsidian.Notice(T.noWorkspaces);
        new WorkspacePickModal(this.app, names, (n) => this.openInNewWindow(n)).open();
      },
    });

    // Workspaces Plus 전환 창 행 우클릭 — 그 플러그인을 고치지 않고 문서 단위로 가로챈다
    this.registerDomEvent(document, "contextmenu", (evt) => {
      const row = evt.target instanceof Element
        ? evt.target.closest(".workspaces-plus-modal .workspace-results[data-workspace-name]")
        : null;
      if (!row) return;
      evt.preventDefault();
      evt.stopPropagation();
      const name = row.dataset.workspaceName;
      const menu = new obsidian.Menu();
      menu.addItem((item) =>
        item.setTitle(T.menu).setIcon("picture-in-picture-2").onClick(() => {
          this.closeSwitcher();
          this.openInNewWindow(name);
        })
      );
      menu.showAtMouseEvent(evt);
    }, true);
  }

  onunload() {
    for (const win of this.app.workspace.floatingSplit?.children || []) {
      win.containerEl?.querySelectorAll("." + TOGGLE_CLS).forEach((e) => e.remove());
      const sb = this.findSidebar(win);
      if (sb) sb.containerEl.removeClass(SIDEBAR_CLS, COLLAPSED_CLS);
    }
  }

  // ── 새 창 사이드바 ──────────────────────────────────────────────

  sidebarWidth() {
    return this.settings.sidebarWidth || Math.round(this.app.workspace.leftSplit?.size || 0) || 300;
  }

  // 지금 포커스가 있는 새 창 (메인 창이면 null)
  activeFloatingWindow() {
    const w = typeof activeWindow !== "undefined" ? activeWindow : window;
    return this.app.workspace.floatingSplit.children.find((c) => c.win === w) || null;
  }

  findSidebar(win) {
    const c = win?.children?.[0];
    if (!c || c.type !== "tabs" || !c.children.length) return null;
    return c.children.every((l) => SIDEBAR_TYPES.includes(l.getViewState().type)) ? c : null;
  }

  findTabs(node) {
    if (!node) return null;
    if (node.type === "tabs") return node;
    for (const c of node.children || []) {
      const t = this.findTabs(c);
      if (t) return t;
    }
    return null;
  }

  // 창이 막 열리면 아직 칸이 비어 있을 수 있다 — 칸이 생길 때까지 잠깐 기다린다
  ensureSidebarSoon(win) {
    let tries = 0;
    const tick = () => {
      if (!win.parent) return; // 그새 닫힘
      if (!win.children.length) {
        if (++tries < 40) window.setTimeout(tick, 50);
        return;
      }
      this.ensureSidebar(win).catch((e) => console.error("[workspace-popout] sidebar", e));
    };
    window.setTimeout(tick, 0);
  }

  async ensureSidebar(win) {
    if (this.sidebarDone.has(win) || this.sidebarPending.has(win)) return this.refreshSidebars();
    if (this.findSidebar(win)) {
      this.sidebarDone.add(win);
      return this.refreshSidebars();
    }
    const Tabs = (this.findTabs(win) || this.findTabs(this.app.workspace.rootSplit))?.constructor;
    if (!Tabs) return;
    this.sidebarPending.add(win);
    try {
      // createLeafInParent(창, 0)은 탭 묶음 없이 칸을 넣어 버린다 — 탭 묶음을 먼저 만들어 창 맨 앞에 끼운다 (1.15.1 실측)
      const tabs = new Tabs(this.app.workspace);
      win.insertChild(0, tabs);
      for (let i = 0; i < SIDEBAR_TYPES.length; i++) {
        const leaf = this.app.workspace.createLeafInParent(tabs, i);
        await leaf.setViewState({ type: SIDEBAR_TYPES[i], active: false, state: this.mainSideState(SIDEBAR_TYPES[i]) });
      }
      tabs.selectTabIndex(0);
      this.sidebarDone.add(win);
      this.refreshSidebars();
      this.app.workspace.requestSaveLayout?.();
    } finally {
      this.sidebarPending.delete(win);
    }
  }

  // 메인 사이드바에 같은 화면이 있으면 그 표시 설정(정렬·검색칸 표시 등)을 따른다 — 검색어는 비운다
  mainSideState(type) {
    let found;
    for (const split of [this.app.workspace.leftSplit, this.app.workspace.rightSplit]) {
      this.app.workspace.iterateLeaves(split, (l) => {
        if (!found && l.getViewState().type === type) found = l.getViewState().state;
      });
    }
    if (!found) return {};
    const s = Object.assign({}, found);
    if ("query" in s) s.query = "";
    if ("searchQuery" in s) s.searchQuery = "";
    return s;
  }

  refreshSidebars() {
    for (const win of this.app.workspace.floatingSplit.children) {
      const sb = this.findSidebar(win);
      if (sb) this.markSidebar(sb);
      this.placeToggle(win, sb);
    }
  }

  markSidebar(tabs) {
    const el = tabs.containerEl;
    el.addClass(SIDEBAR_CLS);
    if (!el.wpWidthSet) {
      el.style.setProperty("--wp-sidebar-width", this.sidebarWidth() + "px");
      el.wpWidthSet = true;
    }
    const handle = tabs.resizeHandleEl;
    if (handle && !handle.wpHooked) {
      handle.wpHooked = true;
      // 사이드바처럼 폭을 px로 고정하고 끌어서 바꾼다 (기본 핸들은 비율을 바꾸므로 가로챈다)
      const block = (e) => e.stopImmediatePropagation();
      handle.addEventListener("mousedown", block, true);
      handle.addEventListener("pointerdown", (evt) => {
        if (evt.button !== 0) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
        const doc = handle.ownerDocument;
        const startX = evt.clientX;
        const startW = el.getBoundingClientRect().width;
        let cur = 0;
        doc.body.addClass("is-grabbing");
        const move = (e) => {
          const max = doc.defaultView.innerWidth - 200;
          cur = Math.round(Math.max(150, Math.min(startW + e.clientX - startX, max)));
          el.style.setProperty("--wp-sidebar-width", cur + "px");
        };
        const up = () => {
          doc.removeEventListener("pointermove", move);
          doc.removeEventListener("pointerup", up);
          doc.body.removeClass("is-grabbing");
          if (cur) {
            this.settings.sidebarWidth = cur;
            this.saveData(this.settings);
          }
        };
        doc.addEventListener("pointermove", move);
        doc.addEventListener("pointerup", up);
      }, true);
    }
  }

  // 사이드바 토글 버튼 — 펼침이면 사이드바 탭 줄 맨 앞, 접힘이면 본문 왼쪽 위 탭 줄 맨 앞 (기본 사이드바와 같은 자리)
  placeToggle(win, sb) {
    win.containerEl.querySelectorAll("." + TOGGLE_CLS).forEach((e) => e.remove());
    if (!sb) return;
    const collapsed = sb.containerEl.hasClass(COLLAPSED_CLS);
    let host = sb;
    if (collapsed) {
      host = win.children[1];
      while (host && host.type !== "tabs") host = host.children?.[0];
    }
    const bar = host?.containerEl.querySelector(":scope > .workspace-tab-header-container");
    if (!bar) return;
    const btn = bar.ownerDocument.createElement("div");
    btn.className = `sidebar-toggle-button mod-primary mod-left ${TOGGLE_CLS}`;
    if (!collapsed) btn.addClass("is-open");
    btn.setAttribute("aria-label", collapsed ? "Expand" : "Collapse");
    const native = document.querySelector(".sidebar-toggle-button.mod-left .clickable-icon");
    const icon = bar.ownerDocument.createElement("div");
    icon.className = "clickable-icon";
    if (native) native.childNodes.forEach((n) => icon.appendChild(n.cloneNode(true)));
    else obsidian.setIcon(icon, "panel-left");
    btn.appendChild(icon);
    btn.addEventListener("click", () => this.toggleSidebar(win));
    bar.prepend(btn);
  }

  toggleSidebar(win) {
    const sb = this.findSidebar(win);
    if (!sb) return new obsidian.Notice(T.noSidebar);
    sb.containerEl.toggleClass(COLLAPSED_CLS, !sb.containerEl.hasClass(COLLAPSED_CLS));
    this.placeToggle(win, sb);
  }

  // 기본 명령 「Toggle left sidebar」 — 새 창에 포커스가 있으면 그 창의 사이드바 칸을 접는다
  patchToggleCommand() {
    const cmd = this.app.commands?.commands?.["app:toggle-left-sidebar"];
    if (!cmd) return;
    const orig = { callback: cmd.callback, checkCallback: cmd.checkCallback };
    const target = () => {
      const w = this.activeFloatingWindow();
      return w && this.findSidebar(w) ? w : null;
    };
    if (orig.checkCallback) {
      cmd.checkCallback = (checking) => {
        const w = target();
        if (w) { if (!checking) this.toggleSidebar(w); return true; }
        return orig.checkCallback.call(cmd, checking);
      };
    } else if (orig.callback) {
      cmd.callback = () => {
        const w = target();
        if (w) return this.toggleSidebar(w);
        return orig.callback.call(cmd);
      };
    }
    this.register(() => {
      if (orig.checkCallback) cmd.checkCallback = orig.checkCallback;
      if (orig.callback) cmd.callback = orig.callback;
    });
  }

  // ── 워크스페이스를 새 창으로 ──────────────────────────────────────

  getWorkspaces() {
    const wp = this.app.internalPlugins?.getPluginById?.("workspaces");
    return (wp && wp.enabled && wp.instance && wp.instance.workspaces) || {};
  }

  closeSwitcher() {
    const container = document.querySelector(".workspaces-plus-modal")?.closest(".modal-container");
    const bg = container?.querySelector(".modal-bg");
    if (bg) bg.click();
  }

  async openInNewWindow(name) {
    const ws = this.getWorkspaces()[name];
    if (!ws) return new obsidian.Notice(T.notFound(name));
    try {
      // 메인 영역 → 새 창 하나
      if (ws.main) {
        const leaf = this.app.workspace.openPopoutLeaf();
        await this.build(ws.main, leaf);
      }
      // 워크스페이스에 함께 저장된 별도 창들도 각각 새 창으로 (빈 창은 건너뜀)
      for (const win of ws.floating?.children || []) {
        if (!this.hasContent(win)) continue;
        const data = {};
        if (win.width && win.height) data.size = { width: win.width, height: win.height };
        if (win.x != null && win.y != null) { data.x = win.x; data.y = win.y; }
        const leaf = this.app.workspace.openPopoutLeaf(data);
        await this.build(win, leaf);
      }
    } catch (e) {
      console.error("[workspace-popout]", e);
      new obsidian.Notice(T.failed(e.message));
    }
  }

  hasContent(node) {
    if (node.type === "leaf") return node.state && node.state.type && node.state.type !== "empty";
    return (node.children || []).some((c) => this.hasContent(c));
  }

  // node 하나를 leaf 자리에 재구성한다. leaf는 그 자리에 놓인 빈 탭이다.
  async build(node, leaf) {
    const kids = node.children || [];
    if (node.type === "leaf") {
      await leaf.setViewState(node.state || { type: "empty" });
      return;
    }
    if (node.type === "tabs") {
      const leaves = [leaf];
      for (let i = 1; i < kids.length; i++) {
        leaves.push(this.app.workspace.createLeafInParent(leaf.parent, i));
      }
      for (let i = 0; i < kids.length; i++) await this.build(kids[i], leaves[i]);
      const cur = Math.min(node.currentTab || 0, leaves.length - 1);
      if (leaves[cur]) this.app.workspace.setActiveLeaf(leaves[cur], { focus: false });
      return;
    }
    // split·window: 형제 자리(빈 탭)를 먼저 모두 만든 뒤 각각 안으로 들어간다
    const dir = node.direction === "horizontal" ? "horizontal" : "vertical";
    const slots = [leaf];
    for (let i = 1; i < kids.length; i++) {
      slots.push(this.app.workspace.createLeafBySplit(slots[i - 1], dir));
    }
    // 형제 칸들이 함께 들어 있는 분할 컨테이너 (재귀 전에 잡아 둔다 — 재귀가 칸 안을 다시 감쌀 수 있다)
    const container = kids.length > 1 ? slots[0].parent?.parent : null;
    for (let i = 0; i < kids.length; i++) await this.build(kids[i], slots[i]);
    // 칸 비율 복원 — 저장된 dimension(백분율)을 그 칸에 해당하는 항목에 그대로 넣는다
    if (container) {
      for (let i = 0; i < kids.length; i++) {
        const dim = kids[i].dimension;
        if (typeof dim !== "number") continue;
        let item = slots[i];
        while (item && item.parent !== container) item = item.parent;
        if (item && typeof item.setDimension === "function") item.setDimension(dim);
      }
    }
  }
};
