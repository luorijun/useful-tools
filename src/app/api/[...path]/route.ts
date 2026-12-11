import { handleOptions, handleToolRequest } from "@/lib/api/handler"

type RouteContext = {
	params: Promise<{ path: string[] }>
}

export async function GET(request: Request, context: RouteContext) {
	const { path } = await context.params
	return handleToolRequest(request, path)
}

export async function POST(request: Request, context: RouteContext) {
	const { path } = await context.params
	return handleToolRequest(request, path)
}

export function OPTIONS() {
	return handleOptions()
}
