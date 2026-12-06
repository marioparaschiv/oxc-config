#!/usr/bin/env node
import { spawnBin } from '../lib/resolve-bin.mjs';

const configs = process.argv.length > 2 ? process.argv.slice(2) : ['.oxlintrc.json'];

for (const config of configs) {
	const result = spawnBin('oxlint', ['--config', config, '--print-config']);

	if (result.status !== 0) {
		console.error(`${config}:`);
		console.error(result.error?.message ?? `${result.stdout}${result.stderr}`.trimEnd());
		process.exit(1);
	}
}
