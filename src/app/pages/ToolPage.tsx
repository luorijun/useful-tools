import { Buffer } from "node:buffer"
import {
	collectAllowedTypes,
	getInputJsonSchema,
	getNumericBounds,
	isBooleanProp,
	isNumberProp,
	isTextOutput,
	type JsonSchemaProperty,
	type ToolDefinition,
	type ToolGroupSection,
} from "../define"
import { renderPage } from "./Layout"

function formatPresetLabel(value: string): string {
	if (value === "") return "空"
	if (value === "\n") return "\\n"
	return value
}

function formatFieldHint(prop: JsonSchemaProperty): string {
	const parts: string[] = []
	if (prop.description) parts.push(prop.description)
	const { min, max } = getNumericBounds(prop)
	if (min !== undefined || max !== undefined) {
		parts.push(`范围 ${min ?? "-∞"}..${max ?? "+∞"}`)
	}
	return parts.join(" · ")
}

function countLinesAndBytes(text: string): { lines: number; bytes: number } {
	return {
		lines: text.length === 0 ? 0 : text.split(/\r?\n/).length,
		bytes: Buffer.byteLength(text, "utf8"),
	}
}

function buildDefaultPayload(tool: ToolDefinition): Record<string, unknown> {
	const schema = getInputJsonSchema(tool)
	const payload: Record<string, unknown> = {}
	for (const [name, prop] of Object.entries(schema.properties)) {
		if (isBooleanProp(prop)) {
			payload[name] = typeof prop.default === "boolean" ? prop.default : false
		} else if (Array.isArray(prop.enum)) {
			const options = prop.enum.map(String)
			payload[name] =
				prop.default !== undefined ? String(prop.default) : (options[0] ?? "")
		} else if (isNumberProp(prop)) {
			if (prop.default !== undefined && String(prop.default).trim() !== "") {
				payload[name] = Number(prop.default)
			}
		} else {
			payload[name] = prop.default !== undefined ? String(prop.default) : ""
		}
	}
	return payload
}

function buildGetHref(
	toolId: string,
	payload: Record<string, unknown>,
): string {
	const search = new URLSearchParams()
	for (const [key, value] of Object.entries(payload)) {
		if (value === undefined) continue
		search.append(key, String(value))
	}
	const qs = search.toString()
	return qs ? `/${toolId}?${qs}` : `/${toolId}`
}

function buildCurlCommand(
	origin: string,
	toolId: string,
	payload: Record<string, unknown>,
): string {
	const json = JSON.stringify(payload).replaceAll("'", "'\\''")
	return `curl -sS -X POST "${origin}/${toolId}" -H "Content-Type: application/json" -d '${json}'`
}

function ToolField(props: {
	name: string
	prop: JsonSchemaProperty
	required: boolean
	primaryInput?: string
}) {
	const { name, prop, required, primaryInput } = props
	const id = `field-${name}`
	const hint = formatFieldHint(prop)
	const reqMark = required && <span class="text-destructive ml-1">*</span>

	if (isBooleanProp(prop)) {
		const checked = typeof prop.default === "boolean" ? prop.default : false
		return (
			<label
				for={id}
				class="border p-3 flex items-start gap-3 cursor-pointer hover:border-primary/60 transition-colors"
			>
				<input
					id={id}
					name={name}
					type="checkbox"
					checked={checked}
					class="mt-1 size-4 accent-primary"
				/>
				<div class="space-y-0.5 text-sm">
					<div class="font-medium">
						<code>{name}</code>
						{reqMark}
					</div>
					{hint && <p class="text-xs text-muted-foreground">{hint}</p>}
				</div>
			</label>
		)
	}

	if (Array.isArray(prop.enum)) {
		const options = prop.enum.map(String)
		const def =
			prop.default !== undefined ? String(prop.default) : (options[0] ?? "")
		return (
			<div class="flex flex-col gap-1.5 text-sm">
				<div class="flex items-center justify-between gap-2">
					<label for={id} class="font-medium">
						<code>{name}</code>
						{reqMark}
					</label>
				</div>
				<select
					id={id}
					name={name}
					class="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
				>
					{options.map(opt => (
						<option value={opt} selected={opt === def}>
							{opt}
						</option>
					))}
				</select>
				{hint && <span class="text-xs text-muted-foreground">{hint}</span>}
			</div>
		)
	}

	if (isNumberProp(prop)) {
		const def = prop.default !== undefined ? String(prop.default) : ""
		const { min, max } = getNumericBounds(prop)
		return (
			<div class="flex flex-col gap-1.5 text-sm">
				<div class="flex items-center justify-between gap-2">
					<label for={id} class="font-medium">
						<code>{name}</code>
						{reqMark}
					</label>
				</div>
				<input
					id={id}
					name={name}
					type="number"
					value={def}
					min={min}
					max={max}
					class="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
				/>
				{hint && <span class="text-xs text-muted-foreground">{hint}</span>}
			</div>
		)
	}

	const def = prop.default !== undefined ? String(prop.default) : ""
	const multiline =
		name === primaryInput || collectAllowedTypes(prop).has("array")
	const presets = Array.isArray(prop.examples) ? prop.examples.map(String) : []
	const stats = multiline ? countLinesAndBytes(def) : null

	return (
		<div
			class={`flex flex-col gap-1.5 text-sm${multiline ? " md:col-span-2" : ""}`}
		>
			<div class="flex items-center justify-between gap-2">
				<label for={id} class="font-medium">
					<code>{name}</code>
					{reqMark}
				</label>
				{stats && (
					<span data-stats-for={name} class="text-xs text-muted-foreground">
						{stats.lines} 行 · {stats.bytes} B
					</span>
				)}
			</div>
			{multiline ? (
				<textarea
					id={id}
					name={name}
					rows={5}
					data-multiline
					class="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
				>
					{def}
				</textarea>
			) : (
				<input
					id={id}
					name={name}
					type="text"
					value={def}
					class="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
				/>
			)}
			{presets.length > 0 && (
				<div class="flex flex-wrap items-center gap-1.5 text-xs">
					{presets.map(preset => (
						<button
							type="button"
							data-preset-for={name}
							data-preset-value={preset}
							class="border px-1.5 py-0.5 bg-muted/40 hover:border-primary hover:text-primary transition-colors cursor-pointer font-mono"
						>
							{formatPresetLabel(preset)}
						</button>
					))}
				</div>
			)}
			{hint && <span class="text-xs text-muted-foreground">{hint}</span>}
		</div>
	)
}

