"use client"

import Link from "next/link"
import { type FormEvent, useMemo, useState } from "react"
import { Page } from "@/components/page/Page"
import type {
	ApiIssue,
	JsonSchemaProperty,
	ToolInputJsonSchema,
} from "@/lib/api/parse"
import type { ToolExample } from "@/tools/types"

export interface ToolWorkbenchMeta {
	id: string
	title: string
	summary: string
	notes?: string[]
	outputType: "text" | "json"
	primaryInput?: string
	maxBodyBytes?: number
	schema: ToolInputJsonSchema
	examples: ToolExample[]
	sibling?: {
		label: string
		href: string
	}
}

type FormValues = Record<string, string | boolean>

function collectPropTypes(
	prop: JsonSchemaProperty,
	out = new Set<string>(),
): Set<string> {
	if (typeof prop.type === "string") out.add(prop.type)
	else if (Array.isArray(prop.type)) {
		for (const item of prop.type) out.add(item)
	}
	if (Array.isArray(prop.anyOf)) {
		for (const branch of prop.anyOf) collectPropTypes(branch, out)
	}
	return out
}

function isBooleanProp(prop: JsonSchemaProperty): boolean {
	const types = collectPropTypes(prop)
	return types.has("boolean") && !types.has("string")
}

function isNumberProp(prop: JsonSchemaProperty): boolean {
	const types = collectPropTypes(prop)
	return (types.has("integer") || types.has("number")) && !types.has("string")
}

function isMultilineProp(
	name: string,
	prop: JsonSchemaProperty,
	primaryInput?: string,
): boolean {
	if (name === primaryInput) return true
	return collectPropTypes(prop).has("array")
}

function buildInitialValues(schema: ToolInputJsonSchema): FormValues {
	const values: FormValues = {}
	for (const [name, prop] of Object.entries(schema.properties)) {
		if (isBooleanProp(prop)) {
			values[name] = typeof prop.default === "boolean" ? prop.default : false
		} else if (prop.default !== undefined) {
			values[name] = String(prop.default)
		} else {
			values[name] = ""
		}
	}
	return values
}

function buildPayload(
	schema: ToolInputJsonSchema,
	values: FormValues,
): Record<string, unknown> {
	const payload: Record<string, unknown> = {}
	for (const [name, prop] of Object.entries(schema.properties)) {
		const raw = values[name]
		if (isBooleanProp(prop)) {
			payload[name] = Boolean(raw)
			continue
		}
		const text = typeof raw === "string" ? raw : ""
		if (isNumberProp(prop)) {
			if (text.trim() !== "") {
				payload[name] = Number(text)
			}
			continue
		}
		payload[name] = text
	}
	return payload
}

function formatConstraintHint(prop: JsonSchemaProperty): string {
	const parts: string[] = []
	if (prop.description) parts.push(prop.description)
	if (prop.minimum !== undefined || prop.maximum !== undefined) {
		const min = prop.minimum ?? "-∞"
		const max = prop.maximum ?? "+∞"
		parts.push(`范围 ${min}..${max}`)
	}
	return parts.join(" · ")
}

