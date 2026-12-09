import { api } from "./api";

/**
 * Versões antigas guardavam alguns cadastros só no navegador. Eles sobem para o servidor uma única vez,
 * e apenas se o servidor ainda não tiver nenhum.
 */
export async function importLocal<T>(
  key: string,
  path: string,
  serverCount: number,
  toBody: (row: T) => unknown,
) {
  const raw = window.localStorage.getItem(key);
  if (!raw) return false;
  // Removido antes de enviar para que duas telas abertas não importem em dobro.
  window.localStorage.removeItem(key);
  if (serverCount > 0) return false;
  let rows: T[];
  try {
    rows = JSON.parse(raw) as T[];
  } catch {
    return false;
  }
  try {
    for (const row of rows) await api.post(path, toBody(row));
  } catch (error) {
    window.localStorage.setItem(key, raw);
    console.error("Não foi possível importar os dados locais.", error);
  }
  return rows.length > 0;
}
