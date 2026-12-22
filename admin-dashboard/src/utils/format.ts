export const formatMoney = (amount: number): string => `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(amount)} تومان`

export const formatDate = (date: string | Date): string =>
  new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(date))
