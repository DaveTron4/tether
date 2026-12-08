import readline from 'node:readline';

/**
 * Asks a question in the terminal without showing what's typed (for passwords).
 * In a real terminal it reads key by key with echo off; Backspace works, Ctrl+C quits.
 * When input is piped (not a terminal) it reads one line.
 */
export const askHidden = (prompt: string): Promise<string> =>
  new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);

    if (!stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin });
      rl.once('line', (line) => {
        rl.close();
        process.stdout.write('\n');
        resolve(line);
      });
      return;
    }

    let value = '';
    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else if (ch >= ' ') value += ch;
      }
    };
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    stdin.on('data', onData);
  });
