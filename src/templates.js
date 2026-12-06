export const templates = {
  javascript: {
    label: 'JavaScript',
    files: {
      'index.js': "console.log('Hello from JavaScript!');\n",
      'src/utils.js': 'export const add = (a, b) => a + b;\n',
      'README.md': '# JavaScript project\n',
    },
  },
  python: {
    label: 'Python',
    files: {
      'main.py': "print('Hello from Python!')\n",
      'helper.py': 'def add(a, b):\n    return a + b\n',
    },
  },
  web: {
    label: 'HTML / CSS',
    files: {
      'index.html': '<h1>Hello</h1>\n<script src="script.js"></script>\n',
      'style.css': 'h1 { color: teal; }\n',
      'script.js': "console.log('Hello from the web template');\n",
    },
  },
};