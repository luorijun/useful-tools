import { renderLlmsFullTxt } from "@/lib/api/docs"
import {
	getRequestOrigin,
	handleOptions,
	textDocResponse,
} from "@/lib/api/handler"

export function GET(request: Request) {
	return textDocResponse(renderLlmsFullTxt(getRequestOrigin(request)))
}

export function OPTIONS() {
	return handleOptions()
}
