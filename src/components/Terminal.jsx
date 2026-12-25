import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { createShell } from '../lib/shell';
import { runJS, runPython } from '../lib/runner';

export default function Terminal({ getFiles, setFiles, registerApi }) {
  // Reference to the DOM element that hosts the terminal
  const boxRef = useRef(null);

  useEffect(() => {
    // Initialize the terminal with its font, cursor, and theme settings
    const term = new XTerm({
      fontSize: 13,
      cursorBlink: true,
      theme: { background: '#1e1e1e' },
    });

    // Load the addon that fits the terminal to its container
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(boxRef.current);

    // Resize the terminal when the container is visible
    const doFit = () => { try { fit.fit(); } catch { /* not visible yet */ } };
    doFit();

    // Create the shell and connect it to the workspace files and terminal output
    const shell = createShell({
      getFiles,
      setFiles,
      print: (s) => term.write(s),

      // Map shell commands to the JavaScript and Python runners
      runners: {
        node: ({ files, entry }, io, setAbort) => runJS(files, entry, io, setAbort),
        python: ({ files, entry }, io, setAbort) => runPython(files, entry, io, setAbort),
      },
    });

    // Track the current input, history position, and command execution state
    let buf = '';
    let hi = shell.history.length;
    let busy = false;

    // Replace the current input line when navigating command history
    const replaceLine = (text) => {
      term.write('\b \b'.repeat(buf.length));
      buf = text;
      term.write(text);
    };

    // lets the ▶ Run button run a command as if the user typed it
    registerApi?.({
      runLine: async (line) => {
        // Prevent overlapping commands and clear any unfinished input
        if (busy) return;
        if (buf) { term.write('\b \b'.repeat(buf.length)); buf = ''; }
        term.write(line + '\r\n');
        busy = true;
        await shell.execute(line);
        busy = false;
        hi = shell.history.length;
        term.write(shell.getPrompt());
      },
    });

    // Display the welcome message and initial shell prompt
    term.write('\x1b[36mWelcome to Cloud IDE shell.\x1b[0m Type "help" to see commands.\r\n');
    term.write(shell.getPrompt());

    // Handle keyboard input from the terminal
    const sub = term.onData(async (data) => {
      // Interrupt a running command or clear the current input
      if (data === '\x03') {                       // Ctrl+C
        if (busy) shell.interrupt();
        else { term.write('^C\r\n'); buf = ''; term.write(shell.getPrompt()); }
        return;
      }

      // Ignore other input while a command is running
      if (busy) return;

      if (data === '\r') {                         // Enter
        // Execute the current input and display a new prompt
        term.write('\r\n');
        const line = buf;
        buf = '';
        busy = true;
        await shell.execute(line);
        busy = false;
        hi = shell.history.length;
        term.write(shell.getPrompt());
      } else if (data === '\x7f') {                // Backspace
        // Remove the last character from the input buffer and terminal
        if (buf) { buf = buf.slice(0, -1); term.write('\b \b'); }
      } else if (data === '\x1b[A') {              // Arrow up
        // Recall the previous command from history
        if (hi > 0) { hi--; replaceLine(shell.history[hi]); }
      } else if (data === '\x1b[B') {              // Arrow down
        // Move forward through history or return to an empty input line
        if (hi < shell.history.length - 1) { hi++; replaceLine(shell.history[hi]); }
        else { hi = shell.history.length; replaceLine(''); }
      } else if (data === '\x0c') {                // Ctrl+L
        // Clear the terminal while preserving the current input
        term.write('\x1b[2J\x1b[3J\x1b[H' + shell.getPrompt() + buf);
      } else if (data.charCodeAt(0) >= 32 && data[0] !== '\x1b') {
        // Append printable input and replace pasted line breaks with spaces
        const clean = data.replace(/[\r\n]+/g, ' ');
        buf += clean;
        term.write(clean);
      }
    });

    // Keep the terminal fitted when the container size changes
    const ro = new ResizeObserver(doFit);
    ro.observe(boxRef.current);

    // Release observers, subscriptions, and terminal resources on unmount
    return () => {
      ro.disconnect();
      sub.dispose();
      term.dispose();
    };
  }, []);

  // Render the terminal container
  return (
    <div className="terminal-box">
      <div ref={boxRef} style={{ height: '100%' }} />
    </div>
  );
}