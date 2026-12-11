import { findSimilarToolIds, getTool, groupedTools } from "@/tools/registry"
import {
	collectAllowedTypes,
	getToolInputJsonSchema,
	isBooleanProp,
	isNumberProp,
} from "@/tools/schema"
import type { AnyToolDefinition } from "@/tools/types"
import type {
	PageData,
	ToolFieldSpec,
	ToolGroupSummary,
	ToolPageMeta,
} from "@/ui/page-data"

declare module "@solidjs/web" {
	interface RequestEventLocals {
		pageData?: PageData
	}
}

const groupSummaries: ToolGroupSummary[] = groupedTools.map(entry => ({
	group: entry.group,
	label: entry.label,
	items: entry.items.map(tool => ({
		id: tool.id,
		title: tool.title,
		summary: tool.summary,
		outputType: tool.outputType,
		acceptsPlainText: Boolean(tool.primaryInput),
	})),
}))

function buildToolFields(tool: AnyToolDefinition): ToolFieldSpec[] {
	const schema = getToolInputJsonSchema(tool)
	const requiredSet = new Set(schema.required ?? [])
	const fields: ToolFieldSpec[] = []

	for (const [name, prop] of Object.entries(schema.properties)) {
		const base = {
			name,
			required: requiredSet.has(name),
			...(prop.description ? { description: prop.description } : {}),
		}

		if (isBooleanProp(prop)) {
			fields.push({
				...base,
				kind: "boolean",
				default: typeof prop.default === "boolean" ? prop.default : false,
			})
			continue
		}

		if (Array.isArray(prop.enum)) {
			const options = prop.enum.map(String)
			fields.push({
				...base,
				kind: "enum",
				options,
				default:
					prop.default !== undefined
						? String(prop.default)
						: (options[0] ?? ""),
			})
			continue
		}

		if (isNumberProp(prop)) {
			fields.push({
				...base,
				kind: "number",
				default: prop.default !== undefined ? String(prop.default) : "",
				...(prop.minimum !== undefined ? { min: prop.minimum } : {}),
				...(prop.maximum !== undefined ? { max: prop.maximum } : {}),
			})
			continue
		}

		const multiline =
			name === tool.primaryInput || collectAllowedTypes(prop).has("array")
		fields.push({
			...base,
			kind: multiline ? "multiline" : "text",
			default: prop.default !== undefined ? String(prop.default) : "",
			presets: Array.isArray(prop.examples) ? prop.examples.map(String) : [],
		})
	}

	return fields
}

const metaCache = new WeakMap<AnyToolDefinition, ToolPageMeta>()

function getToolPageMeta(tool: AnyToolDefinition): ToolPageMeta {
	let cached = metaCache.get(tool)
	if (!cached) {
		cached = {
			id: tool.id,
			title: tool.title,
			summary: tool.summary,
			...(tool.notes ? { notes: tool.notes } : {}),
			outputType: tool.outputType,
			acceptsPlainText: Boolean(tool.primaryInput),
			fields: buildToolFields(tool),
			examples: tool.examples,
		}
		metaCache.set(tool, cached)
	}
	return cached
}

export function resolvePageRoute(
	pathname: string,
	origin: string,
): { status: number; data: PageData } | null {
	if (pathname === "/") {
		return {
			status: 200,
			data: {
				kind: "home",
				title: "Useful Tools",
				origin,
				groups: groupSummaries,
			},
		}
	}

	if (pathname.endsWith("/page") && pathname.length > "/page".length) {
		const id = pathname.slice(1, -"/page".length)
		const tool = getTool(id)
		if (tool) {
			return {
				status: 200,
				data: {
					kind: "tool",
					title: `${tool.title} - Useful Tools`,
					origin,
					meta: getToolPageMeta(tool),
					groups: groupSummaries,
				},
			}
		}
		return {
			status: 404,
			data: {
				kind: "not-found",
				title: "页面未找到 - Useful Tools",
				path: pathname,
				similar: findSimilarToolIds(id),
			},
		}
	}

	return null
}
