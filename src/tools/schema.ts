import * as z from "zod"
import type { AnyToolDefinition } from "@/tools/types"

export interface JsonSchemaProperty {
	type?: string | string[]
	description?: string
	default?: unknown
	enum?: unknown[]
	examples?: unknown[]
	minimum?: number
	maximum?: number
	minLength?: number
	maxLength?: number
	pattern?: string
	items?: JsonSchemaProperty
	anyOf?: JsonSchemaProperty[]
}

export interface ToolInputJsonSchema {
	type: "object"
	properties: Record<string, JsonSchemaProperty>
	required?: string[]
}

const schemaCache = new WeakMap<AnyToolDefinition, ToolInputJsonSchema>()

/**
 * Memoized JSON Schema (input shape, without top-level $schema) for a tool.
 */
export function getToolInputJsonSchema(
	tool: AnyToolDefinition,
): ToolInputJsonSchema {
	let cached = schemaCache.get(tool)
	if (!cached) {
		const raw = z.toJSONSchema(tool.inputSchema, {
			io: "input",
		}) as Record<string, unknown>
		const { $schema: _ignored, ...rest } = raw
		cached = {
			type: "object",
			properties:
				(rest.properties as Record<string, JsonSchemaProperty> | undefined) ??
				{},
			...(Array.isArray(rest.required)
				? { required: rest.required as string[] }
				: {}),
		}
		schemaCache.set(tool, cached)
	}
	return cached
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
