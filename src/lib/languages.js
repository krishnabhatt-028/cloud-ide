// ---------- shared data ----------
let filesRef = {};   // latest workspace files, so providers can read other files
export const setFilesForCompletion = (f) => { filesRef = f; };

// Python reserved words used for editor suggestions.
const PY_KEYWORDS = ['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
  'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import',
  'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'];

// Built-in Python functions and their signatures for completion and hover.
const PY_BUILTINS = {
  print: 'print(*values, sep=" ", end="\\n")',
  len: 'len(obj) -> int',
  range: 'range(start, stop[, step])',
  input: 'input(prompt="") -> str',
  int: 'int(x=0) -> int',
  str: 'str(object="") -> str',
  float: 'float(x=0.0) -> float',
  bool: 'bool(x=False) -> bool',
  list: 'list(iterable=()) -> list',
  dict: 'dict(**kwargs) -> dict',
  set: 'set(iterable=()) -> set',
  tuple: 'tuple(iterable=()) -> tuple',
  sum: 'sum(iterable, start=0)',
  min: 'min(iterable, *, key=None)',
  max: 'max(iterable, *, key=None)',
  abs: 'abs(x)',
  round: 'round(number, ndigits=None)',
  sorted: 'sorted(iterable, *, key=None, reverse=False)',
  reversed: 'reversed(sequence)',
  enumerate: 'enumerate(iterable, start=0)',
  zip: 'zip(*iterables)',
  map: 'map(function, iterable)',
  filter: 'filter(function, iterable)',
  any: 'any(iterable) -> bool',
  all: 'all(iterable) -> bool',
  isinstance: 'isinstance(obj, classinfo) -> bool',
  type: 'type(object)',
  open: 'open(file, mode="r", encoding=None)',
};

// Common Python modules and their available members.
const PY_MODULES = {
  math: ['sqrt', 'pi', 'e', 'floor', 'ceil', 'sin', 'cos', 'tan', 'log', 'pow', 'factorial', 'gcd'],
  random: ['random', 'randint', 'choice', 'shuffle', 'sample', 'seed', 'uniform'],
  json: ['dumps', 'loads', 'dump', 'load'],
  os: ['getcwd', 'listdir', 'path', 'environ', 'makedirs', 'remove'],
  sys: ['argv', 'path', 'version', 'exit', 'stdout', 'stderr'],
  datetime: ['datetime', 'date', 'timedelta', 'timezone'],
  time: ['time', 'sleep', 'perf_counter'],
  re: ['match', 'search', 'findall', 'sub', 'compile', 'split'],
};

// Reusable Python code snippets for editor autocomplete.
const PY_SNIPPETS = [
  ['def', 'def ${1:name}(${2:args}):\n\t${0:pass}', 'function'],
  ['class', 'class ${1:Name}:\n\tdef __init__(self${2}):\n\t\t${0:pass}', 'class'],
  ['for', 'for ${1:item} in ${2:items}:\n\t${0:pass}', 'for loop'],
  ['while', 'while ${1:condition}:\n\t${0:pass}', 'while loop'],
  ['if', 'if ${1:condition}:\n\t${0:pass}', 'if statement'],
  ['ifmain', 'if __name__ == "__main__":\n\t${0:main()}', 'main guard'],
  ['try', 'try:\n\t${1:pass}\nexcept ${2:Exception} as ${3:e}:\n\t${0:print(${3:e})}', 'try / except'],
  ['with', 'with open(${1:"file.txt"}) as ${2:f}:\n\t${0:pass}', 'with open'],
  ['lc', '[${1:x} for ${2:x} in ${3:items}]', 'list comprehension'],
];

