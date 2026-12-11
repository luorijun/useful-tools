import { renderOpenApiSpec } from "@/lib/api/docs"
import {
	CORS_HEADERS,
	getRequestOrigin,
	handleOptions,
} from "@/lib/api/handler"

export function GET(request: Request) {
	return Response.json(renderOpenApiSpec(getRequestOrigin(request)), {
		status: 200,
		headers: CORS_HEADERS,
	})
}

export function OPTIONS() {
	return handleOptions()
}
