import { type ReactNode, Suspense } from "react"
import { groupCatalogItems } from "@/lib/catalog"
import Navbar from "./navbar"

export default function PagesLayout(props: { children: ReactNode }) {
	const groups = groupCatalogItems()

	return (
		<div className="w-screen h-screen flex">
			<Suspense fallback={<aside className="flex-none basis-64 border-r" />}>
				<Navbar groups={groups} className="flex-none basis-64 border-r" />
			</Suspense>
			{props.children}
		</div>
	)
}
