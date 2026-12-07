export const templates = {
  javascript: {
    label: 'JavaScript', badge: 'JS', color: '#f7df1e', desc: 'Starter project',
    files: {
      'index.js': "import { add } from './src/utils.js';\n\nconsole.log('Hello from JavaScript!');\nconsole.log('2 + 3 =', add(2, 3));\n",
      'src/utils.js': 'export const add = (a, b) => a + b;\n',
      'README.md': '# JavaScript project\n',
    },
  },
  python: {
    label: 'Python', badge: 'PY', color: '#3776ab', desc: 'Scripts & data',
    files: {
      'main.py': "from helper import add\n\nprint('Hello from Python!')\nprint('2 + 3 =', add(2, 3))\n",
      'helper.py': 'def add(a, b):\n    return a + b\n',
    },
  },
  web: {
    label: 'HTML / CSS', badge: '</>', color: '#e44d26', desc: 'Web page',
    files: {
      'index.html': '<h1>Hello</h1>\n<script src="script.js"></script>\n',
      'style.css': 'h1 { color: teal; }\n',
      'script.js': "console.log('Hello from the web template');\n",
    },
  },
  blank: {
    label: 'Blank', badge: '+', color: '#64748b', desc: 'Start empty',
    files: { 'README.md': '# New project\n' },
  },
};