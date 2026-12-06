import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const server = spawn(npmCmd, ['run', 'dev', '--workspace=@deadshot-oss/server'], { stdio: 'inherit', shell: isWin });
const web = spawn(npmCmd, ['run', 'dev', '--workspace=@deadshot-oss/web'], { stdio: 'inherit', shell: isWin });

function shutdown() {
  server.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
