import { groupedTools, tools } from "@/tools/registry"
import { getToolInputJsonSchema, type JsonSchemaProperty } from "@/tools/schema"
import {
	type AnyToolDefinition,
	TOOL_GROUP_LABELS,
	TOOL_GROUP_ORDER,
} from "@/tools/types"

function formatSchemaType(prop: JsonSchemaProperty): string {
	if (Array.isArray(prop.anyOf) && prop.anyOf.length > 0) {
		return prop.anyOf.map(formatSchemaType).join(" | ")
	}
	if (prop.type === "array" && prop.items) {
		return `${formatSchemaType(prop.items)}[]`
	}
	if (Array.isArray(prop.type)) {
		return prop.type.join(" | ")
	}
	if (Array.isArray(prop.enum)) {
		return `enum(${prop.enum.map(v => JSON.stringify(v)).join(", ")})`
	}
	return prop.type ?? "any"
}

function formatConstraints(prop: JsonSchemaProperty): string {
	const parts: string[] = []
	if (prop.description) parts.push(prop.description)
	if (Array.isArray(prop.enum)) {
		parts.push(`allowed: ${prop.enum.map(v => String(v)).join(" | ")}`)
	}
	if (Array.isArray(prop.examples) && prop.examples.length > 0) {
		parts.push(
			`examples: ${prop.examples.map(v => JSON.stringify(v)).join(", ")}`,
		)
	}
	if (prop.minimum !== undefined || prop.maximum !== undefined) {
		const min = prop.minimum ?? "-inf"
		const max = prop.maximum ?? "+inf"
		parts.push(`range: ${min}..${max}`)
	}
	if (prop.minLength !== undefined) {
		parts.push(`minLength: ${prop.minLength}`)
	}
	if (prop.maxLength !== undefined) {
		parts.push(`maxLength: ${prop.maxLength}`)
	}
	return parts.join("; ") || "-"
}

function buildQueryUrl(
	origin: string,
	toolId: string,
	params: Record<string, unknown>,
): string {
	const search = new URLSearchParams()
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined) continue
		if (Array.isArray(value)) {
			for (const item of value) search.append(key, String(item))
		} else {
			search.append(key, String(value))
		}
	}
	const qs = search.toString()
	return qs ? `${origin}/${toolId}?${qs}` : `${origin}/${toolId}`
}

function shellEscapeSingle(value: string): string {
	return `'${value.replace(/'/g, `'\\''`)}'`
}

function outputContentType(tool: AnyToolDefinition): string {
	return tool.outputType === "text"
		? "text/plain; charset=utf-8"
		: "application/json; charset=utf-8"
}

/**
 * Concise LLM-oriented index of calling conventions and available tools.
 */
export function renderLlmsTxt(origin: string): string {
	const lines: string[] = [
		"# Useful Tools",
		"",
		"Stateless developer utility endpoints. Every tool supports GET and POST at `/<id>`, Markdown docs at `/<id>/help`, and an interactive UI at `/<id>/page`.",
		"",
		"## Calling Conventions",
		`- Base URL: ${origin}`,
		"- GET: pass parameters in query string (`GET /<id>?input=...`).",
		"- POST (application/json): pass JSON object body; query parameters are also merged (body wins).",
		"- POST (application/x-www-form-urlencoded): standard form fields merged with query (body wins).",
		"- POST (text/plain): when a tool specifies a primary input (`input`), raw UTF-8 body maps to that field and options go in query string.",
		"- Security note: prefer POST for passwords, tokens, keys, or large/multiline payloads so values are not placed in URLs.",
		"- Per-tool docs: append `/help` to any tool URL (e.g. `GET /hash/bcrypt/help`).",
		"- Responses: 200 returns natural format (`text/plain` or `application/json`); 4xx/5xx always return JSON `{ error, issues?, hint?, docs, page? }`.",
		"",
		"## Discovery Links",
		`- Home & Web UI directory: ${origin}/`,
		`- Full tool reference: ${origin}/llms-full.txt`,
		`- OpenAPI 3.1 schema: ${origin}/openapi.json`,
		"",
		"## Tools",
	]

	for (const { group, label, items } of groupedTools) {
		lines.push("", `### ${label} (${group})`)
		for (const tool of items) {
			const plainHint = tool.primaryInput ? ", text/plain" : ""
			lines.push(
				`- /${tool.id} — ${tool.summary} [GET/POST${plainHint} -> ${tool.outputType}] (UI: /${tool.id}/page)`,
			)
		}
	}

	return `${lines.join("\n")}\n`
}

/**
 * Full Markdown documentation for a single tool (/<id>/help).
 */
