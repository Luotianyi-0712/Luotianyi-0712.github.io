const iterations = 100_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveKey(password, salt, usage) {
  if (!password.trim()) throw new Error("密码不能为空。");
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  );
}

export function isEncryptedPayload(value) {
  return Boolean(value && [value.salt, value.iv, value.ciphertext].every((part) => typeof part === "string" && part.length > 0));
}

export async function encryptDocument(document, password) {
  if (typeof document.source !== "string" || typeof document.html !== "string" || !["markdown", "html"].includes(document.sourceFormat)) {
    throw new Error("正文格式无效，未保存。");
  }
  if (/blob:/i.test(document.source) || /blob:/i.test(document.html)) {
    throw new Error("请先在媒体库上传图片，再插入已上传图片的链接；临时图片不能写入加密正文。");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, "encrypt");
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128 },
    key,
    encoder.encode(JSON.stringify({ ...document, version: 1 })),
  );
  return { format: "cms-v1", salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptDocument(payload, password) {
  if (!isEncryptedPayload(payload)) throw new Error("文章密文不完整。");
  const key = await deriveKey(password, fromBase64(payload.salt), "decrypt");
  const plaintext = decoder.decode(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(payload.iv), tagLength: 128 },
    key,
    fromBase64(payload.ciphertext),
  ));
  if (!payload.format) return { source: plaintext, sourceFormat: "html", html: plaintext };
  if (payload.format !== "cms-v1") throw new Error("不支持的加密格式。");
  const document = JSON.parse(plaintext);
  if (document.version !== 1 || typeof document.source !== "string" || typeof document.html !== "string" || !["markdown", "html"].includes(document.sourceFormat)) {
    throw new Error("文章内容格式无效。");
  }
  return document;
}

export function preparePostForSave(data) {
  const result = { ...data };
  const value = data.body;
  const existing = isEncryptedPayload(data.encryptedContent) ? data.encryptedContent : null;
  delete result.password;
  if (value?.kind === "pending") throw new Error("正文正在加密或尚未设置密码，请完成加锁后再保存。");
  if (value?.kind === "encrypted") {
    if (!isEncryptedPayload(value.payload)) throw new Error("加密未完成，已阻止保存。");
    result.encryptedContent = value.payload;
    result.body = "";
    result.description = "";
  } else if (value?.kind === "public") {
    if (typeof value.source !== "string") throw new Error("正文格式无效。");
    result.body = value.source;
    delete result.encryptedContent;
    delete result.passwordHint;
  } else if (typeof value === "string" || value == null) {
    if (existing) {
      if (value?.trim()) throw new Error("加密文章须先在正文编辑器中解锁，已阻止明文保存。");
      result.body = "";
      result.description = "";
    } else {
      if (data.password) throw new Error("请在正文编辑器中重新设置密码，不能提交明文密码。");
      result.body = value ?? "";
      delete result.encryptedContent;
      delete result.passwordHint;
    }
  } else {
    throw new Error("未知的正文状态，已阻止保存。");
  }
  return result;
}
