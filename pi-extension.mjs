import { isEditToolResult, isWriteToolResult } from '@earendil-works/pi-coding-agent';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

import { formatFile, lintSession, repositoryRoot } from './lib/session-lint.mjs';

const MESSAGE_TYPE = 'oxc-config';

export const MAX_CONTINUATIONS = 3;

function toolPath(cwd, path) {
	const bare = path.startsWith('@') ? path.slice(1) : path;
	const expanded = bare === '~' || bare.startsWith('~/') ? join(homedir(), bare.slice(1)) : bare;

	return resolve(cwd, expanded);
}

function sessionStart(sessionManager) {
	const startedAt = Date.parse(sessionManager.getHeader()?.timestamp ?? '');

	return Number.isNaN(startedAt) ? null : startedAt;
}

function ratchetConfig(settings) {
	const ratchet = settings.oxcConfig?.ratchet;

	return typeof ratchet === 'string' && ratchet ? ratchet : undefined;
}

export default function oxcConfig(pi) {
	let continuations = 0;

	pi.on('before_agent_start', () => {
		continuations = 0;
	});

	pi.on('tool_result', async (event, ctx) => {
		if (event.isError || !(isEditToolResult(event) || isWriteToolResult(event))) {
			return;
		}

		const { path } = event.input;

		if (typeof path !== 'string' || !path) {
			return;
		}

		await formatFile(await repositoryRoot(ctx.cwd), toolPath(ctx.cwd, path));
	});

	pi.on('agent_before_settle', async (event, ctx) => {
		const since = sessionStart(ctx.sessionManager);

		if (event.outcome !== 'completed' || since === null) {
			return;
		}

		const root = await repositoryRoot(ctx.cwd);
		const result = await lintSession(root, since, { ratchet: ratchetConfig(pi.getSettings()) });

		if (!result) {
			return;
		}

		if (!result.blocking) {
			if (ctx.hasUI) {
				ctx.ui.notify(result.message, 'warning');
			}

			return;
		}

		if (continuations >= MAX_CONTINUATIONS) {
			if (ctx.hasUI) {
				ctx.ui.notify(
					`oxc-config: lint errors remain after ${MAX_CONTINUATIONS} attempts to fix them.\n\n${result.message}`,
					'error',
				);
			}

			return;
		}

		continuations += 1;

		return {
			entries: [
				...event.entries,
				{
					type: 'custom_message',
					customType: MESSAGE_TYPE,
					content: result.message,
					display: true,
				},
			],
			continue: true,
		};
	});
}
