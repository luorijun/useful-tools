import {
	renderLlmsFullTxt,
	renderLlmsTxt,
	renderOpenApiSpec,
	renderToolHelpMarkdown,
} from "@/protocol/docs"
import { ApiError, parseToolInput } from "@/protocol/parse"
import type { ApiErrorResponse } from "@/protocol/types"
import { findSimilarToolIds, getTool } from "@/tools/registry"
import { type AnyToolDefinition, ToolInputError } from "@/tools/types"

const CORS_HEADERS: Record<string, string> = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Accept",
}

const NO_STORE_HEADERS: Record<string, string> = {
	...CORS_HEADERS,
	"Cache-Control": "no-store",
}

function handleOptions(): Response {
	return new Response(null, { status: 204, headers: CORS_HEADERS })
}

function textDocResponse(content: string): Response {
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
	payload: ApiErrorResponse,
	extraHeaders?: Record<string, string>,
): Response {
	return Response.json(payload, {
		status,
		headers: extraHeaders
			? { ...NO_STORE_HEADERS, ...extraHeaders }
			: NO_STORE_HEADERS,
	})
}

function handleNotFound(id: string): Response {
	const similar = findSimilarToolIds(id)
	return errorJsonResponse(404, {
		error: `Unknown tool: ${id}`,
		hint:
			similar.length > 0
				? `Did you mean: ${similar.join(", ")}?`
				: "See /llms.txt or / for available tools.",
		docs: "/llms.txt",
	})
}

function handleMethodNotAllowed(tool: AnyToolDefinition): Response {
	return errorJsonResponse(
		405,
		{
			error: "Method not allowed",
			hint: "Use GET or POST.",
			docs: `/${tool.id}/help`,
			page: `/${tool.id}/page`,
		},
		{ Allow: "GET, POST, OPTIONS" },
	)
}

async function handleTool(
	request: Request,
	tool: AnyToolDefinition,
): Promise<Response> {
	const docsUrl = `/${tool.id}/help`
	const pageUrl = `/${tool.id}/page`

	try {
		const input = await parseToolInput(request, tool)
		const output = await tool.execute(input)
		const headers: Record<string, string> = {
			...NO_STORE_HEADERS,
			Link: `<${docsUrl}>; rel="describedby", <${pageUrl}>; rel="alternate"; type="text/html", </llms.txt>; rel="index"`,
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
				page: pageUrl,
			})
		}
		if (err instanceof ToolInputError) {
			return errorJsonResponse(400, {
				error: err.message,
				...(err.hint ? { hint: err.hint } : {}),
				docs: docsUrl,
				page: pageUrl,
			})
		}
		console.error(`Tool "${tool.id}" execution failed:`, err)
		return errorJsonResponse(500, {
			error: "Internal server error",
			docs: docsUrl,
			page: pageUrl,
		})
	}
}

/**
 * Single protocol entry handling CORS preflight, discovery docs, and tool execution.
 */
export async function handleProtocolRequest(
	request: Request,
): Promise<Response> {
	const url = new URL(request.url)
	const { pathname } = url
	const method = request.method

	if (method === "OPTIONS") {
		return handleOptions()
	}

	if (
		pathname === "/llms.txt" ||
		pathname === "/llms-full.txt" ||
		pathname === "/openapi.json"
	) {
		if (method !== "GET" && method !== "HEAD") {
			return errorJsonResponse(
				405,
				{
					error: "Method not allowed",
					hint: "Use GET.",
					docs: "/llms.txt",
				},
				{ Allow: "GET, HEAD, OPTIONS" },
			)
		}
		if (pathname === "/llms.txt") {
			return textDocResponse(renderLlmsTxt(url.origin))
		}
		if (pathname === "/llms-full.txt") {
			return textDocResponse(renderLlmsFullTxt(url.origin))
		}
		return Response.json(renderOpenApiSpec(url.origin), {
			status: 200,
			headers: CORS_HEADERS,
		})
	}

	if (pathname.endsWith("/help") && pathname.length > "/help".length) {
		const id = pathname.slice(1, -"/help".length)
		const tool = getTool(id)
		if (!tool) {
			return handleNotFound(id)
		}
		if (method !== "GET" && method !== "HEAD") {
			return errorJsonResponse(
				405,
				{
					error: "Method not allowed",
					hint: "Use GET.",
					docs: `/${tool.id}/help`,
					page: `/${tool.id}/page`,
				},
				{ Allow: "GET, HEAD, OPTIONS" },
			)
		}
		return textDocResponse(renderToolHelpMarkdown(tool, url.origin))
	}

	const id = pathname.slice(1)
	const tool = getTool(id)
	if (tool) {
		if (method === "GET" || method === "POST") {
			return handleTool(request, tool)
		}
		return handleMethodNotAllowed(tool)
	}

	return handleNotFound(id)
}
