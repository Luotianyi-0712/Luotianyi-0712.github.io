import { decryptDocument, encryptDocument, isEncryptedPayload, preparePostForSave } from "./post-encryption.mjs";

const { CMS, html, marked, DOMPurify } = window;

function plain(value) {
  return value?.toJS ? value.toJS() : value;
}

function entryState(props) {
  const value = plain(props.value);
  const existing = plain(props.entry.getIn(["data", "encryptedContent"]));
  const payload = value?.kind === "encrypted" ? value.payload : existing;
  if (value?.kind === "public") return { source: value.source, payload: null, signature: `public:${value.source}` };
  if (isEncryptedPayload(payload)) return { source: "", payload, signature: payload.ciphertext };
  const source = typeof value === "string" ? value : "";
  return { source, payload: null, signature: value?.kind === "pending" ? "pending" : `public:${source}` };
}

function renderHtml(source, sourceFormat) {
  const content = sourceFormat === "html" ? source : marked.parse(source, { async: false });
  const template = document.createElement("template");
  template.innerHTML = DOMPurify.sanitize(content);
  const ids = new Set();
  for (const heading of template.content.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    const base = heading.id || heading.textContent.trim().replace(/\s+/g, "-") || "section";
    let id = base;
    let suffix = 1;
    while (ids.has(id)) id = `${base}-${suffix++}`;
    ids.add(id);
    heading.id = id;
  }
  return template.innerHTML;
}

class ProtectedMarkdown extends CMS.React.Component {
  constructor(props) {
    super(props);
    const current = entryState(props);
    this.source = current.source;
    this.payload = current.payload;
    this.signature = current.signature;
    this.secret = "";
    this.revision = 0;
    this.textarea = CMS.React.createRef();
    this.state = {
      locked: Boolean(current.payload),
      protected: Boolean(current.payload),
      settingPassword: false,
      confirmingPublic: false,
      busy: false,
      error: current.signature === "pending" ? "上次加密未完成，请重新打开已保存的文章。" : "",
      unlockPassword: "",
      newPassword: "",
      confirmation: "",
      sourceFormat: "markdown",
      preview: false,
    };
  }

  componentDidUpdate(previousProps) {
    const changedEntry = this.props.entry.get("path") !== previousProps.entry.get("path");
    if (this.props.value === previousProps.value && !changedEntry) return;
    const current = entryState(this.props);
    if (current.signature === this.signature && !changedEntry) return;
    if (plain(this.props.value)?.kind === "pending" && !changedEntry) return;
    this.revision++;
    this.source = current.source;
    this.payload = current.payload;
    this.signature = current.signature;
    this.secret = "";
    this.setState({ locked: Boolean(current.payload), protected: Boolean(current.payload), settingPassword: false, confirmingPublic: false, busy: false, error: "", unlockPassword: "", newPassword: "", confirmation: "", sourceFormat: "markdown" });
  }

  componentWillUnmount() {
    this.revision++;
    this.secret = "";
    this.source = "";
  }

  isValid(value) {
    if (plain(value)?.kind === "pending") {
      return { error: { message: "请完成密码设置并等待加密完成后保存。" } };
    }
    return true;
  }

  emit(value) {
    this.signature = value.kind === "encrypted" ? value.payload.ciphertext : value.kind === "public" ? `public:${value.source}` : "pending";
    this.props.onChange(value);
  }

  updateSource = (value) => {
    this.source = value ?? "";
    if (this.state.protected || this.state.settingPassword) {
      if (this.secret) void this.seal(this.secret);
      else this.emit({ kind: "pending" });
    } else {
      this.emit({ kind: "public", source: this.source });
    }
    this.forceUpdate();
  };

  async seal(password) {
    const revision = ++this.revision;
    this.emit({ kind: "pending" });
    this.setState({ busy: true, error: "" });
    try {
      const payload = await encryptDocument({ source: this.source, sourceFormat: this.state.sourceFormat, html: renderHtml(this.source, this.state.sourceFormat) }, password);
      if (revision !== this.revision) return;
      this.secret = password;
      this.payload = payload;
      this.emit({ kind: "encrypted", payload });
      this.setState({ protected: true, settingPassword: false, newPassword: "", confirmation: "", busy: false });
    } catch (error) {
      if (revision !== this.revision) return;
      this.setState({ busy: false, error: error.message || "加密失败，未保存。" });
    }
  }

