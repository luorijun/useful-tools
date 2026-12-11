import { fileURLToPath } from "node:url"
import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
	plugins: [
		tailwindcss(),
		solid({
			ssr: true,
			start: {
				middleware: "./src/middleware.ts",
				renderMode: "async",
				nodeServer: true,
			},
		}),
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
})
