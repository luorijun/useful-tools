import { createMemo, createSignal, createStore, For, Show } from "solid-js"
import type { ApiErrorResponse, ApiIssue } from "@/protocol/types"
import type { ToolExample } from "@/tools/types"
import type {
	ToolFieldSpec,
	ToolGroupSummary,
	ToolPageMeta,
} from "@/ui/page-data"
import { WorkbenchShell } from "@/ui/WorkbenchShell"

type FormValues = Record<string, string | boolean>

const utf8Encoder = new TextEncoder()

function buildInitialValues(fields: ToolFieldSpec[]): FormValues {
	const values: FormValues = {}
	for (const field of fields) {
		values[field.name] = field.default
	}
	return values
}

function buildPayload(
	fields: ToolFieldSpec[],
	values: FormValues,
): Record<string, unknown> {
	const payload: Record<string, unknown> = {}
	for (const field of fields) {
		const raw = values[field.name]
		if (field.kind === "boolean") {
			payload[field.name] = Boolean(raw)
			continue
		}
		const text = typeof raw === "string" ? raw : ""
		if (field.kind === "number") {
			if (text.trim() !== "") {
				payload[field.name] = Number(text)
			}
			continue
		}
		payload[field.name] = text
	}
	return payload
}

function formatFieldHint(field: ToolFieldSpec): string {
	const parts: string[] = []
	if (field.description) parts.push(field.description)
	if (
		field.kind === "number" &&
		(field.min !== undefined || field.max !== undefined)
	) {
		parts.push(`范围 ${field.min ?? "-∞"}..${field.max ?? "+∞"}`)
	}
	return parts.join(" · ")
}

function formatPresetLabel(value: string): string {
	if (value === "") return "空"
	if (value === "\n") return "\\n"
	return value
}

function countLinesAndBytes(text: string): { lines: number; bytes: number } {
	const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length
	const bytes = utf8Encoder.encode(text).byteLength
	return { lines, bytes }
}

