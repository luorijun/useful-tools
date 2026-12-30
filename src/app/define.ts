import * as z from "zod"

/**
 * Thrown by tool execute functions when user input violates domain constraints.
 */
export class ToolInputError extends Error {
	readonly hint?: string

	constructor(message: string, hint?: string) {
		super(message)
		this.name = "ToolInputError"
		this.hint = hint
	}
}

export interface ToolExample<
	TParams = Record<string, unknown>,
	TOutput = unknown,
> {
	readonly description: string
	readonly params: TParams
	readonly output?: TOutput
}

export interface ToolDefinition {
	readonly id: string
	readonly group: string
	readonly title: string
	readonly summary: string
	readonly notes?: readonly string[]
	readonly input: z.ZodObject<z.ZodRawShape>
	readonly output: z.ZodType
	readonly primaryInput?: string
	readonly examples: readonly ToolExample[]
	readonly execute: (
		input: Record<string, unknown>,
	) => Promise<unknown> | unknown
}

export interface ToolGroupSection {
	readonly group: string
	readonly label: string
	readonly tools: readonly ToolDefinition[]
}

const GROUP_LABELS: Record<string, string> = {
	codec: "编码转换",
	dev: "开发工具",
	hash: "哈希与签名",
	id: "标识与随机",
	text: "文本处理",
	time: "时间",
}

/**
 * Define a typed tool with synchronized input/output Zod schemas and examples.
 */
export function define<
	TInput extends z.ZodObject<z.ZodRawShape>,
	TOutput extends z.ZodType,
>(config: {
	id: string
	group: string
	title: string
	summary: string
	notes?: readonly string[]
	input: TInput
	output: TOutput
	primaryInput?: keyof z.input<TInput> & string
	examples: readonly ToolExample<z.input<TInput>, z.output<TOutput>>[]
	execute: (
		input: z.output<TInput>,
	) => Promise<z.output<TOutput>> | z.output<TOutput>
}): ToolDefinition {
	return config as unknown as ToolDefinition
}

export function getGroupLabel(group: string): string {
	return GROUP_LABELS[group] ?? group
}

/**
 * Group tools by `group` and sort both groups and tools alphabetically.
 */
export function groupTools(
	tools: readonly ToolDefinition[],
): ToolGroupSection[] {
	const grouped = new Map<string, ToolDefinition[]>()
	for (const tool of tools) {
		const list = grouped.get(tool.group)
		if (list) list.push(tool)
		else grouped.set(tool.group, [tool])
	}

	return [...grouped.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([group, items]) => ({
			group,
			label: getGroupLabel(group),
			tools: [...items].sort((a, b) => a.id.localeCompare(b.id)),
		}))
}

export function findSimilarToolIds(
	tools: readonly ToolDefinition[],
	id: string,
	limit = 3,
): string[] {
	const needle = id.toLowerCase()
	const needleParts = needle.split("/").filter(Boolean)

	return tools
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
		.slice(0, limit)
		.map(item => item.id)
}

export interface JsonSchemaProperty {
	type?: string | string[]
	description?: string
	default?: unknown
	enum?: unknown[]
	const?: unknown
	examples?: unknown[]
	minimum?: number
	maximum?: number
	minLength?: number
	maxLength?: number
	pattern?: string
	items?: JsonSchemaProperty
	anyOf?: JsonSchemaProperty[]
	properties?: Record<string, JsonSchemaProperty>
	required?: string[]
	propertyNames?: JsonSchemaProperty
	additionalProperties?: boolean | JsonSchemaProperty
}

export interface ToolInputJsonSchema {
	type: "object"
	properties: Record<string, JsonSchemaProperty>
	required?: string[]
}

const inputSchemaCache = new WeakMap<ToolDefinition, ToolInputJsonSchema>()
const outputSchemaCache = new WeakMap<ToolDefinition, JsonSchemaProperty>()

function stripSchemaMeta(raw: Record<string, unknown>): JsonSchemaProperty {
	const { $schema: _ignored, ...rest } = raw
	return rest as JsonSchemaProperty
}

/**
 * Memoized JSON Schema (input shape, without top-level $schema) for a tool.
 */
export function getInputJsonSchema(tool: ToolDefinition): ToolInputJsonSchema {
	let cached = inputSchemaCache.get(tool)
	if (!cached) {
		const rest = stripSchemaMeta(
			z.toJSONSchema(tool.input, { io: "input" }) as Record<string, unknown>,
		)
		cached = {
			type: "object",
			properties: rest.properties ?? {},
			...(Array.isArray(rest.required) ? { required: rest.required } : {}),
		}
		inputSchemaCache.set(tool, cached)
	}
	return cached
}

/**
 * Memoized JSON Schema (output shape, without top-level $schema) for a tool.
 */
export function getOutputJsonSchema(tool: ToolDefinition): JsonSchemaProperty {
	let cached = outputSchemaCache.get(tool)
	if (!cached) {
		cached = stripSchemaMeta(
			z.toJSONSchema(tool.output) as Record<string, unknown>,
		)
		outputSchemaCache.set(tool, cached)
	}
	return cached
}

export function isTextOutput(tool: ToolDefinition): boolean {
	return tool.output instanceof z.ZodString
}

export function collectAllowedTypes(
	prop: JsonSchemaProperty | undefined,
	out = new Set<string>(),
): Set<string> {
	if (!prop) return out
	if (typeof prop.type === "string") {
		out.add(prop.type)
	} else if (Array.isArray(prop.type)) {
		for (const item of prop.type) out.add(item)
	}
	if (Array.isArray(prop.anyOf)) {
		for (const branch of prop.anyOf) {
			collectAllowedTypes(branch, out)
		}
	}
	return out
}

export function isBooleanProp(prop: JsonSchemaProperty): boolean {
	const types = collectAllowedTypes(prop)
	return types.has("boolean") && !types.has("string")
}

export function isNumberProp(prop: JsonSchemaProperty): boolean {
	const types = collectAllowedTypes(prop)
	return (types.has("integer") || types.has("number")) && !types.has("string")
}

export function getNumericBounds(prop: JsonSchemaProperty): {
	min?: number
	max?: number
} {
	const min =
		prop.minimum !== undefined && prop.minimum !== Number.MIN_SAFE_INTEGER
			? prop.minimum
			: undefined
	const max =
		prop.maximum !== undefined && prop.maximum !== Number.MAX_SAFE_INTEGER
			? prop.maximum
			: undefined
	return { min, max }
}
