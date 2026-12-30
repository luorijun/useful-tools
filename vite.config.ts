import { fileURLToPath } from "node:url"
import { cloudflare } from "@cloudflare/vite-plugin"
import devServer, { defaultOptions } from "@hono/vite-dev-server"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import ssrPlugin from "vite-ssr-components/plugin"

export default defineConfig(({ command }) => ({
	plugins: [
		tailwindcss(),
		ssrPlugin(),
		command === "build"
			? cloudflare()
			: devServer({
					entry: "src/main.ts",
					exclude: [...defaultOptions.exclude, /^\/src\/app\/client\/.+/],
				}),
	],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
}))
