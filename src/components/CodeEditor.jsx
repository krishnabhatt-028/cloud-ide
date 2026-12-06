import Editor from '@monaco-editor/react';
import { languageOf } from '../lib/fs';

export default function CodeEditor({ path, value, onChange }) {
  if (!path) return <div className="empty">Open a file from the explorer</div>;

  return (
    <Editor
      height="100%"
      theme="vs-dark"
      path={path}                       // separate undo history for each file
      language={languageOf(path)}       // syntax highlighting
      value={value}
      onChange={(v) => onChange(path, v ?? '')}
      options={{ fontSize: 14, minimap: { enabled: false }, automaticLayout: true }}
    />
  );
}