import * as z from "zod/v4"

export type ToolGroup = "hash" | "codec" | "id" | "time" | "text" | "dev"

export const TOOL_GROUP_LABELS: Record<ToolGroup, string> = {
	hash: "Hash & HMAC",
	codec: "Codec",
	id: "ID & Random",
	time: "Time",
	text: "Text",
	dev: "Developer",
}

export type ToolOutputType = "text" | "json"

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

export interface ToolExample {
	description: string
	params: Record<string, unknown>
	output?: unknown
}

export interface AnyToolDefinition {
	id: string
	group: ToolGroup
	summary: string
	notes?: string[]
	inputSchema: z.ZodObject<z.ZodRawShape>
	primaryInput?: string
	maxBodyBytes?: number
	outputType: ToolOutputType
	examples: ToolExample[]
	execute: (input: Record<string, unknown>) => Promise<unknown> | unknown
}

interface BaseToolConfig<TSchema extends z.ZodObject<z.ZodRawShape>> {
	id: string
	group: ToolGroup
	summary: string
	notes?: string[]
	inputSchema: TSchema
	primaryInput?: keyof z.input<TSchema> & string
	maxBodyBytes?: number
	examples: ToolExample[]
}

export type ToolConfig<TSchema extends z.ZodObject<z.ZodRawShape>> =
	| (BaseToolConfig<TSchema> & {
			outputType: "text"
			execute: (input: z.output<TSchema>) => Promise<string> | string
	  })
	| (BaseToolConfig<TSchema> & {
			outputType: "json"
			execute: (input: z.output<TSchema>) => Promise<unknown> | unknown
	  })

/**
 * Define a typed tool contract while normalizing its runtime registry shape.
 */
export function defineTool<TSchema extends z.ZodObject<z.ZodRawShape>>(
	def: ToolConfig<TSchema>,
): AnyToolDefinition {
	return def as unknown as AnyToolDefinition
}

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
