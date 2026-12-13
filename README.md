# ⭐ star-it-bro

Star files, folders, and projects in VS Code so you never lose track of what matters.

## Features
- **Right-click → Star / Unstar** any file, folder, or workspace project in the Explorer.
- **Yellow `⭐` badge** on the right side of starred items (without recoloring your filenames).
- **Starred** section in the Explorer sidebar (right alongside Outline & Timeline) for one-click access.
- **Persistent** across VS Code restarts.
- **Smart tracking**: automatically updates stars when you rename or move files, and lets you clear missing items in one click.

---

## Installation

### Option 1: Install from VSIX (Recommended)
1. Download the latest `star-it-bro-*.vsix` from [Releases](https://github.com/HavocMercury/star-it-bro/releases).
2. Open VS Code → **Extensions** (`Ctrl+Shift+X`).
3. Click **`...`** (top-right) → **Install from VSIX...** and select the downloaded file.

### Option 2: Build from Source
Requires [Node.js](https://nodejs.org/) and [Git](https://git-scm.com/).

```bash
git clone https://github.com/HavocMercury/star-it-bro.git
cd star-it-bro
npm install
npm run compile
```

Copy `package.json` and the `out/` folder into your VS Code extensions directory:
- **Windows:** `%USERPROFILE%\.vscode\extensions\star-it-bro-0.0.1\`
- **macOS / Linux:** `~/.vscode/extensions/star-it-bro-0.0.1/`

Then reload VS Code (`Ctrl+Shift+P` → **Developer: Reload Window**).


Enjoy!!

---

## Usage
1. Right-click any file, folder, or project in the Explorer and click **Star**.
2. Open the **Starred** section in the Explorer sidebar to jump to any starred item.
3. Click the **Unstar** icon on any item—or **Clear Missing** in the **Starred** header—to clean up.
