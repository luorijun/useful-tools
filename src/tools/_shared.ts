import * as z from "zod"

export const linesSchema = z.union([z.string(), z.array(z.string())])

/**
 * Split newline-delimited text or an array of lines with optional trimming and empty-line filtering.
 */
export function splitLines(
	value: string | string[],
	opts?: { trim?: boolean; skipEmpty?: boolean },
): string[] {
	const trim = opts?.trim ?? true
	const skipEmpty = opts?.skipEmpty ?? true
	const raw = Array.isArray(value) ? value : value.split(/\r?\n/)
	const result: string[] = []
	for (const item of raw) {
		const next = trim ? item.trim() : item
		if (skipEmpty && next.length === 0) continue
		result.push(next)
	}
	return result
}
