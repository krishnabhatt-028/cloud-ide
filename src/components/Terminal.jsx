import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { createShell } from '../lib/shell';

export default function Terminal({ getFiles, setFiles }) {
  const boxRef = useRef(null);

  useEffect(() => {
    const term = new XTerm({
      fontSize: 13,
      cursorBlink: true,
      theme: { background: '#1e1e1e' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(boxRef.current);
    const doFit = () => { try { fit.fit(); } catch { /* not visible yet */ } };
    doFit();

    const shell = createShell({
      getFiles,
      setFiles,
      print: (s) => term.write(s),
    });

    let buf = '';                      // what the user is typing right now
    let hi = shell.history.length;     // position while pressing Up/Down
    let busy = false;                  // true while a command is running

    const replaceLine = (text) => {
      term.write('\b \b'.repeat(buf.length)); // erase what is on screen
      buf = text;
      term.write(text);
    };

    term.write('\x1b[36mWelcome to Cloud IDE shell.\x1b[0m Type "help" to see commands.\r\n');
    term.write(shell.getPrompt());

    const sub = term.onData(async (data) => {
      // Ctrl+C
      if (data === '\x03') {
        if (busy) shell.interrupt();
        else { term.write('^C\r\n'); buf = ''; term.write(shell.getPrompt()); }
        return;
      }
      if (busy) return; // ignore typing while a command runs

      if (data === '\r') {                         // Enter
        term.write('\r\n');
        const line = buf;
        buf = '';
        busy = true;
        await shell.execute(line);
        busy = false;
        hi = shell.history.length;
        term.write(shell.getPrompt());
      } else if (data === '\x7f') {                // Backspace
        if (buf) { buf = buf.slice(0, -1); term.write('\b \b'); }
      } else if (data === '\x1b[A') {              // Arrow up
        if (hi > 0) { hi--; replaceLine(shell.history[hi]); }
      } else if (data === '\x1b[B') {              // Arrow down
        if (hi < shell.history.length - 1) { hi++; replaceLine(shell.history[hi]); }
        else { hi = shell.history.length; replaceLine(''); }
      } else if (data === '\x0c') {                // Ctrl+L
        term.write('\x1b[2J\x1b[3J\x1b[H' + shell.getPrompt() + buf);
      } else if (data.charCodeAt(0) >= 32 && data[0] !== '\x1b') { // normal text / paste
        const clean = data.replace(/[\r\n]+/g, ' ');
        buf += clean;
        term.write(clean);
      }
    });

    const ro = new ResizeObserver(doFit);
    ro.observe(boxRef.current);

    return () => {
      ro.disconnect();
      sub.dispose();
      term.dispose();
    };
  }, []); // run once

  return (
    <div className="terminal-box">
      <div ref={boxRef} style={{ height: '100%' }} />
    </div>
  );
}