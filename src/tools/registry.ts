import { codecTools } from "@/tools/codec"
import { devTools } from "@/tools/dev"
import { hashTools } from "@/tools/hash"
import { idTools } from "@/tools/id"
import { textTools } from "@/tools/text"
import { timeTools } from "@/tools/time"
import {
	type AnyToolDefinition,
	TOOL_GROUP_LABELS,
	TOOL_GROUP_ORDER,
	type ToolGroup,
} from "@/tools/types"

export const tools: readonly AnyToolDefinition[] = [
	...hashTools,
	...codecTools,
	...idTools,
	...timeTools,
	...textTools,
	...devTools,
]

const toolMap: ReadonlyMap<string, AnyToolDefinition> = new Map(
	tools.map(tool => [tool.id, tool]),
)

export function getTool(id: string): AnyToolDefinition | undefined {
	return toolMap.get(id)
}

export interface ToolGroupEntry {
	readonly group: ToolGroup
	readonly label: string
	readonly items: readonly AnyToolDefinition[]
}

export const groupedTools: readonly ToolGroupEntry[] = (() => {
	const buckets = new Map<ToolGroup, AnyToolDefinition[]>()
	for (const group of TOOL_GROUP_ORDER) {
		buckets.set(group, [])
	}
	for (const tool of tools) {
		buckets.get(tool.group)?.push(tool)
	}
	return TOOL_GROUP_ORDER.map(group => ({
		group,
		label: TOOL_GROUP_LABELS[group],
		items: buckets.get(group) ?? [],
	})).filter(entry => entry.items.length > 0)
})()

/**
 * Find up to `limit` registered tool IDs closest to a mistyped path for 404 hints.
 */
export function findSimilarToolIds(id: string, limit = 3): string[] {
	const needle = id.toLowerCase()
	const needleParts = needle.split("/").filter(Boolean)

	const scored = tools
		.map(tool => {
			const candidate = tool.id.toLowerCase()
			let score = 0
			if (candidate.includes(needle) || needle.includes(candidate)) {
				score += 10
			}
			const candParts = candidate.split("/")
			for (const part of needleParts) {
				if (candParts.includes(part)) score += 4
				else if (candidate.includes(part)) score += 2
			}
			return { id: tool.id, score }
		})
		.filter(item => item.score > 0)
		.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))

	return scored.slice(0, limit).map(item => item.id)
}
