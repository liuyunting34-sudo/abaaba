import { openCanonicalForeground, foregroundContext } from '../src/memory/canonical-foreground.mjs';

export async function foregroundHookOutput(event, configFile) {
  if (event.hook_event_name !== 'SessionStart' || !['startup', 'clear', 'fork', 'compact'].includes(event.source)) return null;
  if (!event.cwd) throw Error('hook project cwd required');
  const foreground = await openCanonicalForeground(configFile, { cwd: event.cwd });
  const context = foregroundContext(await foreground.hook(event.source === 'compact' ? 'post-compaction' : 'new-thread'));
  return context ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } } : null;
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) input += chunk;
    const output = await foregroundHookOutput(JSON.parse(input), process.argv[2]);
    if (output) process.stdout.write(JSON.stringify(output) + '\n');
  } catch {
    process.stderr.write('NightG foreground hook failed; no fallback or replacement context was injected.\n');
    process.exitCode = 1;
  }
}
