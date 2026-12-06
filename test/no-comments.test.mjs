import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vitest';

import plugin from '../plugin.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester();

const TS_MODULE = 'src/lib.ts';

ruleTester.run('no-comments', plugin.rules['no-comments'], {
	valid: [
		{ code: 'const a = 1;' },
		{ code: '#!/usr/bin/env node\nconst a = 1;' },
		{ code: '// oxlint-disable-next-line no-debugger\ndebugger;' },
		{ code: '/* eslint-disable no-debugger */\ndebugger;' },
		{
			code: '// @ts-expect-error the fixture is untyped\nconst a: number = "1";',
			filename: TS_MODULE,
		},
		{ code: '/// <reference types="node" />\nconst a = 1;' },
		{ code: 'const a = /* @__PURE__ */ create();' },
		{
			code: '// UNKNOWN: opaque payload.\nfunction handle(payload: unknown): void {}',
			filename: TS_MODULE,
		},
	],
	invalid: [
		{
			code: '// Explains the next line.\nconst a = 1;',
			output: 'const a = 1;',
			errors: [{ messageId: 'comment' }],
		},
		{
			code: 'const a = 1; // Trailing note.\nconst b = 2;',
			output: 'const a = 1;\nconst b = 2;',
			errors: [{ messageId: 'comment' }],
		},
		{
			code: 'function a() {\n\t/**\n\t * Docs.\n\t */\n\treturn 1;\n}',
			output: 'function a() {\n\treturn 1;\n}',
			errors: [{ messageId: 'comment' }],
		},
		{
			code: 'const a = 1;\n// First line.\n// Second line.\nconst b = 2;',
			output: 'const a = 1;\nconst b = 2;',
			errors: [{ messageId: 'comment' }],
		},
		{
			code: 'call(/* inline */ value);',
			output: 'call( value);',
			errors: [{ messageId: 'comment' }],
		},
	],
});
