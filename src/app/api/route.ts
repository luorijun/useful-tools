import { renderApiCatalogJson, renderApiCatalogMarkdown } from "@/lib/api/docs"
import {
	CORS_HEADERS,
	getRequestOrigin,
	handleOptions,
	prefersJson,
	textDocResponse,
} from "@/lib/api/handler"

export function GET(request: Request) {
	const origin = getRequestOrigin(request)
	if (prefersJson(request)) {
		return Response.json(renderApiCatalogJson(origin), {
			status: 200,
			headers: CORS_HEADERS,
		})
	}
	return textDocResponse(renderApiCatalogMarkdown(origin))
}

export function OPTIONS() {
	return handleOptions()
}
