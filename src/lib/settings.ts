/** Configurações compartilhadas por todos os aparelhos, guardadas no servidor. */
export type WhatsAppMessages = {
  enabled: boolean;
  ficha: string;
  compra: string;
  pagamento: string;
  parcelamento: string;
  cobranca: string;
};

export type StoreSettings = {
  businessName: string;
  defaultDueDays: number;
  stores: string[];
  whatsapp: WhatsAppMessages;
};

export const defaultWhatsApp: WhatsAppMessages = {
  enabled: false,
  ficha: "Olá {cliente}! Sua ficha está com saldo de {saldo}.",
  compra: "Olá {cliente}! Sua compra de {valor} foi lançada na ficha. Saldo atual: {saldo}.",
  pagamento: "Olá {cliente}! Recebemos {valor}. Seu saldo agora é {saldo}.",
  parcelamento: "Olá {cliente}! Sua ficha de {saldo} foi organizada em {parcelas}x de {parcela}.",
  cobranca: "Olá {cliente}! Sua ficha está com saldo de {saldo}. Vencimento: {vencimento}.",
};

export const defaultSettings: StoreSettings = {
  businessName: "Caixa Central",
  defaultDueDays: 30,
  stores: ["Loja Principal"],
  whatsapp: defaultWhatsApp,
};

export const fillMessage = (template: string, data: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => data[key] ?? "");

export const whatsAppNumber = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  // Número brasileiro sem o código do país (DDD + 8 ou 9 dígitos).
  return digits.length === 10 || digits.length === 11 ? "55" + digits : digits;
};
