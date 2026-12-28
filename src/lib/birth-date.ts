export function parseBirthDate(day: string, month: string, year: string, today: string) {
  if (!day || !month || year.length < 4) return { value: "", error: "" };
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) {
    return { value: "", error: "Enter a day, month and four-digit year." };
  }
  const y = Number(year), m = Number(month), d = Number(day);
  const leap = y % 400 === 0 || (y % 4 === 0 && y % 100 !== 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > days[m - 1]) {
    return { value: "", error: "Enter a real date of birth." };
  }
  const value = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (value > today) return { value: "", error: "Date of birth cannot be in the future." };
  return { value, error: "" };
}

export function todayInLagos() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)!.value).join("-");
}
