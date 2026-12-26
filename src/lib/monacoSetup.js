import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

// Import the editor worker for general Monaco editor tasks.
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

// Import language-specific workers for validation and language services.
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

// Select the appropriate worker based on the language label.
self.MonacoEnvironment = {
  getWorker(_, label) {
    // Handle JSON language services.
    if (label === 'json') return new jsonWorker();

    // Share the CSS worker across CSS, SCSS, and Less.
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();

    // Share the HTML worker across HTML, Handlebars, and Razor.
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();

    // Share the TypeScript worker across TypeScript and JavaScript.
    if (label === 'typescript' || label === 'javascript') return new tsWorker();

    // Fall back to the general editor worker for other labels.
    return new editorWorker();
  },
};

// Configure the React loader to use the local Monaco package instead of the CDN.
loader.config({ monaco });