// Reusable JavaScript and TypeScript code snippets.
const JS_SNIPPETS = [
  ['clg', 'console.log(${1});', 'console.log()'],
  ['fn', 'function ${1:name}(${2}) {\n\t${0}\n}', 'function'],
  ['afn', 'const ${1:name} = (${2}) => {\n\t${0}\n};', 'arrow function'],
  ['forof', 'for (const ${1:item} of ${2:items}) {\n\t${0}\n}', 'for...of loop'],
  ['imp', "import { ${2} } from '${1}';", 'import'],
  ['timeout', 'setTimeout(() => {\n\t${0}\n}, ${1:1000});', 'setTimeout'],
  ['trycatch', 'try {\n\t${1}\n} catch (err) {\n\t${0:console.error(err);}\n}', 'try / catch'],
];

// finds "def name(args)", "class Name" and (top-level) "NAME = value" in Python source
function parseDefs(source, topLevelOnly = false) {
  // Collect definitions found in the Python source.
  const defs = [];
  // Restrict matching to top-level definitions when requested.
  const indent = topLevelOnly ? '' : '[ \\t]*';
  // Match function and class declarations, including optional async functions.
  const re = new RegExp(
    `^${indent}(?:async[ \\t]+)?(def|class)[ \\t]+([A-Za-z_]\\w*)[ \\t]*(\\([^)]*\\))?`, 'gm');
  let m;
  while ((m = re.exec(source))) {
    defs.push({ kind: m[1], name: m[2], sig: `${m[1]} ${m[2]}${m[3] ?? ''}` });
  }
  // Include top-level variable assignments for module completions.
  if (topLevelOnly) {
    const vre = /^([A-Za-z_]\w*)[ \t]*=[^=]/gm;
    while ((m = vre.exec(source))) defs.push({ kind: 'var', name: m[1], sig: m[1] });
  }
  return defs;
}

// ---------- 1. JavaScript / TypeScript engine settings ----------
function configureTS(monaco) {
  // Resolve the TypeScript API across Monaco versions.
  const ts = monaco.typescript ?? monaco.languages.typescript;
  // Configure compiler and diagnostic behavior for the editor.
  const options = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: true,       // report errors in .js files too
    noEmit: true,
    lib: ['esnext', 'dom'],
  };
  // Apply the same settings to JavaScript and TypeScript.
  for (const d of [ts.javascriptDefaults, ts.typescriptDefaults]) {
    d.setCompilerOptions(options);
    d.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });
    d.setEagerModelSync(true); // lets the engine see ALL files, not only the open tabs
  }
}

