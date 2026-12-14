import { spawn } from 'node:child_process';

// Vercel currently injects npm_config_cache_dir. npm 11 treats that as an
// unsupported config key, so remove it before starting npm. npm then uses its
// standard cache configuration. This wrapper works in Windows and Linux.
delete process.env.npm_config_cache_dir;
delete process.env.NPM_CONFIG_CACHE_DIR;

const npmArgs = process.argv.slice(2);
const allowedCommands = [
  ['install', '--include=optional'],
  ['run', 'build'],
];

if (!allowedCommands.some((command) =>
  command.length === npmArgs.length &&
  command.every((argument, index) => argument === npmArgs[index]))) {
  console.error('Unsupported npm command.');
  process.exit(1);
}

const child = process.platform === 'win32'
  ? spawn(
    process.env.ComSpec || 'cmd.exe',
    ['/d', '/s', '/c', `npm.cmd ${npmArgs.join(' ')}`],
    { stdio: 'inherit' }
  )
  : spawn('npm', npmArgs, { stdio: 'inherit' });

child.on('error', (error) => {
  console.error('Unable to start npm:', error.message);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
