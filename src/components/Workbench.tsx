'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  FolderTree,
  HardDrive,
  Info,
  Loader2,
  Play,
  Save,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  detectLanguageCapability,
  LANGUAGE_CAPABILITIES,
  SupportTier,
} from '@/lib/languageRegistry';
import {
  getBoilerplateForFile,
  registerBoilerplateSnippets,
} from '@/lib/boilerplateRegistry';
import {
  buildTreeFromFlatFiles,
  collectDescendantPaths,
  createDemoWorkspace,
  createLocalFile,
  deleteLocalEntry,
  findFirstOpenableFile,
  findNodeByPath,
  getParentPath,
  insertNodeIntoTree,
  moveLocalEntry,
  openLocalDirectory,
  readDirectoryRecursive,
  readNodeContent,
  removeNodeFromTree,
  rewriteNodePaths,
  supportsNativeDirectoryPicker,
  WorkspaceNode,
  writeNodeContent,
} from '@/lib/localFileSystem';
import { runJavaWithCheerpJ, runRubyInBrowser } from '@/lib/mainThreadRuntimes';

interface OpenTab {
  node: WorkspaceNode;
  content: string;
  dirty: boolean;
}

interface LogLine {
  level: 'stdout' | 'stderr' | 'warn' | 'system';
  text: string;
}

interface SqlTable {
  columns: string[];
  values: unknown[][];
}