  unlock = async () => {
    if (this.state.busy) return;
    const revision = ++this.revision;
    const password = this.state.unlockPassword;
    this.setState({ busy: true, error: "" });
    try {
      const content = await decryptDocument(this.payload, password);
      if (revision !== this.revision) return;
      this.source = content.source;
      this.secret = password;
      this.setState({ locked: false, busy: false, unlockPassword: "", sourceFormat: content.sourceFormat });
    } catch {
      if (revision !== this.revision) return;
      this.setState({ busy: false, error: "密码不正确或密文已损坏，请重新输入。" });
    }
  };

  setPassword = () => {
    if (!this.state.newPassword.trim()) {
      this.setState({ error: "请输入文章密码。" });
      return;
    }
    if (this.state.newPassword !== this.state.confirmation) {
      this.setState({ error: "两次输入的密码不一致。" });
      return;
    }
    void this.seal(this.state.newPassword);
  };

  startProtection = () => {
    this.emit({ kind: "pending" });
    this.setState({ settingPassword: true, error: "" });
  };

  cancelPassword = () => {
    if (!this.state.protected) this.emit({ kind: "public", source: this.source });
    this.setState({ settingPassword: false, newPassword: "", confirmation: "", error: "" });
  };

  makePublic = () => {
    this.revision++;
    this.secret = "";
    this.payload = null;
    this.emit({ kind: "public", source: this.source });
    this.setState({ protected: false, locked: false, confirmingPublic: false, settingPassword: false, newPassword: "", confirmation: "", busy: false, error: "" });
  };

  lockEditor = () => {
    if (this.state.busy || !this.payload || plain(this.props.value)?.kind === "pending") return;
    this.source = "";
    this.secret = "";
    this.setState({ locked: true, settingPassword: false, confirmingPublic: false, newPassword: "", confirmation: "", error: "" });
  };

  insert = (before, after = "") => {
    const input = this.textarea.current;
    const start = input?.selectionStart ?? this.source.length;
    const end = input?.selectionEnd ?? start;
    this.updateSource(`${this.source.slice(0, start)}${before}${this.source.slice(start, end)}${after}${this.source.slice(end)}`);
    input?.focus();
  };

  insertImage = async () => {
    try {
      const picked = await this.props.pickFile({ kind: "image" });
      if (!picked) return;
      if ((this.state.protected || this.state.settingPassword) && picked.value.startsWith("blob:")) {
        this.setState({ error: "加密正文请先在媒体库上传图片，再选择已上传的图片，或填写图片网址。" });
        return;
      }
      this.insert(this.state.sourceFormat === "html" ? `<img src=${JSON.stringify(picked.value)} alt="" />` : `![图片](${picked.value})`);
    } catch {
      this.setState({ error: "无法插入图片，请重试。" });
    }
  };

