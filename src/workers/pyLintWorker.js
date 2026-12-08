/* Classic worker: loads Pyodide and checks Python code */
importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');

const LINT_SRC = `
import ast, builtins, json

def lint(source):
    out = []
    try:
        tree = ast.parse(source)
        compile(tree, 'editor', 'exec')   # also catches things like "return outside function"
    except SyntaxError as e:
        line = e.lineno or 1
        col = e.offset or 1
        end_line = getattr(e, 'end_lineno', None) or line
        end_col = getattr(e, 'end_offset', None) or (col + 1)
        return json.dumps([dict(sev='error', msg=e.msg, line=line, col=col, endLine=end_line, endCol=end_col)])
    except Exception:
        return json.dumps([])

    # every name that is defined somewhere in the file (simple but useful)
    bound = set(dir(builtins)) | {'__name__', '__file__', '__doc__', '__package__', '__spec__', '__builtins__'}
    star = False
    for n in ast.walk(tree):
        if isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
            bound.add(n.id)
        elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            bound.add(n.name)
        elif isinstance(n, ast.arg):
            bound.add(n.arg)
        elif isinstance(n, ast.alias):
            if n.name == '*':
                star = True
            else:
                bound.add((n.asname or n.name).split('.')[0])
        elif isinstance(n, ast.ExceptHandler) and n.name:
            bound.add(n.name)
        elif isinstance(n, (ast.Global, ast.Nonlocal)):
            bound.update(n.names)
        elif isinstance(n, (ast.MatchAs, ast.MatchStar)) and n.name:
            bound.add(n.name)
        elif isinstance(n, ast.MatchMapping) and n.rest:
            bound.add(n.rest)

    if not star:
        for n in ast.walk(tree):
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load) and n.id not in bound:
                out.append(dict(sev='warning', msg="Undefined name '" + n.id + "'",
                                line=n.lineno, col=n.col_offset + 1,
                                endLine=n.end_lineno, endCol=n.end_col_offset + 1))
    return json.dumps(out)
`;

let pyodide;

(async () => {
  try {
    pyodide = await loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/' });
    pyodide.runPython(LINT_SRC);
    postMessage({ type: 'ready' });
  } catch (e) {
    postMessage({ type: 'initError', data: String(e) });
  }
})();

self.onmessage = (e) => {
  if (e.data.type !== 'lint') return;
  let issues = [];
  try {
    const fn = pyodide.globals.get('lint');
    issues = JSON.parse(fn(e.data.code));
    fn.destroy();
  } catch {
    issues = [];
  }
  postMessage({ type: 'result', id: e.data.id, issues });
};