const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const NUMBER = new Intl.NumberFormat('en-GB');

export const formatDate = (iso: string) => DATE.format(new Date(iso));
export const formatNumber = (n: number) => NUMBER.format(n);
