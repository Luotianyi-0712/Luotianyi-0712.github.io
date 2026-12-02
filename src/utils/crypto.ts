import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";

export const ENCRYPTION_ITERATIONS = 100_000;

export type EncryptedPayload = {
	format?: "cms-v1";
	salt: string;
	iv: string;
	ciphertext: string;
};

export function encryptContent(
	html: string,
	password: string,
): EncryptedPayload {
	if (!password.trim())
		throw new Error("Encrypted posts require a non-empty password.");
	const salt = randomBytes(16);
	const iv = randomBytes(12);
	const key = pbkdf2Sync(password, salt, ENCRYPTION_ITERATIONS, 32, "sha256");
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	const encrypted = Buffer.concat([
		cipher.update(html, "utf8"),
		cipher.final(),
	]);
	return {
		salt: salt.toString("base64"),
		iv: iv.toString("base64"),
		ciphertext: Buffer.concat([encrypted, cipher.getAuthTag()]).toString(
			"base64",
		),
	};
}
