import { QueryClient } from "@tanstack/react-query";

/**
 * Cache único do app. Fica fora do App.tsx para o AuthContext conseguir
 * esvaziá-lo na saída: dado de uma conta não pode sobrar para a próxima.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

/** Apaga tudo o que a conta deixou no navegador: cache de consultas e ajustes locais. */
export function limparDadosDaConta() {
  queryClient.clear();
  Object.keys(localStorage)
    .filter((chave) => chave.startsWith("vora_settings_"))
    .forEach((chave) => localStorage.removeItem(chave));
}
