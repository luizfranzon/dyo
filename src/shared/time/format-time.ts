const timeOfDay = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

export const formatTimeOfDay = (at: number): string => timeOfDay.format(at);
