/**
 * Cópia no navegador, usada só para a tela abrir mais rápido. O servidor é quem guarda os dados, então
 * um navegador sem espaço (cerca de 5 MB, que fotos enchem) apenas fica sem a cópia.
 */
export function saveCache(
  key: string,
  value: unknown,
  storage: Pick<Storage, "setItem"> = window.localStorage,
) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Sem espaço ou armazenamento bloqueado: segue sem a cópia.
  }
}