// ---------- 2. Python completion + hover ----------
function registerPython(monaco) {
  // Resolve Monaco completion kinds and snippet insertion rules.
  const K = monaco.languages.CompletionItemKind;
  const SNIP = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
  const kindOf = (d) => (d.kind === 'class' ? K.Class : d.kind === 'def' ? K.Function : K.Variable);

  // Register Python autocomplete suggestions.
  monaco.languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      // Determine the word range to replace with a completion.
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
        startColumn: word.startColumn, endColumn: word.endColumn,
      };
      // Read the current line up to the cursor position.
      const before = model.getValueInRange({
        startLineNumber: position.lineNumber, startColumn: 1,
        endLineNumber: position.lineNumber, endColumn: position.column,
      });
      // Identify Python modules available in the workspace root.
      const localModules = Object.keys(filesRef)
        .filter((p) => p.endsWith('.py') && !p.includes('/'))
        .map((p) => p.slice(0, -3));

      // Resolve members from local files or predefined Python modules.
      const membersOf = (mod) => {
        if (filesRef[mod + '.py'] !== undefined) {
          return parseDefs(filesRef[mod + '.py'], true).map((d) => ({
            label: d.name, kind: kindOf(d), insertText: d.name, detail: d.sig, range,
          }));
        }
        return (PY_MODULES[mod] ?? []).map((n) => ({ label: n, kind: K.Method, insertText: n, range }));
      };

      // a) "math."  or  "helper."  -> members of that module
      const dot = before.match(/([A-Za-z_]\w*)\.\w*$/);
      if (dot) return { suggestions: membersOf(dot[1]) };

      // b) "from helper import "  -> names inside that module
      const fromImp = before.match(/^\s*from\s+([\w.]+)\s+import\s+[\w\s,]*$/);
      if (fromImp) return { suggestions: membersOf(fromImp[1]) };

      // c) "import " / "from "  -> module names
      if (/^\s*(?:import|from)\s+[\w.]*$/.test(before)) {
        const names = [...new Set([...localModules, ...Object.keys(PY_MODULES)])];
        return { suggestions: names.map((n) => ({ label: n, kind: K.Module, insertText: n, range })) };
      }

      // d) everything else
      // Gather context for general suggestions and automatic imports.
      const curPath = model.uri.path.replace(/^\//, '');
      const text = model.getValue();
      const snippetNames = PY_SNIPPETS.map((s) => s[0]);
      const items = [];

      PY_KEYWORDS.filter((k) => !snippetNames.includes(k)).forEach((k) =>
        items.push({ label: k, kind: K.Keyword, insertText: k, range }));
      Object.entries(PY_BUILTINS).forEach(([n, sig]) =>
        items.push({ label: n, kind: K.Function, insertText: n, detail: sig, range }));
      PY_SNIPPETS.forEach(([label, body, doc]) =>
        items.push({ label, kind: K.Snippet, insertText: body, insertTextRules: SNIP, documentation: doc, range }));

      // names from your other files: choosing one also adds "from file import name" at the top
      for (const mod of localModules) {
        if (mod + '.py' === curPath) continue;
        for (const d of parseDefs(filesRef[mod + '.py'], true)) {
          if (new RegExp(`import[^\\n]*\\b${d.name}\\b`).test(text)) continue; // already imported
          items.push({
            label: d.name, kind: kindOf(d), insertText: d.name,
            detail: `from ${mod} import ${d.name}`, range,
            additionalTextEdits: [{
              range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 },
              text: `from ${mod} import ${d.name}\n`,
            }],
          });
        }
      }
      return { suggestions: items };
    },
  });

  // Register hover information for built-ins and workspace definitions.
  monaco.languages.registerHoverProvider('python', {
    provideHover(model, position) {
      // Identify the symbol currently under the cursor.
      const w = model.getWordAtPosition(position);
      if (!w) return null;
      let text = null;
      if (PY_BUILTINS[w.word]) text = '```python\n' + PY_BUILTINS[w.word] + '\n```\nBuilt-in';
      // Search workspace Python files for a matching definition.
      for (const [file, content] of Object.entries(filesRef)) {
        if (!file.endsWith('.py')) continue;
        const d = parseDefs(content).find((x) => x.name === w.word);
        if (d) text = '```python\n' + d.sig + '\n```\nDefined in `' + file + '`';
      }
      if (!text) return null;
      return {
        range: new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn),
        contents: [{ value: text }],
      };
    },
  });
}

// ---------- 3. JavaScript snippets ----------
function registerJsSnippets(monaco) {
  const SNIP = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
  // Register snippet completions for both supported languages.
  for (const lang of ['javascript', 'typescript']) {
    // Provide snippets using the current word as the replacement range.
    monaco.languages.registerCompletionItemProvider(lang, {
      provideCompletionItems(model, position) {
        // Determine the word range to replace with a completion.
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
          startColumn: word.startColumn, endColumn: word.endColumn,
        };
        return {
          suggestions: JS_SNIPPETS.map(([label, body, doc]) => ({
            label, kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: body, insertTextRules: SNIP, documentation: doc, range,
          })),
        };
      },
    });
  }
}

// ---------- called once ----------
let done = false;
export function setupLanguages(monaco) {
  // Prevent duplicate language provider registration.
  if (done) return;
  done = true;
  configureTS(monaco);
  registerPython(monaco);
  registerJsSnippets(monaco);
} 