export function ToolPage(props: {
	meta: ToolPageMeta
	groups: ToolGroupSummary[]
	origin: string
}) {
	const fieldByName = new Map(
		props.meta.fields.map(field => [field.name, field]),
	)
	const [values, setValues] = createStore<FormValues>(
		buildInitialValues(props.meta.fields),
	)
	const [output, setOutput] = createSignal("")
	const [error, setError] = createSignal<{
		message: string
		issues?: ApiIssue[]
		hint?: string
	} | null>(null)
	const [running, setRunning] = createSignal(false)
	const [copiedTarget, setCopiedTarget] = createSignal<
		"result" | "curl" | null
	>(null)

	const setField = (name: string, val: string | boolean) => {
		setValues(prev => {
			prev[name] = val
		})
	}

	const payload = createMemo(() => buildPayload(props.meta.fields, values))

	const getHref = createMemo(() => {
		const search = new URLSearchParams()
		for (const [key, value] of Object.entries(payload())) {
			if (value === undefined) continue
			search.append(key, String(value))
		}
		const qs = search.toString()
		return qs ? `/${props.meta.id}?${qs}` : `/${props.meta.id}`
	})

	const curlCommand = createMemo(
		() =>
			`curl -sS -X POST "${props.origin}/${props.meta.id}" -H "Content-Type: application/json" -d '${JSON.stringify(payload()).replace(/'/g, `'\\''`)}'`,
	)

	const applyExample = (example: ToolExample) => {
		const next = buildInitialValues(props.meta.fields)
		for (const [key, val] of Object.entries(example.params)) {
			const field = fieldByName.get(key)
			if (field?.kind === "boolean") {
				next[key] = Boolean(val)
			} else if (Array.isArray(val)) {
				next[key] = val.join("\n")
			} else if (val !== undefined) {
				next[key] = String(val)
			}
		}
		setValues(prev => {
			Object.assign(prev, next)
		})
		setError(null)
	}

	const resetAll = () => {
		setValues(prev => {
			Object.assign(prev, buildInitialValues(props.meta.fields))
		})
		setOutput("")
		setError(null)
	}

	const runTool = async (event?: SubmitEvent) => {
		event?.preventDefault()
		setRunning(true)
		setError(null)
		try {
			const response = await fetch(`/${props.meta.id}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload()),
			})
			if (!response.ok) {
				let body: Partial<ApiErrorResponse> = {}
				try {
					body = (await response.json()) as Partial<ApiErrorResponse>
				} catch {
					body = { error: response.statusText || "请求失败" }
				}
				setError({
					message: body.error ?? "请求失败",
					issues: body.issues,
					hint: body.hint,
				})
				setOutput("")
				return
			}

			if (props.meta.outputType === "json") {
				const data = await response.json()
				setOutput(JSON.stringify(data, null, 2))
			} else {
				setOutput(await response.text())
			}
		} catch (err) {
			setError({
				message: err instanceof Error ? err.message : "请求失败",
			})
			setOutput("")
		} finally {
			setRunning(false)
		}
	}

	const copyText = async (text: string, target: "result" | "curl") => {
		try {
			await navigator.clipboard.writeText(text)
			setCopiedTarget(target)
			setTimeout(() => setCopiedTarget(null), 1500)
		} catch {
			// Ignore clipboard failures in restricted contexts
		}
	}

	return (
		<WorkbenchShell
			title={props.meta.title}
			activeId={props.meta.id}
			groups={props.groups}
		>
			{/* 工具概要与文档链接 */}
			<section class="border p-4 bg-muted/30 flex flex-wrap items-start justify-between gap-4">
				<div class="space-y-2">
					<div class="flex flex-wrap items-center gap-2">
						<code class="text-xs px-2 py-0.5 border bg-background">
							/{props.meta.id}
						</code>
						<span class="text-xs px-2 py-0.5 border bg-background">
							{props.meta.outputType}
						</span>
						<Show when={props.meta.acceptsPlainText}>
							<span class="text-xs px-2 py-0.5 border bg-background">
								text/plain
							</span>
						</Show>
					</div>
					<p class="text-sm text-muted-foreground">{props.meta.summary}</p>
					<Show when={props.meta.notes && props.meta.notes.length > 0}>
						<ul class="text-xs text-muted-foreground list-disc list-inside space-y-0.5">
							<For each={props.meta.notes ?? []}>{note => <li>{note}</li>}</For>
						</ul>
					</Show>
				</div>

				<a
					href={`/${props.meta.id}/help`}
					target="_blank"
					rel="noreferrer"
					class="border px-3 py-1.5 text-sm bg-background hover:border-primary hover:text-primary transition-colors"
				>
					API 文档
				</a>
			</section>

			{/* 输入表单 */}
			<form onSubmit={runTool} class="border p-4 space-y-4 bg-card">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="font-semibold">参数配置</h3>
					<Show when={props.meta.examples.length > 0}>
						<div class="flex flex-wrap items-center gap-2 text-xs">
							<span class="text-muted-foreground">快捷示例</span>
							<For each={props.meta.examples}>
								{(example, index) => (
									<button
										type="button"
										onClick={() => applyExample(example)}
										title={example.description}
										class="border px-2 py-1 hover:border-primary hover:text-primary transition-colors cursor-pointer"
									>
										示例 {index() + 1}
									</button>
								)}
							</For>
						</div>
					</Show>
				</div>

				<Show
					when={props.meta.fields.length > 0}
					fallback={
						<p class="text-sm text-muted-foreground">无需参数，可直接运行</p>
					}
				>
					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						<For each={props.meta.fields}>
							{field => {
								const hint = formatFieldHint(field)
								const fieldId = `field-${field.name}`

								if (field.kind === "boolean") {
									return (
										<label
											for={fieldId}
											class="border p-3 flex items-start gap-3 cursor-pointer hover:border-primary/60 transition-colors"
										>
											<input
												id={fieldId}
												type="checkbox"
												checked={Boolean(values[field.name])}
												onChange={e =>
													setField(field.name, e.currentTarget.checked)
												}
												class="mt-1 size-4 accent-primary"
											/>
											<div class="space-y-0.5 text-sm">
												<div class="font-medium">
													<code>{field.name}</code>
													<Show when={field.required}>
														<span class="text-destructive ml-1">*</span>
													</Show>
												</div>
												<Show when={hint}>
													<p class="text-xs text-muted-foreground">{hint}</p>
												</Show>
											</div>
										</label>
									)
								}

								if (field.kind === "enum") {
									return (
										<div class="flex flex-col gap-1.5 text-sm">
											<label for={fieldId} class="font-medium">
												<code>{field.name}</code>
												<Show when={field.required}>
													<span class="text-destructive ml-1">*</span>
												</Show>
											</label>
											<select
												id={fieldId}
												value={String(values[field.name] ?? "")}
												onChange={e =>
													setField(field.name, e.currentTarget.value)
												}
												class="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
											>
												<For each={field.options}>
													{opt => <option value={opt}>{opt}</option>}
												</For>
											</select>
											<Show when={hint}>
												<span class="text-xs text-muted-foreground">
													{hint}
												</span>
											</Show>
										</div>
									)
								}

								if (field.kind === "number") {
									return (
										<div class="flex flex-col gap-1.5 text-sm">
											<label for={fieldId} class="font-medium">
												<code>{field.name}</code>
												<Show when={field.required}>
													<span class="text-destructive ml-1">*</span>
												</Show>
											</label>
											<input
												id={fieldId}
												type="number"
												min={field.min}
												max={field.max}
												value={String(values[field.name] ?? "")}
												onInput={e =>
													setField(field.name, e.currentTarget.value)
												}
												class="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
											/>
											<Show when={hint}>
												<span class="text-xs text-muted-foreground">
													{hint}
												</span>
											</Show>
										</div>
									)
								}

								const multiline = field.kind === "multiline"
								const stats = multiline
									? createMemo(() =>
											countLinesAndBytes(String(values[field.name] ?? "")),
										)
									: null

								return (
									<div
										class={{
											"flex flex-col gap-1.5 text-sm": true,
											"md:col-span-2": multiline,
										}}
									>
										<div class="flex items-center justify-between gap-2">
											<label for={fieldId} class="font-medium">
												<code>{field.name}</code>
												<Show when={field.required}>
													<span class="text-destructive ml-1">*</span>
												</Show>
											</label>
											{stats && (
												<span class="text-xs text-muted-foreground">
													{stats().lines} 行 · {stats().bytes} B
												</span>
											)}
										</div>

										{multiline ? (
											<textarea
												id={fieldId}
												rows={5}
												value={String(values[field.name] ?? "")}
												onInput={e =>
													setField(field.name, e.currentTarget.value)
												}
												class="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
											/>
										) : (
											<input
												id={fieldId}
												type="text"
												value={String(values[field.name] ?? "")}
												onInput={e =>
													setField(field.name, e.currentTarget.value)
												}
												class="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
											/>
										)}

										<Show when={field.presets.length > 0}>
											<div class="flex flex-wrap items-center gap-1.5 text-xs">
												<For each={field.presets}>
													{preset => (
														<button
															type="button"
															onClick={() => setField(field.name, preset)}
															class="border px-1.5 py-0.5 bg-muted/40 hover:border-primary hover:text-primary transition-colors cursor-pointer font-mono"
														>
															{formatPresetLabel(preset)}
														</button>
													)}
												</For>
											</div>
										</Show>

										<Show when={hint}>
											<span class="text-xs text-muted-foreground">{hint}</span>
										</Show>
									</div>
								)
							}}
						</For>
					</div>
				</Show>

				<div class="flex flex-wrap items-center gap-3 pt-1">
					<button
						type="submit"
						disabled={running()}
						class="border border-primary bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer disabled:cursor-not-allowed"
					>
						运行
					</button>
					<button
						type="button"
						onClick={resetAll}
						class="border px-4 py-2 text-sm hover:border-primary hover:text-primary transition-colors cursor-pointer"
					>
						重置
					</button>
					<button
						type="button"
						disabled={!output()}
						onClick={() => copyText(output(), "result")}
						class="border px-4 py-2 text-sm hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
					>
						{copiedTarget() === "result" ? "已复制结果" : "复制结果"}
					</button>
				</div>
			</form>

			{/* 错误提示 */}
			<Show when={error()}>
				{err => (
					<section class="border border-destructive/50 bg-destructive/5 p-4 text-sm space-y-2">
						<p class="font-medium text-destructive">{err().message}</p>
						<Show when={err().issues && (err().issues?.length ?? 0) > 0}>
							<ul class="list-disc list-inside text-xs text-destructive/90 space-y-0.5">
								<For each={err().issues ?? []}>
									{issue => (
										<li>
											<code>{issue.field}</code>: {issue.message}
										</li>
									)}
								</For>
							</ul>
						</Show>
						<Show when={err().hint}>
							<p class="text-xs text-muted-foreground">{err().hint}</p>
						</Show>
					</section>
				)}
			</Show>

			{/* 输出结果 */}
			<section class="border p-4 space-y-2 bg-card">
				<div class="flex items-center justify-between">
					<h3 class="font-semibold">输出结果</h3>
					<span class="text-xs text-muted-foreground">
						{props.meta.outputType === "json"
							? "application/json"
							: "text/plain"}
					</span>
				</div>
				<pre class="border bg-muted/30 p-3 text-sm font-mono whitespace-pre-wrap break-all min-h-24 overflow-auto">
					{output() || "运行后结果将显示在这里"}
				</pre>
			</section>

			{/* 等价 API 调用预览 */}
			<section class="border p-4 space-y-3 bg-muted/20 text-xs">
				<div class="flex items-center justify-between gap-2">
					<span class="font-semibold text-sm">等价接口调用</span>
					<button
						type="button"
						onClick={() => copyText(curlCommand(), "curl")}
						class="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors cursor-pointer"
					>
						{copiedTarget() === "curl" ? "已复制命令" : "复制 curl"}
					</button>
				</div>
				<div class="space-y-1">
					<div class="text-muted-foreground">GET 路径</div>
					<a
						href={getHref()}
						target="_blank"
						rel="noreferrer"
						class="block border bg-background p-2 font-mono break-all hover:border-primary transition-colors"
					>
						{getHref()}
					</a>
				</div>
				<div class="space-y-1">
					<div class="text-muted-foreground">POST 命令</div>
					<pre class="border bg-background p-2 font-mono overflow-x-auto">
						<code>{curlCommand()}</code>
					</pre>
				</div>
			</section>
		</WorkbenchShell>
	)
}
