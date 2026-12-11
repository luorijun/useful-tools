import type { StartMiddleware } from "@solidjs/vite-plugin"
import { resolvePageRoute } from "@/page-route"
import { handleProtocolRequest } from "@/protocol/handler"

export const middleware: StartMiddleware = async (event, next) => {
	const { request } = event
	const method = request.method

	if (method === "GET" || method === "HEAD") {
		const url = new URL(request.url)
		const matched = resolvePageRoute(url.pathname, url.origin)
		if (matched) {
			if (matched.status !== 200) {
				event.response.status = matched.status
			}
			event.locals.pageData = matched.data
			return next()
		}
	}

	return handleProtocolRequest(request)
}

export default middleware
