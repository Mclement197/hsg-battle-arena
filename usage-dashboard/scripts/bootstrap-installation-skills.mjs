import { privateIO, validateConfig } from '../plugin/observer.mjs';
import { bootstrapInstallationLedger } from '../plugin/installation-ledger.mjs';

// An operator must authorize this one-time prospective start; runtime never calls it.
const [authorization, allowlistPath, eventsPath, ...extra] = process.argv.slice(2);
try {
  if (authorization !== '--authorize-new-observation' || extra.length || !allowlistPath || !eventsPath) throw new Error('BOOTSTRAP_ARGUMENTS_REQUIRED');
  const settings = validateConfig({ allowlistPath, eventsPath, observationScope: 'installation' });
  await privateIO.readAllowlist(settings.allowlistPath, 'installation');
  await bootstrapInstallationLedger(settings.eventsPath, privateIO, new Date().toISOString());
  console.log('Installation skill observation initialized. No configuration, reload or deployment performed.');
} catch {
  console.error('Installation skill bootstrap refused or failed; inspect private state. Never remove initialization receipts or reset existing history.');
  process.exitCode = 1;
}
