import { renderToolHelpJson, renderToolHelpMarkdown } from "@/lib/api/docs"
import { ApiError, parseToolInput } from "@/lib/api/parse"
import { findSimilarToolIds, getTool } from "@/tools/registry"
import { ToolInputError } from "@/tools/types"

export const CORS_HEADERS: Record<string, string> = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Accept",
}

const NO_STORE_HEADERS: Record<string, string> = {
	...CORS_HEADERS,
	"Cache-Control": "no-store",
}

export function getRequestOrigin(request: Request): string {
	return new URL(request.url).origin
}

/**
 * Determine whether the caller explicitly prefers JSON over HTML/plain text via Accept.
 */
export function prefersJson(request: Request): boolean {
	const accept = request.headers.get("accept")
	if (!accept) return false

	let jsonQ = -1
	let textQ = -1
	for (const part of accept.split(",")) {
		const [rawType, ...params] = part.trim().toLowerCase().split(";")
		let q = 1
		for (const param of params) {
			const trimmed = param.trim()
			if (trimmed.startsWith("q=")) {
				const parsed = Number(trimmed.slice(2))
				if (Number.isFinite(parsed)) q = parsed
			}
		}
		if (rawType === "application/json") {
			jsonQ = Math.max(jsonQ, q)
		} else if (rawType === "text/html" || rawType === "text/plain") {
			textQ = Math.max(textQ, q)
		}
	}

	return jsonQ > 0 && jsonQ > textQ
}

export function handleOptions(): Response {
	return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export function textDocResponse(content: string): Response {
	return new Response(content, {
		status: 200,
		headers: {
			...CORS_HEADERS,
			"Content-Type": "text/plain; charset=utf-8",
		},
	})
}

function errorJsonResponse(
	status: number,
	payload: Record<string, unknown>,
): Response {
	return Response.json(payload, { status, headers: NO_STORE_HEADERS })
}

/**
 * Unified request dispatcher for GET / POST tool execution and ?help self-documentation.
 */
export async function handleToolRequest(
	request: Request,
	slug: string[],
): Promise<Response> {
	const toolId = slug.join("/")
	const tool = getTool(toolId)

	if (!tool) {
		const similar = findSimilarToolIds(toolId)
		return errorJsonResponse(404, {
			error: `Unknown tool: ${toolId}`,
			hint:
				similar.length > 0
					? `Did you mean: ${similar.join(", ")}?`
					: "See /llms.txt or /api for available tools.",
			docs: "/llms.txt",
		})
	}

	const url = new URL(request.url)
	if (request.method === "GET" && url.searchParams.has("help")) {
		const origin = url.origin
		if (prefersJson(request)) {
			return Response.json(renderToolHelpJson(tool, origin), {
				status: 200,
				headers: NO_STORE_HEADERS,
			})
		}
		return new Response(renderToolHelpMarkdown(tool, origin), {
			status: 200,
			headers: {
				...NO_STORE_HEADERS,
				"Content-Type": "text/plain; charset=utf-8",
			},
		})
	}

	const docsUrl = `/api/${tool.id}?help`
	try {
		const input = await parseToolInput(request, tool)
		const output = await tool.execute(input)
		const headers: Record<string, string> = {
			...NO_STORE_HEADERS,
			Link: `<${docsUrl}>; rel="describedby", </llms.txt>; rel="index"`,
		}

		if (tool.outputType === "text") {
			return new Response(String(output), {
				status: 200,
				headers: {
					...headers,
					"Content-Type": "text/plain; charset=utf-8",
				},
			})
		}

		return Response.json(output, { status: 200, headers })
	} catch (err) {
		if (err instanceof ApiError) {
			return errorJsonResponse(err.status, {
				error: err.message,
				...(err.issues ? { issues: err.issues } : {}),
				...(err.hint ? { hint: err.hint } : {}),
				docs: docsUrl,
			})
		}
		if (err instanceof ToolInputError) {
			return errorJsonResponse(400, {
				error: err.message,
				...(err.hint ? { hint: err.hint } : {}),
				docs: docsUrl,
			})
		}
		console.error(`Tool "${tool.id}" execution failed:`, err)
		return errorJsonResponse(500, {
			error: "Internal server error",
			docs: docsUrl,
		})
	}
}