export function renderToolHelpMarkdown(
	tool: AnyToolDefinition,
	origin: string,
): string {
	const schema = getToolInputJsonSchema(tool)
	const requiredSet = new Set(schema.required ?? [])
	const lines: string[] = [
		`# /${tool.id}`,
		"",
		tool.summary,
		"",
		`- Group: ${TOOL_GROUP_LABELS[tool.group]} (\`${tool.group}\`)`,
		`- Web UI: ${origin}/${tool.id}/page`,
		`- Output: \`${outputContentType(tool)}\``,
		`- Methods: \`GET\`, \`POST (application/json)\`, \`POST (application/x-www-form-urlencoded)\`${tool.primaryInput ? `, \`POST (text/plain -> ${tool.primaryInput})\`` : ""}`,
	]

	if (tool.notes && tool.notes.length > 0) {
		lines.push("", "## Notes")
		for (const note of tool.notes) {
			lines.push(`- ${note}`)
		}
	}

	lines.push("", "## Parameters", "")
	const entries = Object.entries(schema.properties)
	if (entries.length === 0) {
		lines.push("No parameters.")
	} else {
		lines.push("| Name | Type | Required | Default | Description |")
		lines.push("| --- | --- | --- | --- | --- |")
		for (const [name, prop] of entries) {
			const req = requiredSet.has(name) ? "yes" : "no"
			const def =
				prop.default !== undefined ? `\`${JSON.stringify(prop.default)}\`` : "-"
			const desc = formatConstraints(prop).replace(/\|/g, "\\|")
			lines.push(
				`| \`${name}\` | \`${formatSchemaType(prop)}\` | ${req} | ${def} | ${desc} |`,
			)
		}
	}

	lines.push("", "## Examples")
	for (const example of tool.examples) {
		lines.push("", `### ${example.description}`)
		const getUrl = buildQueryUrl(origin, tool.id, example.params)
		lines.push("```bash", "# GET", `curl -sS ${shellEscapeSingle(getUrl)}`)
		lines.push(
			"# POST (JSON)",
			`curl -sS -X POST ${shellEscapeSingle(`${origin}/${tool.id}`)} \\`,
			"  -H 'Content-Type: application/json' \\",
			`  -d ${shellEscapeSingle(JSON.stringify(example.params))}`,
		)
		if (tool.primaryInput && example.params[tool.primaryInput] !== undefined) {
			const primaryVal = String(example.params[tool.primaryInput])
			const extraParams: Record<string, unknown> = {}
			for (const [k, v] of Object.entries(example.params)) {
				if (k !== tool.primaryInput) extraParams[k] = v
			}
			const plainUrl = buildQueryUrl(origin, tool.id, extraParams)
			if (!primaryVal.includes("\n")) {
				lines.push(
					"# POST (text/plain)",
					`printf %s ${shellEscapeSingle(primaryVal)} | curl -sS -X POST ${shellEscapeSingle(plainUrl)} \\`,
					"  -H 'Content-Type: text/plain' --data-binary @-",
				)
			}
		}
		lines.push("```")
		if (example.output !== undefined) {
			const renderedOutput =
				typeof example.output === "string"
					? example.output
					: JSON.stringify(example.output, null, 2)
			lines.push("", "Expected output:", "```text", renderedOutput, "```")
		}
	}

	return `${lines.join("\n")}\n`
}

/**
 * Comprehensive single-document Markdown reference for all tools (/llms-full.txt).
 */
export function renderLlmsFullTxt(origin: string): string {
	const sections: string[] = [renderLlmsTxt(origin).trimEnd(), "", "---"]
	for (const { group, label, items } of groupedTools) {
		sections.push("", `## Group: ${label} (${group})`)
		for (const tool of items) {
			sections.push("", renderToolHelpMarkdown(tool, origin).trimEnd())
		}
	}
	return `${sections.join("\n")}\n`
}

/**
 * Generate an OpenAPI 3.1.0 specification directly from the tool registry.
 */
export function renderOpenApiSpec(origin: string): Record<string, unknown> {
	const paths: Record<string, unknown> = {}

	for (const tool of tools) {
		const schema = getToolInputJsonSchema(tool)
		const requiredSet = new Set(schema.required ?? [])
		const queryParameters = Object.entries(schema.properties).map(
			([name, prop]) => ({
				name,
				in: "query",
				required: requiredSet.has(name),
				...(prop.description ? { description: prop.description } : {}),
				schema: prop,
			}),
		)

		const successContent =
			tool.outputType === "text"
				? {
						"text/plain": {
							schema: { type: "string" },
						},
					}
				: {
						"application/json": {
							schema: { type: "object" },
						},
					}

		const responses = {
			"200": {
				description: tool.summary,
				content: successContent,
			},
			"400": {
				description: "Invalid parameters or domain input error",
				content: {
					"application/json": {
						schema: { $ref: "#/components/schemas/ApiError" },
					},
				},
			},
		}

		const postContent: Record<string, unknown> = {
			"application/json": { schema },
			"application/x-www-form-urlencoded": { schema },
		}
		if (tool.primaryInput) {
			postContent["text/plain"] = {
				schema: { type: "string" },
			}
		}

		const description =
			tool.notes && tool.notes.length > 0
				? `${tool.summary}\n\n${tool.notes.map(n => `- ${n}`).join("\n")}`
				: tool.summary

		const operationIdBase = tool.id.replace(/\//g, "_")
		paths[`/${tool.id}`] = {
			get: {
				operationId: `get_${operationIdBase}`,
				tags: [tool.group],
				summary: tool.summary,
				description,
				parameters: queryParameters,
				responses,
			},
			post: {
				operationId: `post_${operationIdBase}`,
				tags: [tool.group],
				summary: tool.summary,
				description,
				requestBody: {
					required: (schema.required?.length ?? 0) > 0,
					content: postContent,
				},
				responses,
			},
		}
	}

	return {
		openapi: "3.1.0",
		info: {
			title: "Useful Tools",
			version: "0.3.0",
			description:
				"Stateless developer utility endpoints. Supports GET and POST at /<id>, Markdown docs at /<id>/help, and interactive UI at /<id>/page.",
		},
		servers: [{ url: origin }],
		tags: TOOL_GROUP_ORDER.map(group => ({
			name: group,
			description: TOOL_GROUP_LABELS[group],
		})),
		paths,
		components: {
			schemas: {
				ApiError: {
					type: "object",
					required: ["error", "docs"],
					properties: {
						error: { type: "string" },
						issues: {
							type: "array",
							items: {
								type: "object",
								required: ["field", "message"],
								properties: {
									field: { type: "string" },
									message: { type: "string" },
								},
							},
						},
						hint: { type: "string" },
						docs: { type: "string" },
						page: { type: "string" },
					},
				},
			},
		},
	}
}
