import "./ui/globals.css"
import {
	getHydrationWriter,
	getRequestEvent,
	isServer,
	takeHydrationValue,
} from "@solidjs/web"
import { isHydratable } from "solid-js"
import { HomePage } from "@/ui/HomePage"
import { NotFoundPage } from "@/ui/NotFoundPage"
import type { PageData } from "@/ui/page-data"
import { ToolPage } from "@/ui/ToolPage"

function readPageData(): PageData {
	if (isServer) {
		const event = getRequestEvent()
		const data = event?.locals.pageData ?? {
			kind: "not-found",
			title: "页面未找到 - Useful Tools",
			path: "/",
			similar: [],
		}
		const writer = getHydrationWriter()
		if (writer && isHydratable()) {
			writer.write("tools:page-data", data)
		}
		return data
	}

	const taken = takeHydrationValue<PageData>("tools:page-data")
	if (taken && taken.status === "resolved") {
		return taken.value
	}
	return {
		kind: "not-found",
		title: "页面未找到 - Useful Tools",
		path: window.location.pathname,
		similar: [],
	}
}

export default function App() {
	const data = readPageData()

	if (data.kind === "home") {
		return <HomePage groups={data.groups} origin={data.origin} />
	}
	if (data.kind === "tool") {
		return (
			<ToolPage meta={data.meta} groups={data.groups} origin={data.origin} />
		)
	}
	return <NotFoundPage path={data.path} similar={data.similar} />
}