  render() {
    const state = this.state;
    const prefix = this.props.forID;
    return html`
      <section className="post-protection">
        <div className="post-protection-toolbar">
          <strong>${state.protected ? "🔒 密码保护已开启" : "公开正文"}</strong>
          ${!state.protected && !state.settingPassword && html`<button type="button" onClick=${this.startProtection}>给文章加锁</button>`}
          ${state.protected && !state.locked && html`
            <button type="button" disabled=${state.busy} onClick=${() => this.setState({ settingPassword: true, error: "" })}>修改密码</button>
            <button type="button" disabled=${state.busy} onClick=${() => this.setState({ confirmingPublic: true })}>取消加锁</button>
            <button type="button" disabled=${state.busy} onClick=${this.lockEditor}>收起正文</button>
          `}
        </div>
        ${state.locked && html`
          <p>输入文章密码后编辑正文；不解锁也可以修改标题、日期等公开信息。</p>
          <label htmlFor=${`${prefix}-unlock`}>文章密码</label>
          <div className="post-protection-row">
            <input id=${`${prefix}-unlock`} type="password" autoComplete="off" value=${state.unlockPassword} onChange=${(event) => this.setState({ unlockPassword: event.target.value })} onKeyDown=${(event) => { if (event.key === "Enter") { event.preventDefault(); void this.unlock(); } }} />
            <button type="button" disabled=${state.busy || !state.unlockPassword} onClick=${this.unlock}>解锁编辑</button>
          </div>
        `}
        ${state.settingPassword && html`
          <div className="post-protection-passwords">
            <label htmlFor=${`${prefix}-new-password`}>${state.protected ? "新密码" : "设置文章密码"}</label>
            <input id=${`${prefix}-new-password`} type="password" autoComplete="new-password" value=${state.newPassword} onChange=${(event) => this.setState({ newPassword: event.target.value })} />
            <label htmlFor=${`${prefix}-confirmation`}>确认密码</label>
            <input id=${`${prefix}-confirmation`} type="password" autoComplete="new-password" value=${state.confirmation} onChange=${(event) => this.setState({ confirmation: event.target.value })} />
            <div className="post-protection-row">
              <button type="button" disabled=${state.busy} onClick=${this.setPassword}>${state.protected ? "应用新密码" : "设置密码并加锁"}</button>
              <button type="button" disabled=${state.busy} onClick=${this.cancelPassword}>取消</button>
            </div>
          </div>
        `}
        ${state.confirmingPublic && html`
          <div className="post-protection-confirm">
            <p>取消后，下次保存会把正文公开写入 GitHub。确定取消加锁？</p>
            <button type="button" onClick=${this.makePublic}>确认取消加锁</button>
            <button type="button" onClick=${() => this.setState({ confirmingPublic: false })}>保留加锁</button>
          </div>
        `}
        ${state.error && html`<p role="alert">${state.error}</p>`}
        <p role="status" aria-live="polite">${state.busy ? "正在处理，请稍候…" : state.protected ? "正文只以密文保存；密码不会写入仓库。" : "加锁后会隐藏正文与摘要，标题和封面仍然公开。"}</p>
        ${!state.locked && html`
          <div className="post-protection-row">
            ${state.sourceFormat === "markdown" && html`
              <button type="button" onClick=${() => this.insert("## ")}>标题</button>
              <button type="button" onClick=${() => this.insert("**", "**")}>加粗</button>
              <button type="button" onClick=${() => this.insert("[", "](https://)")}>链接</button>
            `}
            <button type="button" onClick=${this.insertImage}>插入图片</button>
            <button type="button" aria-pressed=${state.preview} onClick=${() => this.setState({ preview: !state.preview })}>${state.preview ? "关闭预览" : "预览正文"}</button>
          </div>
          <label htmlFor=${prefix}>${state.sourceFormat === "html" ? "旧文章 HTML 正文" : "Markdown 正文"}</label>
          <textarea ref=${this.textarea} id=${prefix} className="post-protection-source" rows="18" value=${this.source} onChange=${(event) => this.updateSource(event.target.value)} />
          ${state.preview && html`<div className="post-protection-preview" dangerouslySetInnerHTML=${{ __html: renderHtml(this.source, state.sourceFormat) }} />`}
        `}
      </section>
    `;
  }
}

function ProtectedPreview({ value, entry }) {
  const body = plain(value);
  const payload = plain(entry.getIn(["data", "encryptedContent"]));
  if (body?.kind === "pending") return html`<p>正在设置密码保护。</p>`;
  if (body?.kind === "encrypted" || (isEncryptedPayload(payload) && body?.kind !== "public")) return html`<p>🔒 正文已加密，访客输入密码后可阅读。</p>`;
  const source = body?.kind === "public" ? body.source : typeof body === "string" ? body : "";
  return html`<div dangerouslySetInnerHTML=${{ __html: renderHtml(source, "markdown") }} />`;
}

CMS.registerFieldType("protected-markdown", ProtectedMarkdown, ProtectedPreview);
CMS.registerCustomFormat("yaml-frontmatter", "md", {
  toFile: (data, { serialize }) => serialize(preparePostForSave(data)),
});
CMS.init();