export function renderToolPage(
	groups: readonly ToolGroupSection[],
	tool: ToolDefinition,
	origin: string,
): string {
	const schema = getInputJsonSchema(tool)
	const requiredSet = new Set(schema.required ?? [])
	const fieldEntries = Object.entries(schema.properties)
	const outputKind = isTextOutput(tool) ? "text" : "json"
	const defaultPayload = buildDefaultPayload(tool)
	const initialGetHref = buildGetHref(tool.id, defaultPayload)
	const initialCurl = buildCurlCommand(origin, tool.id, defaultPayload)

	return renderPage(
		`${tool.title} - Useful Tools`,
		<div class="min-h-screen md:h-screen flex flex-col md:flex-row bg-background text-foreground">
			<nav
				data-nav-drawer
				class="border-b md:border-b-0 md:border-r md:w-64 md:flex-none flex-col justify-between hidden md:flex"
			>
				<header class="flex-none h-16 border-b flex items-center justify-center px-4">
					<a
						href="/"
						class="text-2xl font-bold tracking-tight hover:text-primary transition-colors"
					>
						USEFUL TOOLS
					</a>
				</header>

				<div class="flex-none p-3 pb-2 border-b space-y-2">
					<a
						href="/"
						class="flex-none h-9 px-2 text-sm flex items-center hover:bg-primary/10 transition-colors"
					>
						首页引导
					</a>
					<input
						type="search"
						data-filter-input="sidebar"
						placeholder="筛选工具"
						class="w-full border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary"
					/>
				</div>

				<div class="flex-auto overflow-auto max-h-80 md:max-h-none flex flex-col p-3 gap-2">
					<p
						data-filter-empty="sidebar"
						hidden
						class="px-2 py-4 text-xs text-muted-foreground"
					>
						没有匹配的工具
					</p>
					{groups.map(section => (
						<div data-filter-group="sidebar" class="flex flex-col gap-0.5">
							<h4 class="px-2 pt-2 pb-0.5 text-foreground/60 text-xs font-medium">
								{section.label}
							</h4>
							{section.tools.map(item => (
								<a
									href={`/${item.id}/page`}
									data-filter-item="sidebar"
									data-q={`${item.title} ${item.id} ${item.summary}`.toLowerCase()}
									class={`flex-none h-9 px-2 text-sm flex items-center justify-between hover:bg-primary/10 transition-colors${
										item.id === tool.id
											? " bg-primary/15 text-primary font-medium"
											: ""
									}`}
								>
									<span class="truncate">{item.title}</span>
								</a>
							))}
						</div>
					))}
				</div>

				<footer class="flex-none border-t p-3 flex flex-col gap-1 text-xs text-muted-foreground">
					<span class="px-2 pb-1 font-medium text-foreground/70">
						接口与文档
					</span>
					<a
						href="/llms.txt"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						LLM 索引 (/llms.txt)
					</a>
					<a
						href="/llms-full.txt"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						完整参考 (/llms-full.txt)
					</a>
					<a
						href="/openapi.json"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						OpenAPI 3.1 (/openapi.json)
					</a>
				</footer>
			</nav>

			<div class="flex-auto min-w-0 flex flex-col">
				<header class="flex-none h-16 border-b flex px-6 items-center justify-between gap-3">
					<div class="flex items-center gap-3 min-w-0">
						<button
							type="button"
							data-nav-toggle
							aria-expanded="false"
							class="md:hidden text-xs border px-2.5 py-1 hover:border-primary hover:text-primary transition-colors cursor-pointer shrink-0"
						>
							工具目录
						</button>
						<h2 class="text-xl font-medium truncate">{tool.title}</h2>
					</div>
					<a
						href={`/${tool.id}/help`}
						target="_blank"
						rel="noreferrer"
						class="text-xs border px-2.5 py-1 hover:border-primary hover:text-primary transition-colors shrink-0"
					>
						API 文档
					</a>
				</header>

				<main class="flex-auto overflow-auto px-6 py-6 space-y-6">
					<section class="border p-4 bg-muted/30 space-y-2">
						<div class="flex flex-wrap items-center gap-2">
							<code class="text-xs px-2 py-0.5 border bg-background">
								/{tool.id}
							</code>
							<span class="text-xs px-2 py-0.5 border bg-background">
								{outputKind}
							</span>
							{tool.primaryInput && (
								<span class="text-xs px-2 py-0.5 border bg-background">
									text/plain
								</span>
							)}
						</div>
						<p class="text-sm text-muted-foreground">{tool.summary}</p>
						{tool.notes && tool.notes.length > 0 && (
							<ul class="text-xs text-muted-foreground list-disc list-inside space-y-0.5">
								{tool.notes.map(note => (
									<li>{note}</li>
								))}
							</ul>
						)}
					</section>

					<form
						method="post"
						action={`/${tool.id}`}
						data-tool-form
						data-tool-id={tool.id}
						data-output-type={outputKind}
						data-origin={origin}
						class="border p-4 space-y-4 bg-background"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<h3 class="font-semibold">参数配置</h3>
							{tool.examples.length > 0 && (
								<div class="flex flex-wrap items-center gap-2 text-xs">
									<span class="text-muted-foreground">快捷示例</span>
									{tool.examples.map((example, idx) => (
										<button
											type="button"
											data-example={JSON.stringify(example.params)}
											title={example.description}
											class="border px-2 py-1 hover:border-primary hover:text-primary transition-colors cursor-pointer"
										>
											示例 {idx + 1}
										</button>
									))}
								</div>
							)}
						</div>

						{fieldEntries.length === 0 ? (
							<p class="text-sm text-muted-foreground">无需参数，可直接运行</p>
						) : (
							<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
								{fieldEntries.map(([name, prop]) => (
									<ToolField
										name={name}
										prop={prop}
										required={requiredSet.has(name)}
										primaryInput={tool.primaryInput}
									/>
								))}
							</div>
						)}

						<div class="flex flex-wrap items-center gap-3 pt-1">
							<button
								type="submit"
								data-submit-btn
								class="border border-primary bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer disabled:cursor-not-allowed"
							>
								运行
							</button>
							<button
								type="reset"
								class="border px-4 py-2 text-sm hover:border-primary hover:text-primary transition-colors cursor-pointer"
							>
								重置
							</button>
							<button
								type="button"
								data-copy-target="result"
								data-copied-label="已复制结果"
								disabled
								class="border px-4 py-2 text-sm hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
							>
								复制结果
							</button>
						</div>
					</form>

					<section
						data-error-box
						hidden
						class="border border-destructive/50 bg-destructive/5 p-4 text-sm space-y-2"
					>
						<p data-error-message class="font-medium text-destructive" />
						<ul
							data-error-issues
							hidden
							class="list-disc list-inside text-xs text-destructive/90 space-y-0.5"
						/>
						<p data-error-hint hidden class="text-xs text-muted-foreground" />
					</section>

					<section class="border p-4 space-y-2 bg-background">
						<div class="flex items-center justify-between">
							<h3 class="font-semibold">输出结果</h3>
							<span class="text-xs text-muted-foreground">
								{outputKind === "json" ? "application/json" : "text/plain"}
							</span>
						</div>
						<pre
							data-output-box
							class="border bg-muted/30 p-3 text-sm font-mono whitespace-pre-wrap break-all min-h-24 overflow-auto"
						>
							<span class="text-muted-foreground">运行后结果将显示在这里</span>
						</pre>
					</section>

					<section class="border p-4 space-y-3 bg-muted/20 text-xs">
						<div class="flex items-center justify-between gap-2">
							<span class="font-semibold text-sm">等价接口调用</span>
							<button
								type="button"
								data-copy-target="curl"
								data-copied-label="已复制命令"
								class="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors cursor-pointer"
							>
								复制 curl
							</button>
						</div>
						<div class="space-y-1">
							<div class="text-muted-foreground">GET 路径</div>
							<a
								href={initialGetHref}
								data-get-link
								target="_blank"
								rel="noreferrer"
								class="block border bg-background p-2 font-mono break-all hover:border-primary transition-colors"
							>
								{initialGetHref}
							</a>
						</div>
						<div class="space-y-1">
							<div class="text-muted-foreground">POST 命令</div>
							<pre class="border bg-background p-2 font-mono overflow-x-auto">
								<code data-curl-code>{initialCurl}</code>
							</pre>
						</div>
					</section>
				</main>
			</div>
		</div>,
		{ script: true },
	)
}
