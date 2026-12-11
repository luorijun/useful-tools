import type { ToolExample, ToolGroup, ToolOutputType } from "@/tools/types"

export interface ToolSummary {
	id: string
	title: string
	summary: string
	outputType: ToolOutputType
	acceptsPlainText: boolean
}

export interface ToolGroupSummary {
	group: ToolGroup
	label: string
	items: ToolSummary[]
}

interface BaseFieldSpec {
	name: string
	required: boolean
	description?: string
}

export type ToolFieldSpec =
	| (BaseFieldSpec & { kind: "boolean"; default: boolean })
	| (BaseFieldSpec & {
			kind: "enum"
			default: string
			options: string[]
	  })
	| (BaseFieldSpec & {
			kind: "number"
			default: string
			min?: number
			max?: number
	  })
	| (BaseFieldSpec & {
			kind: "text" | "multiline"
			default: string
			presets: string[]
	  })

export interface ToolPageMeta {
	id: string
	title: string
	summary: string
	notes?: string[]
	outputType: ToolOutputType
	acceptsPlainText: boolean
	fields: ToolFieldSpec[]
	examples: ToolExample[]
}

export type PageData =
	| {
			kind: "home"
			title: string
			origin: string
			groups: ToolGroupSummary[]
	  }
	| {
			kind: "tool"
			title: string
			origin: string
			meta: ToolPageMeta
			groups: ToolGroupSummary[]
	  }
	| {
			kind: "not-found"
			title: string
			path: string
			similar: string[]
	  }

export function filterToolGroups(
	groups: ToolGroupSummary[],
	query: string,
): ToolGroupSummary[] {
	const needle = query.trim().toLowerCase()
	if (!needle) return groups
	return groups
		.map(group => ({
			...group,
			items: group.items.filter(
				item =>
					item.title.toLowerCase().includes(needle) ||
					item.id.toLowerCase().includes(needle) ||
					item.summary.toLowerCase().includes(needle),
			),
		}))
		.filter(group => group.items.length > 0)
}
