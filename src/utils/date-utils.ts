const dateFormatter = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Shanghai",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

export function formatDateToYYYYMMDD(date: Date): string {
	return dateFormatter.format(date);
}