export default function Workbench() {
  const [activityTab, setActivityTab] = useState<'explorer' | 'limitations'>('explorer');
  const [workspaceName, setWorkspaceName] = useState<string>('Demo Workspace (15+ Languages)');
  const [rootHandle, setRootHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [tree, setTree] = useState<WorkspaceNode[]>(() => createDemoWorkspace());
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [draggedNodePath, setDraggedNodePath] = useState<string | null>(null);
  const [dropTargetDirPath, setDropTargetDirPath] = useState<string | null>(null);

  const [bottomTab, setBottomTab] = useState<'console' | 'preview'>('console');
  const [logs, setLogs] = useState<LogLine[]>([
    { level: 'system', text: 'Wasm Code Studio initialized. 15 executable browser runtimes ready.' },
  ]);
  const [sqlTables, setSqlTables] = useState<SqlTable[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [loadedRuntimes, setLoadedRuntimes] = useState<string[]>(['JS Worker (Built-in)']);
  const [tierFilter, setTierFilter] = useState<'all' | SupportTier>('all');

  const [hasFsApi, setHasFsApi] = useState(false);
  const [hasSharedArrayBuffer, setHasSharedArrayBuffer] = useState(false);

  const universalWorkerRef = useRef<Worker | null>(null);
  const pythonWorkerRef = useRef<Worker | null>(null);
  const sqlWorkerRef = useRef<Worker | null>(null);
  const fallbackFolderInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const internalDragPathRef = useRef<string | null>(null);

  const registerRuntime = useCallback((label?: string) => {
    if (!label) return;
    setLoadedRuntimes((prev) => (prev.includes(label) ? prev : [...prev, label]));
  }, []);

  const applyMountedWorkspace = useCallback(
    async (
      name: string,
      nextTree: WorkspaceNode[],
      handle: FileSystemDirectoryHandle | null
    ) => {
      setWorkspaceName(name);
      setRootHandle(handle);
      setTree(nextTree);

      const initialExpanded: Record<string, boolean> = {};
      for (const node of nextTree) {
        if (node.kind === 'directory') {
          initialExpanded[node.path] = true;
        }
      }
      setExpandedDirs(initialExpanded);

      const firstFile = findFirstOpenableFile(nextTree);
      if (firstFile) {
        const content = await readNodeContent(firstFile);
        setTabs([{ node: firstFile, content, dirty: false }]);
        setActivePath(firstFile.path);
        const cap = detectLanguageCapability(firstFile.name);
        if (cap.canPreview) setBottomTab('preview');
      } else {
        setTabs([]);
        setActivePath(null);
      }
    },
    []
  );

  // Prevent browser from opening dropped folders/files in native view
  useEffect(() => {
    const isExternalFileDrag = (e: DragEvent) =>
      !internalDragPathRef.current && !!e.dataTransfer?.types?.includes('Files');

    const onWindowDragEnter = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingOver(true);
    };
    const onWindowDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };
    const onWindowDragLeave = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingOver(false);
      }
    };
    const onWindowDrop = async (e: DragEvent) => {
      if (!isExternalFileDrag(e)) {
        internalDragPathRef.current = null;
        setDraggedNodePath(null);
        setDropTargetDirPath(null);
        return;
      }
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOver(false);

      const items = e.dataTransfer?.items;
      if (!items || items.length === 0) return;

      const firstItem = items[0] as DataTransferItem & {
        getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
        webkitGetAsEntry?: () => FileSystemEntry | null;
      };

      if (typeof firstItem.getAsFileSystemHandle === 'function') {
        try {
          const handle = await firstItem.getAsFileSystemHandle();
          if (handle && handle.kind === 'directory') {
            const dirHandle = handle as FileSystemDirectoryHandle;
            const nextTree = await readDirectoryRecursive(dirHandle, '');
            await applyMountedWorkspace(`${dirHandle.name} (Local Disk)`, nextTree, dirHandle);
            setLogs((prev) => [
              ...prev,
              { level: 'system', text: `Mounted dropped folder "${dirHandle.name}" with live disk read/write.` },
            ]);
            return;
          } else if (handle && handle.kind === 'file') {
            const fileHandle = handle as FileSystemFileHandle;
            const node: WorkspaceNode = {
              id: fileHandle.name,
              name: fileHandle.name,
              path: fileHandle.name,
              kind: 'file',
              fileHandle,
            };
            const content = await readNodeContent(node);
            setTabs((prev) => {
              const filtered = prev.filter((t) => t.node.path !== node.path);
              return [...filtered, { node, content, dirty: false }];
            });
            setActivePath(node.path);
            return;
          }
        } catch {
          // Fall through to webkitGetAsEntry
        }
      }

      const flatFiles: Array<{ path: string; name: string; content: string }> = [];
      const readEntry = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
        if (entry.isFile) {
          const fileEntry = entry as FileSystemFileEntry;
          const file = await new Promise<File>((resolve, reject) =>
            fileEntry.file(resolve, reject)
          );
          if (file.size <= 1024 * 1024) {
            const text = await file.text();
            const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
            flatFiles.push({ path: fullPath, name: entry.name, content: text });
          }
        } else if (entry.isDirectory) {
          if (['node_modules', '.git', '.next', '__pycache__'].includes(entry.name)) return;
          const dirEntry = entry as FileSystemDirectoryEntry;
          const reader = dirEntry.createReader();
          const entries = await new Promise<FileSystemEntry[]>((resolve, reject) =>
            reader.readEntries(resolve, reject)
          );
          const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
          for (const child of entries) {
            await readEntry(child, nextPrefix);
          }
        }
      };

      for (const item of Array.from(items)) {
        const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null }).webkitGetAsEntry?.();
        if (entry) {
          await readEntry(entry, '');
        }
      }

      if (flatFiles.length > 0) {
        const { rootName, tree: nextTree } = buildTreeFromFlatFiles(flatFiles);
        await applyMountedWorkspace(`${rootName} (Imported Folder)`, nextTree, null);
        setLogs((prev) => [
          ...prev,
          { level: 'system', text: `Loaded ${flatFiles.length} files from "${rootName}" into IDE.` },
        ]);
      }
    };

    window.addEventListener('dragenter', onWindowDragEnter);
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('dragleave', onWindowDragLeave);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('dragenter', onWindowDragEnter);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('dragleave', onWindowDragLeave);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [applyMountedWorkspace]);

  useEffect(() => {
    setHasFsApi(supportsNativeDirectoryPicker());
    setHasSharedArrayBuffer(typeof SharedArrayBuffer !== 'undefined');
    const initial = tree[0];
    if (initial) {
      setTabs([{ node: initial, content: initial.content || '', dirty: false }]);
      setActivePath(initial.path);
    }
    return () => {
      universalWorkerRef.current?.terminate();
      pythonWorkerRef.current?.terminate();
      sqlWorkerRef.current?.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t) => t.node.path === activePath) || null,
    [tabs, activePath]
  );

  const activeCapability = useMemo(
    () => (activeTab ? detectLanguageCapability(activeTab.node.name) : null),
    [activeTab]
  );

  const handleOpenFile = async (node: WorkspaceNode) => {
    if (node.kind === 'directory') {
      setExpandedDirs((prev) => ({ ...prev, [node.path]: !prev[node.path] }));
      return;
    }
    const existing = tabs.find((t) => t.node.path === node.path);
    if (existing) {
      setActivePath(node.path);
      return;
    }
    const content = await readNodeContent(node);
    setTabs((prev) => [...prev, { node, content, dirty: false }]);
    setActivePath(node.path);

    const cap = detectLanguageCapability(node.name);
    if (cap.canPreview) {
      setBottomTab('preview');
    }
  };

  const handleCloseTab = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTabs((prev) => {
      const next = prev.filter((t) => t.node.path !== path);
      if (activePath === path) {
        setActivePath(next.length > 0 ? next[next.length - 1].node.path : null);
      }
      return next;
    });
  };

  const handleEditorChange = (val: string | undefined) => {
    if (!activePath) return;
    const nextVal = val ?? '';
    setTabs((prev) =>
      prev.map((t) => (t.node.path === activePath ? { ...t, content: nextVal, dirty: true } : t))
    );
  };

  const handleSaveActive = useCallback(async () => {
    if (!activeTab) return;
    const wroteToDisk = await writeNodeContent(activeTab.node, activeTab.content);
    setTabs((prev) =>
      prev.map((t) => (t.node.path === activeTab.node.path ? { ...t, dirty: false } : t))
    );
    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: wroteToDisk
          ? `Saved "${activeTab.node.path}" directly to local PC disk.`
          : `Saved "${activeTab.node.path}" in browser workspace buffer.`,
      },
    ]);
  }, [activeTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveActive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveActive]);

  const handlePickLocalFolder = async () => {
    try {
      const res = await openLocalDirectory();
      await applyMountedWorkspace(`${res.rootName} (Local Disk)`, res.tree, res.rootHandle);
      setLogs((prev) => [
        ...prev,
        { level: 'system', text: `Mounted local folder "${res.rootName}" with read/write access.` },
      ]);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Folder mount failed (${(err as Error).message}). Using folder picker fallback...`,
          },
        ]);
        fallbackFolderInputRef.current?.click();
      }
    }
  };

  const handleFallbackFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const flatFiles: Array<{ path: string; name: string; content: string }> = [];
    for (const file of Array.from(fileList)) {
      const relPath = file.webkitRelativePath || file.name;
      if (relPath.includes('node_modules/') || relPath.includes('.git/')) continue;
      if (file.size > 1024 * 1024) continue;
      const text = await file.text();
      flatFiles.push({ path: relPath, name: file.name, content: text });
    }
    const { rootName, tree: nextTree } = buildTreeFromFlatFiles(flatFiles);
    await applyMountedWorkspace(`${rootName} (Imported Folder)`, nextTree, null);
    setLogs((prev) => [
      ...prev,
      { level: 'system', text: `Imported folder "${rootName}" (${flatFiles.length} files).` },
    ]);
    e.target.value = '';
  };

  const handleNewFile = async () => {
    const fileName = window.prompt('Enter new file name (e.g., Main.java, script.py, app.cpp, query.sql):');
    if (!fileName || !fileName.trim()) return;
    const cleanName = fileName.trim();
    const initialContent = getBoilerplateForFile(cleanName);

    let newNode: WorkspaceNode;
    if (rootHandle) {
      newNode = await createLocalFile(rootHandle, cleanName, initialContent);
    } else {
      newNode = {
        id: cleanName,
        name: cleanName,
        path: cleanName,
        kind: 'file',
        content: initialContent,
      };
    }
    setTree((prev) => [...prev, newNode]);
    await handleOpenFile(newNode);
  };

  const handleEditorMount: OnMount = (_editor, monaco) => {
    registerBoilerplateSnippets(monaco);
  };

  const handleDeleteNode = async (node: WorkspaceNode, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const isDir = node.kind === 'directory';
    const diskNote = rootHandle ? ' from your local PC disk' : '';
    const dirNote = isDir ? ' and all of its contents' : '';
    const confirmed = window.confirm(`Delete "${node.path}"${dirNote}${diskNote}?`);
    if (!confirmed) return;

    if (rootHandle) {
      try {
        await deleteLocalEntry(rootHandle, node.path, isDir);
      } catch (err) {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Failed to delete "${node.path}" from disk: ${err instanceof Error ? err.message : String(err)}`,
          },
        ]);
        return;
      }
    }

    const removedPaths = collectDescendantPaths(node);
    setTree((prev) => removeNodeFromTree(prev, node.path));
    setTabs((prev) => {
      const next = prev.filter((t) => !removedPaths.has(t.node.path));
      if (activePath && removedPaths.has(activePath)) {
        setActivePath(next.length > 0 ? next[next.length - 1].node.path : null);
      }
      return next;
    });
    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: `Deleted "${node.path}"${rootHandle ? ' from local PC disk' : ' from workspace'}.`,
      },
    ]);
  };

  const handleRelocateNode = async (sourcePath: string, targetDirPath: string) => {
    const sourceNode = findNodeByPath(tree, sourcePath);
    if (!sourceNode) return;

    if (
      sourceNode.kind === 'directory' &&
      (targetDirPath === sourcePath || targetDirPath.startsWith(`${sourcePath}/`))
    ) {
      return;
    }
    if (getParentPath(sourcePath) === targetDirPath) return;

    const newPath = targetDirPath ? `${targetDirPath}/${sourceNode.name}` : sourceNode.name;
    if (findNodeByPath(tree, newPath)) {
      setLogs((prev) => [
        ...prev,
        { level: 'warn', text: `Cannot move "${sourceNode.name}": "${newPath}" already exists.` },
      ]);
      return;
    }

    let movedNode: WorkspaceNode;
    if (rootHandle) {
      try {
        movedNode = await moveLocalEntry(rootHandle, sourceNode, targetDirPath);
      } catch (err) {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Failed to move "${sourcePath}" on disk: ${err instanceof Error ? err.message : String(err)}`,
          },
        ]);
        return;
      }
    } else {
      movedNode = rewriteNodePaths(sourceNode, newPath);
    }

    const indexMovedNodes = (node: WorkspaceNode, map = new Map<string, WorkspaceNode>()) => {
      map.set(node.path, node);
      if (node.kind === 'directory' && node.children) {
        for (const child of node.children) indexMovedNodes(child, map);
      }
      return map;
    };
    const movedMap = indexMovedNodes(movedNode);
    const mapOldToNewPath = (oldPath: string): string | null => {
      if (oldPath === sourcePath) return newPath;
      if (sourceNode.kind === 'directory' && oldPath.startsWith(`${sourcePath}/`)) {
        return `${newPath}${oldPath.slice(sourcePath.length)}`;
      }
      return null;
    };

    setTree((prev) => insertNodeIntoTree(removeNodeFromTree(prev, sourcePath), targetDirPath, movedNode));
    if (targetDirPath) {
      setExpandedDirs((prev) => ({ ...prev, [targetDirPath]: true }));
    }

    setTabs((prev) =>
      prev.map((tab) => {
        const nextTabPath = mapOldToNewPath(tab.node.path);
        if (!nextTabPath) return tab;
        const updatedNode = movedMap.get(nextTabPath);
        return updatedNode ? { ...tab, node: updatedNode } : tab;
      })
    );
    setActivePath((prev) => {
      if (!prev) return prev;
      return mapOldToNewPath(prev) ?? prev;
    });

    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: `Moved "${sourcePath}" to "${newPath}"${rootHandle ? ' on local PC disk' : ''}.`,
      },
    ]);
  };

  const handleDownloadActiveFile = () => {
    if (!activeTab) return;
    const blob = new Blob([activeTab.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTab.node.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStopWorkers = () => {
    universalWorkerRef.current?.terminate();
    universalWorkerRef.current = null;
    pythonWorkerRef.current?.terminate();
    pythonWorkerRef.current = null;
    sqlWorkerRef.current?.terminate();
    sqlWorkerRef.current = null;
    setIsRunning(false);
    setLogs((prev) => [
      ...prev,
      { level: 'warn', text: 'Execution terminated and sandbox workers reset.' },
    ]);
  };

  const handleRunActive = async () => {
    if (!activeTab || !activeCapability || !activeCapability.canRun || isRunning) return;

    setBottomTab('console');
    setSqlTables([]);
    setIsRunning(true);
    const code = activeTab.content;
    const langId = activeCapability.id;

    // 1. Python (Pyodide Wasm Worker)
    if (langId === 'python') {
      setLogs([{ level: 'system', text: `Executing ${activeTab.node.name} in Pyodide Wasm...` }]);
      if (!pythonWorkerRef.current) {
        pythonWorkerRef.current = new Worker('/workers/python.worker.js', { type: 'module' });
      }
      const worker = pythonWorkerRef.current;
      worker.onmessage = (e) => {
        if (e.data.type === 'status') {
          setLogs((prev) => [...prev, { level: 'system', text: e.data.message }]);
        } else if (e.data.type === 'result') {
          registerRuntime(e.data.runtimeLabel);
          setLogs([
            ...e.data.logs,
            { level: 'system', text: `Python finished in ${e.data.durationMs} ms.` },
          ]);
          setIsRunning(false);
        }
      };
      worker.postMessage({ code });
      return;
    }

    // 2. SQL (SQLite Wasm Worker)
    if (langId === 'sql') {
      setLogs([{ level: 'system', text: `Executing ${activeTab.node.name} in SQLite Wasm...` }]);
      if (!sqlWorkerRef.current) {
        sqlWorkerRef.current = new Worker('/workers/sql.worker.js');
      }
      const worker = sqlWorkerRef.current;
      worker.onmessage = (e) => {
        if (e.data.type === 'status') {
          setLogs((prev) => [...prev, { level: 'system', text: e.data.message }]);
        } else if (e.data.type === 'result') {
          registerRuntime(e.data.runtimeLabel);
          setSqlTables(e.data.tables || []);
          setLogs([
            ...e.data.logs,
            { level: 'system', text: `SQLite finished in ${e.data.durationMs} ms.` },
          ]);
          setIsRunning(false);
        }
      };
      worker.postMessage({ code });
      return;
    }

    // 3. Ruby 4.0 WASI (Main-thread WASI bridge)
    if (langId === 'ruby') {
      setLogs([{ level: 'system', text: `Executing ${activeTab.node.name} in CRuby 4.0 WASI...` }]);
      try {
        const res = await runRubyInBrowser(code, (msg) =>
          setLogs((prev) => [...prev, { level: 'system', text: msg }])
        );
        registerRuntime(res.runtimeLabel);
        setLogs([
          ...res.logs,
          { level: 'system', text: `Ruby finished in ${res.durationMs} ms.` },
        ]);
      } catch (err) {
        setLogs([
          { level: 'stderr', text: err instanceof Error ? err.message : String(err) },
        ]);
      } finally {
        setIsRunning(false);
      }
      return;
    }

    // 4. Java (CheerpJ 3.0 OpenJDK Wasm)
    if (langId === 'java') {
      setLogs([{ level: 'system', text: `Compiling & running ${activeTab.node.name} in OpenJDK Wasm...` }]);
      try {
        const res = await runJavaWithCheerpJ(code, activeTab.node.name, (msg) =>
          setLogs((prev) => [...prev, { level: 'system', text: msg }])
        );
        registerRuntime(res.runtimeLabel);
        setLogs([
          ...res.logs,
          { level: 'system', text: `Java finished in ${res.durationMs} ms.` },
        ]);
      } catch (err) {
        setLogs([
          { level: 'stderr', text: err instanceof Error ? err.message : String(err) },
        ]);
      } finally {
        setIsRunning(false);
      }
      return;
    }

    // 5. All other 11 languages via Universal Sandbox Worker
    setLogs([
      {
        level: 'system',
        text: `Running ${activeTab.node.name} (${activeCapability.name}) in Wasm/Worker sandbox...`,
      },
    ]);
    if (!universalWorkerRef.current) {
      universalWorkerRef.current = new Worker('/workers/universal.worker.js');
    }
    const worker = universalWorkerRef.current;
    worker.onmessage = (e) => {
      if (e.data.type === 'status') {
        setLogs((prev) => [...prev, { level: 'system', text: e.data.message }]);
      } else if (e.data.type === 'result') {
        registerRuntime(e.data.runtimeLabel);
        setLogs([
          ...e.data.logs,
          { level: 'system', text: `${activeCapability.name} finished in ${e.data.durationMs} ms.` },
        ]);
        setIsRunning(false);
      }
    };
    worker.onerror = (err) => {
      setLogs([
        { level: 'stderr', text: `Worker error: ${err.message || 'Execution failed'}` },
      ]);
      universalWorkerRef.current?.terminate();
      universalWorkerRef.current = null;
      setIsRunning(false);
    };
    worker.postMessage({ langId, code });
  };

  const renderTreeNodes = (nodes: WorkspaceNode[], depth = 0) =>
    nodes.map((node) => {
      const cap = node.kind === 'file' ? detectLanguageCapability(node.name) : null;
      const isExpanded = !!expandedDirs[node.path];
      const tierDotColor =
        cap?.tier === 'wasm-full'
          ? 'bg-emerald-400'
          : cap?.tier === 'preview-only'
          ? 'bg-sky-400'
          : cap?.tier === 'wasm-tooling-only'
          ? 'bg-amber-400'
          : 'bg-rose-400';

      const targetDirForDrop = node.kind === 'directory' ? node.path : getParentPath(node.path);
      const isDropTarget =
        draggedNodePath !== null &&
        draggedNodePath !== node.path &&
        dropTargetDirPath === targetDirForDrop &&
        node.kind === 'directory';

      return (
        <div key={node.id}>
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              internalDragPathRef.current = node.path;
              setDraggedNodePath(node.path);
              e.dataTransfer.setData('application/x-wasm-studio-node', node.path);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (!internalDragPathRef.current) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'move';
              setDropTargetDirPath(targetDirForDrop);
            }}
            onDrop={(e) => {
              const sourcePath =
                internalDragPathRef.current ||
                e.dataTransfer.getData('application/x-wasm-studio-node');
              if (!sourcePath) return;
              e.preventDefault();
              e.stopPropagation();
              internalDragPathRef.current = null;
              setDraggedNodePath(null);
              setDropTargetDirPath(null);
              void handleRelocateNode(sourcePath, targetDirForDrop);
            }}
            onDragEnd={() => {
              internalDragPathRef.current = null;
              setDraggedNodePath(null);
              setDropTargetDirPath(null);
            }}
            style={{ paddingLeft: `${10 + depth * 12}px` }}
            className={`group w-full flex items-center justify-between pr-2 py-1 text-left text-xs hover:bg-[#2a2d2e] ${
              draggedNodePath === node.path ? 'opacity-50' : ''
            } ${
              isDropTarget
                ? 'bg-[#094771]/70 ring-1 ring-inset ring-sky-400 text-white'
                : activePath === node.path
                ? 'bg-[#37373d] text-white'
                : 'text-[#cccccc]'
            }`}
          >
            <button
              onClick={() => handleOpenFile(node)}
              className="flex-1 min-w-0 flex items-center gap-1 text-left truncate"
            >
              {node.kind === 'directory' ? (
                <>
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                  )}
                  <FolderOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                </>
              ) : (
                <FileCode2 className="w-3.5 h-3.5 text-sky-300 shrink-0 ml-3.5" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            <div className="flex items-center gap-1.5 shrink-0 ml-1">
              <button
                onClick={(e) => handleDeleteNode(node, e)}
                title={`Delete ${node.name}`}
                aria-label={`Delete ${node.name}`}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:bg-[#3e3e42] text-[#858585] hover:text-rose-400 transition-opacity"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              {cap && (
                <span
                  title={cap.tierLabel}
                  className={`w-2 h-2 rounded-full shrink-0 ${tierDotColor}`}
                />
              )}
            </div>
          </div>
          {node.kind === 'directory' &&
            isExpanded &&
            node.children &&
            renderTreeNodes(node.children, depth + 1)}
        </div>
      );
    });

  const filteredCapabilities = useMemo(() => {
    if (tierFilter === 'all') return LANGUAGE_CAPABILITIES;
    return LANGUAGE_CAPABILITIES.filter((c) => c.tier === tierFilter);
  }, [tierFilter]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#1e1e1e] text-[#cccccc] select-none overflow-hidden font-sans relative">
      {/* Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-[#0e639c]/30 backdrop-blur-xs border-2 border-dashed border-sky-400 flex flex-col items-center justify-center pointer-events-none">
          <UploadCloud className="w-12 h-12 text-sky-300 mb-2" />
          <p className="text-base font-semibold text-white">
            Drop folder or file to open inside Wasm Code Studio
          </p>
          <p className="text-xs text-sky-200 mt-1">
            Mounted directly in your browser workspace — zero server uploads
          </p>
        </div>
      )}

      {/* Hidden directory input for Firefox/Safari/fallback */}
      <input
        ref={(el) => {
          fallbackFolderInputRef.current = el;
          if (el) {
            el.webkitdirectory = true;
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
        }}
        type="file"
        multiple
        className="hidden"
        onChange={handleFallbackFolderUpload}
      />

      {/* Top Title / Action Bar */}
      <header className="h-9 bg-[#323233] border-b border-[#252526] flex items-center justify-between px-3 text-xs">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-sky-400" />
          <span className="font-semibold text-white">Wasm Code Studio</span>
          <span className="px-1.5 py-0.5 rounded bg-[#252526] text-[11px] text-emerald-400 border border-emerald-500/30">
            15+ Languages • 100% Client-Side
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeTab && (
            <>
              <button
                onClick={handleSaveActive}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42] text-white"
                title="Save to local disk (Ctrl/Cmd+S)"
              >
                <Save className="w-3.5 h-3.5 text-sky-400" />
                Save
              </button>
              <button
                onClick={handleDownloadActiveFile}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42]"
                title="Download copy of current file"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDeleteNode(activeTab.node)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-rose-900/60 hover:text-rose-200"
                title="Delete current file"
                aria-label="Delete current file"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {isRunning && (
            <button
              onClick={handleStopWorkers}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-medium"
              title="Terminate active worker"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}

          {activeCapability?.canRun && (
            <button
              onClick={handleRunActive}
              disabled={isRunning}
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium"
            >
              {isRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              Run in Wasm
            </button>
          )}
        </div>
      </header>

      {/* Main Workbench Area */}
      <div className="flex-1 flex min-h-0">
        {/* Activity Bar */}
        <aside className="w-12 bg-[#333333] border-r border-[#252526] flex flex-col items-center py-2 gap-3">
          <button
            onClick={() => setActivityTab('explorer')}
            className={`p-2 rounded ${
              activityTab === 'explorer' ? 'text-white border-l-2 border-sky-400' : 'text-[#858585] hover:text-white'
            }`}
            title="Local File Explorer"
          >
            <FolderTree className="w-5 h-5" />
          </button>
          <button
            onClick={() => setActivityTab('limitations')}
            className={`p-2 rounded ${
              activityTab === 'limitations'
                ? 'text-white border-l-2 border-amber-400'
                : 'text-[#858585] hover:text-white'
            }`}
            title="Language Support & Browser Limitations"
          >
            <ShieldAlert className="w-5 h-5" />
          </button>
        </aside>

        {/* Primary Side Bar */}
        <aside className="w-72 bg-[#252526] border-r border-[#1e1e1e] flex flex-col min-h-0">
          {activityTab === 'explorer' ? (
            <>
              <div className="p-2.5 border-b border-[#1e1e1e] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
                    Explorer
                  </span>
                  <button
                    onClick={handleNewFile}
                    className="p-1 rounded hover:bg-[#37373d]"
                    title="New File"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {hasFsApi ? (
                  <button
                    onClick={handlePickLocalFolder}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Open Local PC Folder
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                      Direct disk handles (<code>showDirectoryPicker</code>) are disabled in this browser. Select a folder below or drag & drop any folder onto this window.
                    </div>
                    <button
                      onClick={() => fallbackFolderInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Select Local Folder
                    </button>
                  </div>
                )}

                <div className="text-[11px] text-[#969696] truncate" title={workspaceName}>
                  Workspace: <span className="text-[#cccccc]">{workspaceName}</span>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  if (!internalDragPathRef.current) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTargetDirPath('');
                }}
                onDrop={(e) => {
                  const sourcePath =
                    internalDragPathRef.current ||
                    e.dataTransfer.getData('application/x-wasm-studio-node');
                  if (!sourcePath) return;
                  e.preventDefault();
                  internalDragPathRef.current = null;
                  setDraggedNodePath(null);
                  setDropTargetDirPath(null);
                  void handleRelocateNode(sourcePath, '');
                }}
                className={`flex-1 overflow-y-auto py-1 ${
                  draggedNodePath && dropTargetDirPath === ''
                    ? 'ring-1 ring-inset ring-sky-400/70 bg-[#094771]/20'
                    : ''
                }`}
              >
                {renderTreeNodes(tree)}
              </div>

              {/* Legend */}
              <div className="p-2.5 border-t border-[#1e1e1e] text-[11px] text-[#969696] space-y-1">
                <div className="font-semibold text-[#bbbbbb]">Runtime Indicators</div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Wasm / Worker Executable (15)
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-400" /> Live Preview / Validation
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Syntax Only (Exceeds Tab RAM)
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> Blocked by Browser Sandbox
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              <div className="font-semibold uppercase tracking-wider text-[11px] text-amber-300">
                Client-Side Capability Audit
              </div>

              <div className="p-2.5 rounded bg-[#1e1e1e] border border-[#333333] space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span>Local Disk API:</span>
                  <span className={hasFsApi ? 'text-emerald-400' : 'text-amber-400'}>
                    {hasFsApi ? 'Available (Read/Write)' : 'Fallback / Drag-Drop'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>SharedArrayBuffer:</span>
                  <span className={hasSharedArrayBuffer ? 'text-emerald-400' : 'text-amber-400'}>
                    {hasSharedArrayBuffer ? 'Isolated (COOP/COEP)' : 'Single-Threaded'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Loaded Runtimes:</span>
                  <span className="text-sky-300">{loadedRuntimes.length}</span>
                </div>
                <div className="text-[#858585] pt-1">
                  Browser tabs enforce a ~2–4 GB Wasm heap ceiling and block raw TCP/UDP sockets or host processes.
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['all', 'wasm-full', 'preview-only', 'wasm-tooling-only', 'unsupported-browser'] as const).map(
                  (f) => (
                    <button
                      key={f}
                      onClick={() => setTierFilter(f)}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        tierFilter === f ? 'bg-sky-600 text-white' : 'bg-[#333333] text-[#cccccc]'
                      }`}
                    >
                      {f === 'all' ? 'All' : f}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-2">
                {filteredCapabilities.map((cap) => (
                  <div
                    key={cap.id}
                    className="p-2 rounded bg-[#1e1e1e] border border-[#333333] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{cap.name}</span>
                      <span className="text-[10px] text-[#969696]">{cap.approxPayload}</span>
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        cap.tier === 'wasm-full'
                          ? 'text-emerald-400'
                          : cap.tier === 'preview-only'
                          ? 'text-sky-400'
                          : cap.tier === 'wasm-tooling-only'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {cap.tierLabel}
                    </div>
                    <p className="text-[11px] text-[#a0a0a0] leading-relaxed">{cap.limitationSummary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Center Editor + Bottom Console Split */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Open File Tabs */}
          <div className="h-9 bg-[#252526] flex items-center overflow-x-auto border-b border-[#1e1e1e]">
            {tabs.map((tab) => {
              const isActive = tab.node.path === activePath;
              return (
                <div
                  key={tab.node.path}
                  onClick={() => setActivePath(tab.node.path)}
                  className={`h-full flex items-center gap-2 px-3 text-xs cursor-pointer border-r border-[#1e1e1e] ${
                    isActive
                      ? 'bg-[#1e1e1e] text-white border-t-2 border-t-sky-400'
                      : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#2a2a2a]'
                  }`}
                >
                  <span>{tab.node.name}</span>
                  {tab.dirty && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                  <button
                    onClick={(e) => handleCloseTab(tab.node.path, e)}
                    className="hover:bg-[#3c3c3c] rounded p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Transparent Limitation Banner for Partial / Unsupported Languages */}
          {activeCapability &&
            (activeCapability.tier === 'wasm-tooling-only' ||
              activeCapability.tier === 'unsupported-browser') && (
              <div className="bg-amber-950/60 border-b border-amber-500/40 px-4 py-2 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-amber-200">
                      {activeCapability.name} — {activeCapability.tierLabel}:
                    </span>{' '}
                    <span className="text-amber-100/90">{activeCapability.limitationSummary}</span>
                    <div className="text-[11px] text-amber-200/70 mt-0.5">{activeCapability.details}</div>
                  </div>
                </div>
                <button
                  onClick={() => setActivityTab('limitations')}
                  className="shrink-0 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px]"
                >
                  View Matrix
                </button>
              </div>
            )}

          {/* Monaco Editor */}
          <div className="flex-1 min-h-0">
            {activeTab && activeCapability ? (
              <Editor
                height="100%"
                theme="vs-dark"
                path={activeTab.node.path}
                language={activeCapability.monacoLanguage}
                value={activeTab.content}
                onMount={handleEditorMount}
                onChange={handleEditorChange}
                options={{
                  minimap: { enabled: true },
                  fontSize: 14,
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  tabSize: 2,
                  snippetSuggestions: 'top',
                  tabCompletion: 'on',
                }}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-sm text-[#858585] gap-2">
                <Info className="w-6 h-6 text-sky-400" />
                <p>Select a file from the Explorer, click Open Local PC Folder, or drag & drop a folder here.</p>
              </div>
            )}
          </div>

          {/* Bottom Output & Live Preview Panel */}
          <section className="h-56 bg-[#1e1e1e] border-t border-[#333333] flex flex-col">
            <div className="h-8 bg-[#252526] px-3 flex items-center justify-between border-b border-[#1e1e1e] text-xs">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setBottomTab('console')}
                  className={`flex items-center gap-1.5 h-8 border-b-2 ${
                    bottomTab === 'console'
                      ? 'border-sky-400 text-white'
                      : 'border-transparent text-[#858585] hover:text-white'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Wasm Output Console
                </button>
                <button
                  onClick={() => setBottomTab('preview')}
                  className={`flex items-center gap-1.5 h-8 border-b-2 ${
                    bottomTab === 'preview'
                      ? 'border-sky-400 text-white'
                      : 'border-transparent text-[#858585] hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Live Preview
                </button>
              </div>
              <button
                onClick={() => {
                  setLogs([]);
                  setSqlTables([]);
                }}
                className="text-[11px] text-[#858585] hover:text-white"
              >
                Clear
              </button>
            </div>

            <div className="flex-1 overflow-auto p-3 font-mono text-xs select-text">
              {bottomTab === 'console' ? (
                <div className="space-y-1.5">
                  {logs.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.level === 'stderr'
                          ? 'text-rose-400 whitespace-pre-wrap'
                          : line.level === 'warn'
                          ? 'text-amber-300 whitespace-pre-wrap'
                          : line.level === 'system'
                          ? 'text-sky-400'
                          : 'text-[#e5e5e5] whitespace-pre-wrap'
                      }
                    >
                      {line.text}
                    </div>
                  ))}

                  {sqlTables.map((table, tIdx) => (
                    <div key={tIdx} className="mt-2 overflow-x-auto border border-[#333333] rounded">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#252526] text-sky-300">
                          <tr>
                            {table.columns.map((col, cIdx) => (
                              <th key={cIdx} className="px-2.5 py-1 border-b border-[#333333]">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.values.map((row, rIdx) => (
                            <tr key={rIdx} className="border-b border-[#2a2a2a]">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-2.5 py-1 text-[#d4d4d4]">
                                  {String(cell)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              ) : activeTab && activeCapability?.canPreview ? (
                activeCapability.id === 'html-svg' ? (
                  <iframe
                    title="Sandboxed HTML Preview"
                    sandbox="allow-scripts"
                    srcDoc={activeTab.content}
                    className="w-full h-full bg-white rounded border-0"
                  />
                ) : (
                  <pre className="whitespace-pre-wrap text-sm text-[#e2e8f0] font-sans leading-relaxed">
                    {activeTab.content}
                  </pre>
                )
              ) : (
                <div className="text-[#858585]">
                  Live preview is available for HTML, SVG, and Markdown files.
                </div>
              )}
            </div>
          </section>
        </main>
      </div>

      {/* VS Code-style Status Bar */}
      <footer className="h-6 bg-[#007acc] text-white px-3 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" />
            {rootHandle ? 'Local PC Disk Connected' : 'Browser Sandbox Workspace'}
          </span>
          <span className="opacity-85 truncate max-w-xl">
            Loaded Runtimes: {loadedRuntimes.join(' • ')}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {activeCapability && (
            <button
              onClick={() => setActivityTab('limitations')}
              className="hover:underline flex items-center gap-1"
              title="Click to inspect language & browser limitations"
            >
              <span>{activeCapability.name}:</span>
              <span className="font-semibold">{activeCapability.tierLabel}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
