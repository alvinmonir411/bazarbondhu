import { spawn } from 'node:child_process';
import path from 'node:path';

const port = process.env.PORT || '3000';
const nextBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'next');

const child = spawn(nextBin, ['dev', '-p', String(port), '-H', '0.0.0.0'], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
