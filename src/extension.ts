import * as path from 'path';
import * as vscode from 'vscode';

const STORAGE_KEY = 'starFiles.starredUris';

class StarredStore {
  private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri | undefined>();
  readonly onDidChange = this._onDidChange.event;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.syncContextKey();
  }

  getAll(): string[] {
    return this.context.globalState.get<string[]>(STORAGE_KEY, []);
  }

  isStarred(uri: vscode.Uri): boolean {
    return this.getAll().includes(uri.toString());
  }

  async add(uri: vscode.Uri): Promise<void> {
    const key = uri.toString();
    const current = this.getAll();
    if (!current.includes(key)) {
      await this.context.globalState.update(STORAGE_KEY, [...current, key]);
      await this.syncContextKey();
      this._onDidChange.fire(uri);
    }
  }

  async remove(uri: vscode.Uri): Promise<void> {
    const key = uri.toString();
    const current = this.getAll();
    const next = current.filter((item) => item !== key);
    if (next.length !== current.length) {
      await this.context.globalState.update(STORAGE_KEY, next);
      await this.syncContextKey();
      this._onDidChange.fire(uri);
    }
  }

  async replaceAll(uris: string[]): Promise<void> {
    await this.context.globalState.update(STORAGE_KEY, uris);
    await this.syncContextKey();
    this._onDidChange.fire(undefined);
  }

  async rename(oldUri: vscode.Uri, newUri: vscode.Uri): Promise<void> {
    const oldKey = oldUri.toString();
    const newKey = newUri.toString();
    const oldPrefix = oldKey.endsWith('/') ? oldKey : `${oldKey}/`;
    const newPrefix = newKey.endsWith('/') ? newKey : `${newKey}/`;

    let changed = false;
    const next = this.getAll().map((item) => {
      if (item === oldKey) {
        changed = true;
        return newKey;
      }
      if (item.startsWith(oldPrefix)) {
        changed = true;
        return newPrefix + item.slice(oldPrefix.length);
      }
      return item;
    });

    if (changed) {
      await this.replaceAll(next);
    }
  }

  private async syncContextKey(): Promise<void> {
    const map: Record<string, boolean> = {};
    for (const uri of this.getAll()) {
      map[uri] = true;
    }
    await vscode.commands.executeCommand('setContext', STORAGE_KEY, map);
  }
}

class StarDecorationProvider implements vscode.FileDecorationProvider {
  private readonly _onDidChangeFileDecorations = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this._onDidChangeFileDecorations.event;

  constructor(private readonly store: StarredStore) {
    this.store.onDidChange((uri) => {
      this._onDidChangeFileDecorations.fire(uri);
    });
  }

  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (!this.store.isStarred(uri)) {
      return undefined;
    }

    return new vscode.FileDecoration('⭐', 'Starred');
  }
}

class StarredTreeItem extends vscode.TreeItem {
  constructor(
    public readonly resourceUri: vscode.Uri,
    public readonly isDirectory: boolean,
    public readonly exists: boolean
  ) {
    const label = path.basename(resourceUri.fsPath) || resourceUri.toString();
    super(label, vscode.TreeItemCollapsibleState.None);

    this.resourceUri = resourceUri;
    this.tooltip = exists ? resourceUri.fsPath : `${resourceUri.fsPath} (missing)`;
    const relPath = vscode.workspace.asRelativePath(resourceUri, false);
    this.description = exists ? relPath : `${relPath} (missing)`;
    this.iconPath = exists
      ? (isDirectory ? vscode.ThemeIcon.Folder : vscode.ThemeIcon.File)
      : new vscode.ThemeIcon('warning');
    this.contextValue = 'starredItem';
    this.command = exists
      ? {
          command: 'starFiles.openItem',
          title: 'Open Starred Item',
          arguments: [this]
        }
      : undefined;
  }
}

class StarredTreeDataProvider implements vscode.TreeDataProvider<StarredTreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<StarredTreeItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: StarredStore) {
    this.store.onDidChange(() => {
      this._onDidChangeTreeData.fire(undefined);
    });
  }

  getTreeItem(element: StarredTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(): Promise<StarredTreeItem[]> {
    const uris = this.store.getAll().map((raw) => vscode.Uri.parse(raw));
    const items = await Promise.all(
      uris.map(async (uri) => {
        let isDirectory = false;
        let exists = true;
        try {
          const stat = await vscode.workspace.fs.stat(uri);
          isDirectory = (stat.type & vscode.FileType.Directory) !== 0;
        } catch {
          exists = false;
        }
        return new StarredTreeItem(uri, isDirectory, exists);
      })
    );
    return items;
  }
}

function resolveTargetUri(arg?: vscode.Uri | StarredTreeItem): vscode.Uri | undefined {
  if (!arg) {
    return vscode.window.activeTextEditor?.document.uri;
  }
  if (arg instanceof StarredTreeItem) {
    return arg.resourceUri;
  }
  return arg;
}

export function activate(context: vscode.ExtensionContext): void {
  const store = new StarredStore(context);
  const decorationProvider = new StarDecorationProvider(store);
  const treeProvider = new StarredTreeDataProvider(store);

  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(decorationProvider),
    vscode.window.registerTreeDataProvider('starredItems', treeProvider),
    vscode.commands.registerCommand('starFiles.star', async (arg?: vscode.Uri | StarredTreeItem) => {
      const uri = resolveTargetUri(arg);
      if (uri) {
        await store.add(uri);
      }
    }),
    vscode.commands.registerCommand('starFiles.unstar', async (arg?: vscode.Uri | StarredTreeItem) => {
      const uri = resolveTargetUri(arg);
      if (uri) {
        await store.remove(uri);
      }
    }),
    vscode.commands.registerCommand('starFiles.openItem', async (item: StarredTreeItem) => {
      if (item.isDirectory) {
        await vscode.commands.executeCommand('revealInExplorer', item.resourceUri);
      } else {
        await vscode.commands.executeCommand('vscode.open', item.resourceUri);
      }
    }),
    vscode.commands.registerCommand('starFiles.clearMissing', async () => {
      const current = store.getAll();
      const checks = await Promise.all(
        current.map(async (raw) => {
          try {
            await vscode.workspace.fs.stat(vscode.Uri.parse(raw));
            return raw;
          } catch {
            return undefined;
          }
        })
      );
      const valid = checks.filter((item): item is string => item !== undefined);
      if (valid.length !== current.length) {
        await store.replaceAll(valid);
      }
    }),
    vscode.workspace.onDidRenameFiles(async (event) => {
      for (const file of event.files) {
        await store.rename(file.oldUri, file.newUri);
      }
    })
  );
}

export function deactivate(): void {}
