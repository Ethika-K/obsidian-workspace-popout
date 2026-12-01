# Workspace Popout

Open a saved workspace in a **new window** without replacing the layout you are working in — and give every popout window its own file explorer sidebar.

[한국어 설명은 아래에 있습니다.](#한국어)

## Why

Obsidian's core **Workspaces** plugin replaces the whole current window when you load a workspace. Popout windows also have no sidebar, so you can't browse files there. This plugin fixes both.

## Features

### Open a workspace in a new window

- Command: **Open workspace in new window** → pick a workspace from the list.
- With [Workspaces Plus](https://github.com/jsmorabito/obsidian-workspaces-plus) installed, you can also right-click a row in its switcher → **Open in new window**.
- Splits and their ratios are restored. Popout windows saved with the workspace are reopened at their saved size and position. Empty windows are skipped.
- Your current window is never touched.

### Sidebar in popout windows

- Every popout window gets a left pane with **File explorer · Search · Bookmarks** tabs, styled like the built-in sidebar (icon-only tabs, secondary background, collapse button).
- The built-in **Toggle left sidebar** command (and its hotkey) collapses that pane when a popout window has focus. It works as usual in the main window.
- Drag the pane edge to resize. The width is saved (`sidebarWidth` in `data.json`; `0` means "use the main sidebar width").
- Sort order and search display settings follow the main sidebar's views.
- If you close all three tabs in a window, the pane is not added to that window again.

## Requirements

- Desktop only.
- Core **Workspaces** plugin enabled, with at least one saved workspace.
- Optional: **Workspaces Plus** for the right-click entry.

## Installation

Not yet in the community plugin directory. Install manually:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/workspace-popout/`.
3. Reload Obsidian and enable **Workspace Popout** under Settings → Community plugins.

Or use [BRAT](https://github.com/TfTHacker/obsidian42-brat) with this repository URL.

## Notes

- The plugin uses some undocumented Obsidian internals (popout window tree, `app.commands`) to build the sidebar pane and to extend the toggle command. It was tested on Obsidian 1.15.1; a future Obsidian update may break it. Please open an issue if it does.
- Compared with [Window Spaces](https://github.com/edwardsayer/obsidian-window-spaces): Window Spaces saves and restores popout window layouts as its own format. Workspace Popout reuses the workspaces you already saved with the core plugin and adds a sidebar to popouts.
- UI language: Korean if Obsidian's or the system language is Korean, otherwise English.

## License

[MIT](LICENSE)

---

## 한국어

저장해 둔 워크스페이스를 **지금 화면은 그대로 둔 채 새 창으로** 엽니다. 새 창마다 왼쪽에 탐색기 사이드바도 붙입니다.

- **새 창으로 열기**: 명령 「워크스페이스를 새 창으로 열기」를 실행하거나, Workspaces Plus 전환 창에서 행을 우클릭한 뒤 「새 창으로 열기」를 고릅니다. 칸 나눔과 비율, 함께 저장된 별도 창의 크기와 위치까지 되살립니다.
- **새 창 사이드바**: 새 창 맨 왼쪽에 탐색기·검색·북마크 탭 묶음을 붙입니다. 모양은 기본 사이드바와 같습니다. 기본 명령 「Toggle left sidebar」(같은 단축키)를 새 창에서 누르면 그 칸이 접힙니다. 경계를 끌어 바꾼 폭은 저장됩니다.
- **필요한 것**: 데스크톱, 코어 Workspaces 플러그인. 우클릭 메뉴는 Workspaces Plus가 있을 때만 나옵니다.
- **설치**: 릴리스에서 `main.js`·`manifest.json`·`styles.css`를 받아 `.obsidian/plugins/workspace-popout/`에 넣습니다.
- Obsidian 내부 구조를 일부 쓰기 때문에 Obsidian이 업데이트되면 깨질 수 있습니다(1.15.1에서 시험).
