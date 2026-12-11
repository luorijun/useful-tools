import { renderLlmsTxt } from "@/lib/api/docs"
import {
	getRequestOrigin,
	handleOptions,
	textDocResponse,
} from "@/lib/api/handler"

export function GET(request: Request) {
	return textDocResponse(renderLlmsTxt(getRequestOrigin(request)))
}

export function OPTIONS() {
	return handleOptions()
}