export function ToolWorkbench(props: { meta: ToolWorkbenchMeta }) {
	const { meta } = props
	const requiredSet = useMemo(
		() => new Set(meta.schema.required ?? []),
		[meta.schema.required],
	)
	const [values, setValues] = useState<FormValues>(() =>
		buildInitialValues(meta.schema),
	)
	const [output, setOutput] = useState("")
	const [error, setError] = useState<{
		message: string
		issues?: ApiIssue[]
		hint?: string
	} | null>(null)
	const [running, setRunning] = useState(false)
	const [copiedTarget, setCopiedTarget] = useState<"result" | "curl" | null>(
		null,
	)

	const payload = useMemo(
		() => buildPayload(meta.schema, values),
		[meta.schema, values],
	)

	const getHref = useMemo(() => {
		const search = new URLSearchParams()
		for (const [key, value] of Object.entries(payload)) {
			if (value === undefined) continue
			search.append(key, String(value))
		}
		const qs = search.toString()
		return qs ? `/api/${meta.id}?${qs}` : `/api/${meta.id}`
	}, [meta.id, payload])

	const curlCommand = useMemo(
		() =>
			`curl -sS -X POST "/api/${meta.id}" -H "Content-Type: application/json" -d '${JSON.stringify(payload).replace(/'/g, `'\\''`)}'`,
		[meta.id, payload],
	)

	const applyExample = (example: ToolExample) => {
		const next = buildInitialValues(meta.schema)
		for (const [key, val] of Object.entries(example.params)) {
			const prop = meta.schema.properties[key]
			if (prop && isBooleanProp(prop)) {
				next[key] = Boolean(val)
			} else if (Array.isArray(val)) {
				next[key] = val.join("\n")
			} else if (val !== undefined) {
				next[key] = String(val)
			}
		}
		setValues(next)
		setError(null)
	}

	const resetAll = () => {
		setValues(buildInitialValues(meta.schema))
		setOutput("")
		setError(null)
	}

	const runTool = async (event?: FormEvent) => {
		event?.preventDefault()
		setRunning(true)
		setError(null)
		try {
			const response = await fetch(`/api/${meta.id}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			})
			if (!response.ok) {
				let body: { error?: string; issues?: ApiIssue[]; hint?: string } = {}
				try {
					body = (await response.json()) as typeof body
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

			if (meta.outputType === "json") {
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

	const fieldEntries = Object.entries(meta.schema.properties)

	return (
		<Page
			title={meta.title}
			classNames={{
				main: "overflow-auto py-6 space-y-6",
			}}
		>
			{/* 工具概要与操作入口 */}
			<section className="border p-4 bg-muted/30 flex flex-wrap items-start justify-between gap-4">
				<div className="space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<code className="text-xs px-2 py-0.5 border bg-background">
							/api/{meta.id}
						</code>
						<span className="text-xs px-2 py-0.5 border bg-background">
							{meta.outputType}
						</span>
						{meta.primaryInput && (
							<span className="text-xs px-2 py-0.5 border bg-background">
								text/plain
							</span>
						)}
					</div>
					<p className="text-sm text-muted-foreground">{meta.summary}</p>
					{meta.notes && meta.notes.length > 0 && (
						<ul className="text-xs text-muted-foreground list-disc list-inside space-y-0.5">
							{meta.notes.map(note => (
								<li key={note}>{note}</li>
							))}
						</ul>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2 text-sm">
					{meta.sibling && (
						<Link
							href={meta.sibling.href}
							className="border px-3 py-1.5 bg-background hover:border-primary hover:text-primary transition-colors"
						>
							{meta.sibling.label}
						</Link>
					)}
					<a
						href={`/api/${meta.id}?help`}
						target="_blank"
						rel="noreferrer"
						className="border px-3 py-1.5 bg-background hover:border-primary hover:text-primary transition-colors"
					>
						API 文档
					</a>
				</div>
			</section>

			{/* 输入表单 */}
			<form onSubmit={runTool} className="border p-4 space-y-4 bg-card">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h3 className="font-semibold">参数配置</h3>
					{meta.examples.length > 0 && (
						<div className="flex flex-wrap items-center gap-2 text-xs">
							<span className="text-muted-foreground">快捷示例</span>
							{meta.examples.map((example, index) => (
								<button
									key={example.description}
									type="button"
									onClick={() => applyExample(example)}
									title={example.description}
									className="border px-2 py-1 hover:border-primary hover:text-primary transition-colors cursor-pointer"
								>
									示例 {index + 1}
								</button>
							))}
						</div>
					)}
				</div>

				{fieldEntries.length === 0 ? (
					<p className="text-sm text-muted-foreground">无需参数，可直接运行</p>
				) : (
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						{fieldEntries.map(([name, prop]) => {
							const isReq = requiredSet.has(name)
							const hint = formatConstraintHint(prop)

							if (isBooleanProp(prop)) {
								return (
									<label
										key={name}
										className="border p-3 flex items-start gap-3 cursor-pointer hover:border-primary/60 transition-colors"
									>
										<input
											type="checkbox"
											checked={Boolean(values[name])}
											onChange={e =>
												setValues(prev => ({
													...prev,
													[name]: e.target.checked,
												}))
											}
											className="mt-1 size-4 accent-primary"
										/>
										<div className="space-y-0.5 text-sm">
											<div className="font-medium">
												<code>{name}</code>
												{isReq && (
													<span className="text-destructive ml-1">*</span>
												)}
											</div>
											{hint && (
												<p className="text-xs text-muted-foreground">{hint}</p>
											)}
										</div>
									</label>
								)
							}

							if (Array.isArray(prop.enum)) {
								return (
									<label key={name} className="flex flex-col gap-1.5 text-sm">
										<span className="font-medium">
											<code>{name}</code>
											{isReq && (
												<span className="text-destructive ml-1">*</span>
											)}
										</span>
										<select
											value={String(values[name] ?? "")}
											onChange={e =>
												setValues(prev => ({
													...prev,
													[name]: e.target.value,
												}))
											}
											className="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
										>
											{prop.enum.map(opt => (
												<option key={String(opt)} value={String(opt)}>
													{String(opt)}
												</option>
											))}
										</select>
										{hint && (
											<span className="text-xs text-muted-foreground">
												{hint}
											</span>
										)}
									</label>
								)
							}

							if (isNumberProp(prop)) {
								return (
									<label key={name} className="flex flex-col gap-1.5 text-sm">
										<span className="font-medium">
											<code>{name}</code>
											{isReq && (
												<span className="text-destructive ml-1">*</span>
											)}
										</span>
										<input
											type="number"
											min={prop.minimum}
											max={prop.maximum}
											value={String(values[name] ?? "")}
											onChange={e =>
												setValues(prev => ({
													...prev,
													[name]: e.target.value,
												}))
											}
											className="border bg-background px-3 py-2 text-sm focus:border-primary outline-none"
										/>
										{hint && (
											<span className="text-xs text-muted-foreground">
												{hint}
											</span>
										)}
									</label>
								)
							}

							const multiline = isMultilineProp(name, prop, meta.primaryInput)
							const fieldId = `field-${name}`
							return (
								<label
									key={name}
									htmlFor={fieldId}
									className={`flex flex-col gap-1.5 text-sm ${multiline ? "md:col-span-2" : ""}`}
								>
									<span className="font-medium">
										<code>{name}</code>
										{isReq && <span className="text-destructive ml-1">*</span>}
									</span>
									{multiline ? (
										<textarea
											id={fieldId}
											rows={5}
											value={String(values[name] ?? "")}
											onChange={e =>
												setValues(prev => ({
													...prev,
													[name]: e.target.value,
												}))
											}
											className="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
										/>
									) : (
										<input
											id={fieldId}
											type="text"
											value={String(values[name] ?? "")}
											onChange={e =>
												setValues(prev => ({
													...prev,
													[name]: e.target.value,
												}))
											}
											className="border bg-background px-3 py-2 text-sm font-mono focus:border-primary outline-none"
										/>
									)}
									{hint && (
										<span className="text-xs text-muted-foreground">
											{hint}
										</span>
									)}
								</label>
							)
						})}
					</div>
				)}

				<div className="flex flex-wrap items-center gap-3 pt-1">
					<button
						type="submit"
						disabled={running}
						className="border border-primary bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer disabled:cursor-not-allowed"
					>
						运行
					</button>
					<button
						type="button"
						onClick={resetAll}
						className="border px-4 py-2 text-sm hover:border-primary hover:text-primary transition-colors cursor-pointer"
					>
						重置
					</button>
					<button
						type="button"
						disabled={!output}
						onClick={() => copyText(output, "result")}
						className="border px-4 py-2 text-sm hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
					>
						{copiedTarget === "result" ? "已复制结果" : "复制结果"}
					</button>
				</div>
			</form>

			{/* 错误提示 */}
			{error && (
				<section className="border border-destructive/50 bg-destructive/5 p-4 text-sm space-y-2">
					<p className="font-medium text-destructive">{error.message}</p>
					{error.issues && error.issues.length > 0 && (
						<ul className="list-disc list-inside text-xs text-destructive/90 space-y-0.5">
							{error.issues.map(issue => (
								<li key={`${issue.field}-${issue.message}`}>
									<code>{issue.field}</code>: {issue.message}
								</li>
							))}
						</ul>
					)}
					{error.hint && (
						<p className="text-xs text-muted-foreground">{error.hint}</p>
					)}
				</section>
			)}

			{/* 输出结果 */}
			<section className="border p-4 space-y-2 bg-card">
				<div className="flex items-center justify-between">
					<h3 className="font-semibold">输出结果</h3>
					<span className="text-xs text-muted-foreground">
						{meta.outputType === "json" ? "application/json" : "text/plain"}
					</span>
				</div>
				<pre className="border bg-muted/30 p-3 text-sm font-mono whitespace-pre-wrap break-all min-h-24 overflow-auto">
					{output || "运行后结果将显示在这里"}
				</pre>
			</section>

			{/* 等价 API 调用预览 */}
			<section className="border p-4 space-y-3 bg-muted/20 text-xs">
				<div className="flex items-center justify-between gap-2">
					<span className="font-semibold text-sm">等价接口调用</span>
					<button
						type="button"
						onClick={() => copyText(curlCommand, "curl")}
						className="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors cursor-pointer"
					>
						{copiedTarget === "curl" ? "已复制命令" : "复制 curl"}
					</button>
				</div>
				<div className="space-y-1">
					<div className="text-muted-foreground">GET 路径</div>
					<a
						href={getHref}
						target="_blank"
						rel="noreferrer"
						className="block border bg-background p-2 font-mono break-all hover:border-primary transition-colors"
					>
						{getHref}
					</a>
				</div>
				<div className="space-y-1">
					<div className="text-muted-foreground">POST 命令</div>
					<pre className="border bg-background p-2 font-mono overflow-x-auto">
						<code>{curlCommand}</code>
					</pre>
				</div>
			</section>
		</Page>
	)
}
