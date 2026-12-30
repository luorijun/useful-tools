import { version } from "../../package.json"
import {
	getGroupLabel,
	getInputJsonSchema,
	getNumericBounds,
	getOutputJsonSchema,
	groupTools,
	isTextOutput,
	type JsonSchemaProperty,
	type ToolDefinition,
} from "./define"

function formatSchemaType(prop: JsonSchemaProperty): string {
	if (prop.const !== undefined) {
		return JSON.stringify(prop.const)
	}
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
	if (
		prop.type === "object" &&
		prop.additionalProperties &&
		typeof prop.additionalProperties === "object"
	) {
		return `Record<string, ${formatSchemaType(prop.additionalProperties)}>`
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
	const { min, max } = getNumericBounds(prop)
	if (min !== undefined || max !== undefined) {
		parts.push(`range: ${min ?? "-inf"}..${max ?? "+inf"}`)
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

function outputContentType(tool: ToolDefinition): string {
	return isTextOutput(tool)
		? "text/plain; charset=utf-8"
		: "application/json; charset=utf-8"
}

function renderObjectFieldsTable(
	lines: string[],
	objSchema: JsonSchemaProperty,
): void {
	const props = objSchema.properties ?? {}
	const requiredSet = new Set(objSchema.required ?? [])
	lines.push("| Field | Type | Required | Description |")
	lines.push("| --- | --- | --- | --- |")
	for (const [name, prop] of Object.entries(props)) {
		const req = requiredSet.has(name) ? "yes" : "no"
		const descParts: string[] = []
		if (prop.description) descParts.push(prop.description)
		if (prop.properties) {
			descParts.push(
				`fields: ${Object.keys(prop.properties)
					.map(k => `\`${k}\``)
					.join(", ")}`,
			)
		}
		const desc = (descParts.join("; ") || "-").replace(/\|/g, "\\|")
		lines.push(
			`| \`${name}\` | \`${formatSchemaType(prop)}\` | ${req} | ${desc} |`,
		)
	}
}

/**
 * Concise LLM-oriented index of calling conventions and available tools.
 */
export function renderLlmsTxt(
	tools: readonly ToolDefinition[],
	origin: string,
): string {
	const groups = groupTools(tools)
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
		"- Per-tool docs: append `/help` to any tool URL (e.g. `GET /hash/digest/help`).",
		"- Responses: 200 returns natural format (`text/plain` or `application/json`); 4xx/5xx always return JSON `{ error, issues?, hint?, docs, page? }`.",
		"",
		"## Discovery Links",
		`- Home & Web UI directory: ${origin}/`,
		`- Full tool reference: ${origin}/llms-full.txt`,
		`- OpenAPI 3.1 schema: ${origin}/openapi.json`,
		"",
		"## Tools",
	]

	for (const section of groups) {
		lines.push("", `### ${section.label} (${section.group})`)
		for (const tool of section.tools) {
			const plainHint = tool.primaryInput ? ", text/plain" : ""
			const outKind = isTextOutput(tool) ? "text" : "json"
			lines.push(
				`- /${tool.id} — ${tool.summary} [GET/POST${plainHint} -> ${outKind}] (UI: /${tool.id}/page)`,
			)
		}
	}

	return `${lines.join("\n")}\n`
}

/**
 * Full Markdown documentation for a single tool (/<id>/help).
 */
export function renderToolHelpMarkdown(
	tool: ToolDefinition,
	origin: string,
): string {
	const schema = getInputJsonSchema(tool)
	const outputSchema = getOutputJsonSchema(tool)
	const requiredSet = new Set(schema.required ?? [])
	const lines: string[] = [
		`# /${tool.id}`,
		"",
		tool.summary,
		"",
		`- Group: ${getGroupLabel(tool.group)} (\`${tool.group}\`)`,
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

	lines.push("", "## Output", "")
	if (isTextOutput(tool)) {
		const desc = outputSchema.description
			? ` — ${outputSchema.description}`
			: ""
		lines.push(`Returns \`text/plain; charset=utf-8\`${desc}.`)
	} else if (outputSchema.type === "object" && outputSchema.properties) {
		renderObjectFieldsTable(lines, outputSchema)
	} else if (Array.isArray(outputSchema.anyOf)) {
		lines.push("Returns `application/json; charset=utf-8` matching one of:")
		outputSchema.anyOf.forEach((branch, idx) => {
			lines.push("", `### Variant ${idx + 1}`, "")
			if (branch.type === "object" && branch.properties) {
				renderObjectFieldsTable(lines, branch)
			} else {
				lines.push(`\`${formatSchemaType(branch)}\``)
			}
		})
	} else {
		lines.push(
			`Returns \`application/json; charset=utf-8\` (\`${formatSchemaType(outputSchema)}\`).`,
		)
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
export function renderLlmsFullTxt(
	tools: readonly ToolDefinition[],
	origin: string,
): string {
	const groups = groupTools(tools)
	const sections: string[] = [renderLlmsTxt(tools, origin).trimEnd(), "", "---"]
	for (const section of groups) {
		sections.push("", `## Group: ${section.label} (${section.group})`)
		for (const tool of section.tools) {
			sections.push("", renderToolHelpMarkdown(tool, origin).trimEnd())
		}
	}
	return `${sections.join("\n")}\n`
}

/**
 * Generate an OpenAPI 3.1.0 specification directly from the registered tools.
 */
export function renderOpenApiSpec(
	tools: readonly ToolDefinition[],
	origin: string,
): Record<string, unknown> {
	const groups = groupTools(tools)
	const paths: Record<string, unknown> = {}

	for (const section of groups) {
		for (const tool of section.tools) {
			const schema = getInputJsonSchema(tool)
			const outputSchema = getOutputJsonSchema(tool)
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

			const successContent = isTextOutput(tool)
				? { "text/plain": { schema: outputSchema } }
				: { "application/json": { schema: outputSchema } }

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
	}

	return {
		openapi: "3.1.0",
		info: {
			title: "Useful Tools",
			version,
			description:
				"Stateless developer utility endpoints. Supports GET and POST at /<id>, Markdown docs at /<id>/help, and interactive UI at /<id>/page.",
		},
		servers: [{ url: origin }],
		tags: groups.map(section => ({
			name: section.group,
			description: section.label,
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
