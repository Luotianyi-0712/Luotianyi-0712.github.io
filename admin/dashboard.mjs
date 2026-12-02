const CMS = globalThis.CMS;

if (
	!CMS?.React ||
	typeof CMS.registerCustomPage !== "function" ||
	typeof CMS.init !== "function"
) {
	throw new Error("请先加载支持自定义页面的 Sveltia CMS。");
}

const { createElement, useCallback, useEffect, useRef, useState } = CMS.React;
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
	timeZone: "Asia/Shanghai",
	dateStyle: "medium",
	timeStyle: "medium",
	hour12: false,
});
const styles = `
.publish-status { max-width: 48rem; margin: 0 auto; padding: clamp(1rem, 4vw, 2rem); color: inherit; font: inherit; line-height: 1.6; }
.publish-status h3 { margin: 0 0 .5rem; font-size: 1.15rem; }
.publish-status p { margin: .75rem 0; }
.publish-status dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: .75rem 1.5rem; margin: 1.5rem 0; }
.publish-status dt { opacity: .75; }
.publish-status dd { margin: 0; overflow-wrap: anywhere; }
.publish-status code { font-size: .95em; }
.publish-status button { min-height: 2.75rem; padding: .45rem 1rem; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: .4rem; color: inherit; background: transparent; font: inherit; cursor: pointer; }
.publish-status button:hover:not(:disabled) { background: color-mix(in srgb, currentColor 7%, transparent); }
.publish-status button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.publish-status button:disabled { opacity: .6; cursor: wait; }
.publish-status-note { font-size: .9em; opacity: .75; }
.publish-status-links { display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; margin-top: 1rem; }
.publish-status-links a { display: inline-flex; align-items: center; min-height: 2.75rem; color: inherit; text-underline-offset: .2em; }
@media (max-width: 30rem) { .publish-status dl { grid-template-columns: 1fr; gap: .25rem; } .publish-status dd { margin-bottom: .75rem; } }
`;

function parseRecord(value) {
	if (
		!value ||
		typeof value !== "object" ||
		Array.isArray(value) ||
		Object.keys(value).length !== 2 ||
		typeof value.succeeded_at !== "string" ||
		typeof value.source_sha !== "string" ||
		!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
			value.succeeded_at,
		) ||
		!Number.isFinite(Date.parse(value.succeeded_at)) ||
		!/^[a-f\d]{40}$/i.test(value.source_sha)
	) {
		throw new Error("发布记录格式无效。");
	}

	return {
		succeeded_at: new Date(value.succeeded_at).toISOString(),
		source_sha: value.source_sha,
	};
}

function PublishStatus() {
	const [status, setStatus] = useState({ kind: "loading" });
	const activeRequest = useRef(null);
	const refresh = useCallback(async () => {
		activeRequest.current?.abort();
		const controller = new AbortController();
		activeRequest.current = controller;
		setStatus({ kind: "loading" });
		const timeout = setTimeout(() => controller.abort(), 15000);

		try {
			const response = await fetch("/admin/publish-status.json", {
				cache: "no-store",
				credentials: "omit",
				redirect: "error",
				headers: { Accept: "application/json" },
				signal: controller.signal,
			});
			let nextStatus;

			if (response.status === 404) {
				nextStatus = { kind: "empty" };
			} else {
				if (!response.ok) {
					throw new Error("无法读取发布记录。");
				}
				nextStatus = {
					kind: "ready",
					record: parseRecord(await response.json()),
				};
			}

			if (activeRequest.current === controller) {
				setStatus(nextStatus);
			}
		} catch {
			if (activeRequest.current === controller) {
				setStatus({ kind: "error" });
			}
		} finally {
			clearTimeout(timeout);
			if (activeRequest.current === controller) {
				activeRequest.current = null;
			}
		}
	}, []);

	useEffect(() => {
		refresh();
		return () => {
			activeRequest.current?.abort();
			activeRequest.current = null;
		};
	}, [refresh]);

	let content;

	if (status.kind === "ready") {
		content = createElement(
			"dl",
			null,
			createElement("dt", null, "最近成功构建时间"),
			createElement(
				"dd",
				null,
				createElement(
					"time",
					{ dateTime: status.record.succeeded_at },
					dateFormatter.format(new Date(status.record.succeeded_at)),
				),
				"（北京时间）",
			),
			createElement("dt", null, "源提交"),
			createElement(
				"dd",
				null,
				createElement("code", null, status.record.source_sha.slice(0, 12)),
			),
		);
	} else {
		const messages = {
			loading: "正在读取发布记录…",
			empty: "尚无发布记录。成功构建并发布后，此处将显示时间和版本。",
			error: "暂时无法读取发布记录，请重试。读取失败不代表构建失败。",
		};
		content = createElement("p", null, messages[status.kind]);
	}

	return createElement(
		"section",
		{ className: "publish-status", "aria-labelledby": "publish-status-heading" },
		createElement("style", null, styles),
		createElement("h3", { id: "publish-status-heading" }, "当前线上最近成功版本"),
		createElement(
			"div",
			{ role: "status", "aria-live": "polite", "aria-atomic": true },
			content,
		),
		createElement(
			"button",
			{ type: "button", onClick: refresh, disabled: status.kind === "loading" },
			status.kind === "loading"
				? "读取中…"
				: status.kind === "error"
					? "重试"
					: "刷新",
		),
		createElement(
			"p",
			{ className: "publish-status-note" },
			"这里只显示当前线上版本的最近成功构建记录，不反映排队、构建中或最近失败的任务，也不是精确上线时间。",
		),
		createElement(
			"nav",
			{ className: "publish-status-links", "aria-label": "发布相关操作" },
			createElement(
				"a",
				{
					href: "https://github.com/Luotianyi-0712/cupcat-content/actions",
					target: "_blank",
					rel: "noopener noreferrer",
				},
				"私有构建记录",
			),
			createElement(
				"a",
				{
					href: "https://github.com/Luotianyi-0712/cupcat-content/archive/refs/heads/main.zip",
					target: "_blank",
					rel: "noopener noreferrer",
				},
				"下载内容备份",
			),
		),
	);
}

CMS.registerCustomPage({
	id: "publish-status",
	label: "发布状态",
	icon: "cloud_done",
	component: PublishStatus,
});

CMS.init();
