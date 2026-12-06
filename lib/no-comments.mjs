const DIRECTIVE =
	/^\s*(?:(?:oxlint|eslint)-(?:disable|enable)|@ts-(?:expect-error|ignore|nocheck|check)\b|[#@]__(?:PURE|NO_SIDE_EFFECTS)__|UNKNOWN:)|^\/\s*<reference\b/;

const isDirective = (comment) => DIRECTIVE.test(comment.value);

const isBlank = (text) => text.trim() === '';

function removalRange(text, comment) {
	const [start, end] = comment.range ?? [comment.start, comment.end];
	const lineStart = text.lastIndexOf('\n', start - 1) + 1;
	const newline = text.indexOf('\n', end);
	const lineEnd = newline === -1 ? text.length : newline;
	const ownsLine = isBlank(text.slice(lineStart, start)) && isBlank(text.slice(end, lineEnd));

	if (ownsLine) {
		return [lineStart, newline === -1 ? lineEnd : newline + 1];
	}

	if (isBlank(text.slice(end, lineEnd))) {
		const leading = text.slice(lineStart, start);

		return [start - (leading.length - leading.trimEnd().length), end];
	}

	return [start, end];
}

export const noComments = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			comment:
				'Comments are not allowed; make the code say it through names and types instead. Turn `oxc-config/no-comments` off in projects that document a public API.',
		},
	},
	create(context) {
		return {
			Program(node) {
				const text = context.sourceCode.text;
				const runs = [];

				for (const comment of node.comments) {
					if (comment.type === 'Shebang' || isDirective(comment)) {
						continue;
					}

					const range = removalRange(text, comment);
					const previous = runs.at(-1);

					if (previous && range[0] <= previous.range[1]) {
						previous.range[1] = range[1];
						previous.end = comment.loc.end;
						continue;
					}

					runs.push({ range, start: comment.loc.start, end: comment.loc.end });
				}

				for (const run of runs) {
					context.report({
						loc: { start: run.start, end: run.end },
						messageId: 'comment',
						fix: (fixer) => fixer.removeRange(run.range),
					});
				}
			},
		};
	},
};
