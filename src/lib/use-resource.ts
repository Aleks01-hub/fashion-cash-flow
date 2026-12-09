import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "./api";

/** Um conjunto de dados do servidor que só uma tela usa (caixa, compras, agenda...). */
export function useResource<T>(path: string, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setData(await api.get<T>(path));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar os dados.");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Executa uma gravação, mostra o erro se houver e relê os dados. */
  const run = useCallback(
    async (operation: () => Promise<unknown>) => {
      try {
        await operation();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
        return false;
      }
      await load();
      return true;
    },
    [load],
  );

  return { data, loading, load, run };
}
