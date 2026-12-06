import { isAbsolute, join, relative, sep } from 'node:path';
import { realpathSync, statSync } from 'node:fs';

import { runBin } from './resolve-bin.mjs';
import { run } from './run.mjs';

const MAX_REPORT = 12_000;

async function git(args, cwd) {
	const result = await run('git', args, cwd);

	if (result.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
	}

	return result.stdout;
}

export async function repositoryRoot(cwd) {
	const result = await run('git', ['rev-parse', '--show-toplevel'], cwd);

	return result.status === 0 ? result.stdout.trim() : cwd;
}

async function format(root, files) {
	await runBin('oxfmt', ['--no-error-on-unmatched-pattern', ...files], root);
}

export async function formatFile(root, path) {
	const file = relative(root, realpathSync(path));

	if (file === '..' || file.startsWith(`..${sep}`) || isAbsolute(file)) {
		return;
	}

	await format(root, [file]);
}

async function sessionFiles(root, since) {
	const tracked = await git(['diff', '--name-only', '-z', '--diff-filter=d', 'HEAD'], root);
	const untracked = await git(['ls-files', '--others', '--exclude-standard', '-z'], root);
	const files = new Set(`${tracked}${untracked}`.split('\0').filter(Boolean));

	return [...files].filter(
		(file) => (statSync(join(root, file), { throwIfNoEntry: false })?.mtimeMs ?? 0) >= since,
	);
}

async function lintConfigArgs(root, ratchet) {
	if (!ratchet) {
		return [];
	}

	const printed = await runBin('oxlint', ['--print-config'], root);

	if (printed.status !== 0) {
		throw new Error(`oxlint --print-config failed:\n${printed.stdout}${printed.stderr}`);
	}

	const { ignorePatterns } = JSON.parse(printed.stdout);

	return ['--config', ratchet, ...ignorePatterns.map((pattern) => `--ignore-pattern=${pattern}`)];
}

export async function lintSession(root, since, { ratchet } = {}) {
	const files = await sessionFiles(root, since);

	if (files.length === 0) {
		return null;
	}

	await format(root, files);

	const lint = await runBin(
		'oxlint',
		[
			'--type-aware',
			'--format=unix',
			'--fix',
			'--no-error-on-unmatched-pattern',
			...(await lintConfigArgs(root, ratchet)),
			...files,
		],
		root,
	);

	const output = `${lint.stdout}\n${lint.stderr}`.trim();

	if (!output) {
		return null;
	}

	const report = output.slice(0, MAX_REPORT);

	return lint.status === 0
		? {
				blocking: false,
				message: `Formatter and linter ran on your changed files. These are warnings, not blocking:\n\n${report}`,
			}
		: {
				blocking: true,
				message: `Formatter and linter ran on your changed files. Fix these before finishing:\n\n${report}`,
			};
}
