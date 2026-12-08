import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { languageOf } from '../lib/fs';
import { setupLanguages, setFilesForCompletion } from '../lib/languages';
import { lintPython } from '../lib/pyLint';

const LANG_LABEL = {
  javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', html: 'HTML',
  css: 'CSS', json: 'JSON', markdown: 'Markdown', plaintext: 'Plain Text',
};

export default function CodeEditor({ path, value, files, onChange }) {
  const monacoRef = useRef(null);
  const editorRef = useRef(null);
  const timers = useRef({});
  const disposables = useRef([]);
  const [ready, setReady] = useState(false);
  const [pos, setPos] = useState({ lineNumber: 1, column: 1 });
  const [counts, setCounts] = useState({ e: 0, w: 0 });

  // completion providers read the newest files from here
  useEffect(() => { setFilesForCompletion(files); }, [files]);

  // ----- give the language engine a model for EVERY file (not only open tabs) -----
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco || !ready) return;
    const active = editorRef.current?.getModel();
    const wanted = new Map();
    for (const [p, c] of Object.entries(files)) {
      if (p.endsWith('.keep')) continue;
      wanted.set(monaco.Uri.parse('file:///' + p).toString(), [p, c]);
    }
    for (const model of monaco.editor.getModels()) {
      const key = model.uri.toString();
      if (!wanted.has(key)) { model.dispose(); continue; }          // file was deleted
      const content = wanted.get(key)[1];
      if (model !== active && model.getValue() !== content) model.setValue(content); // changed from terminal
      wanted.delete(key);
    }
    for (const [p, c] of wanted.values()) {                         // new files
      monaco.editor.createModel(c, languageOf(p), monaco.Uri.parse('file:///' + p));
    }
  }, [files, ready]);

  // ----- clean up when the IDE page closes -----
  useEffect(() => () => {
    disposables.current.forEach((d) => d.dispose());
    Object.values(timers.current).forEach(clearTimeout);
    try {
      // old models must go, or the next workspace would reuse their old content
      monacoRef.current?.editor.getModels().forEach((m) => { if (!m.isDisposed()) m.dispose(); });
    } catch { /* ignore */ }
  }, []);

  // ----- Python checker -----
  function lint(model) {
    const monaco = monacoRef.current;
    if (!monaco || model.getLanguageId() !== 'python') return;
    const version = model.getVersionId();
    lintPython(model.getValue()).then((issues) => {
      if (!issues || model.isDisposed() || model.getVersionId() !== version) return; // text changed meanwhile
      monaco.editor.setModelMarkers(model, 'python', issues.map((i) => ({
        severity: i.sev === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
        message: i.msg,
        startLineNumber: i.line,
        startColumn: i.col,
        endLineNumber: i.endLine,
        endColumn: Math.max(i.endCol, i.col + 1),
        source: 'python',
      })));
    });
  }

  function schedule(model) {                  // wait 600 ms after the last keystroke
    const key = model.uri.toString();
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => lint(model), 600);
  }

  function refreshCounts() {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return setCounts({ e: 0, w: 0 });
    const marks = monaco.editor.getModelMarkers({ resource: model.uri });
    setCounts({
      e: marks.filter((m) => m.severity === monaco.MarkerSeverity.Error).length,
      w: marks.filter((m) => m.severity === monaco.MarkerSeverity.Warning).length,
    });
  }

  function handleMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;
    disposables.current.forEach((d) => d.dispose());
    disposables.current = [
      editor.onDidChangeModelContent(() => { const m = editor.getModel(); if (m) schedule(m); }),
      editor.onDidChangeModel(() => { const m = editor.getModel(); if (m) { lint(m); refreshCounts(); } }),
      editor.onDidChangeCursorPosition((e) => setPos(e.position)),
      monaco.editor.onDidChangeMarkers(refreshCounts),
    ];
    const m = editor.getModel();
    if (m) lint(m);
    setReady(true);
  }

  if (!path) return <div className="empty">Open a file from the explorer</div>;
  const lang = languageOf(path);

  return (
    <div className="ce">
      <div className="ce-main">
        <Editor
          height="100%"
          theme="vs-dark"
          path={'file:///' + path}        // a real file URI so imports between files resolve
          language={lang}
          value={value}
          beforeMount={setupLanguages}
          onMount={handleMount}
          onChange={(v) => onChange(path, v ?? '')}
          options={{
            fontSize: 14,
            minimap: { enabled: false },
            automaticLayout: true,
            tabSize: 4,
            quickSuggestions: true,
            suggestOnTriggerCharacters: true,
          }}
        />
      </div>
      <div className="ide-status">
        <span>{counts.e ? '✖' : '✔'} {counts.e} error{counts.e === 1 ? '' : 's'}</span>
        <span>⚠ {counts.w} warning{counts.w === 1 ? '' : 's'}</span>
        <span className="ide-sp" />
        <span>Ln {pos.lineNumber}, Col {pos.column}</span>
        <span>{LANG_LABEL[lang] ?? lang}</span>
      </div>
    </div>
  );
}