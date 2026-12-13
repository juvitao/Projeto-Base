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

/**
 * Apaga tudo o que a conta deixou no navegador: o cache de consultas e as chaves
 * vora_settings_* que a versão antiga de Configurações gravava (hoje tudo fica no perfil).
 */
export function limparDadosDaConta() {
  queryClient.clear();
  Object.keys(localStorage)
    .filter((chave) => chave.startsWith("vora_settings_"))
    .forEach((chave) => localStorage.removeItem(chave));
}

/**
 * Venda, recebimento, adiamento, cancelamento, entrada e ajuste de estoque mexem em
 * vários números de uma vez (vendas, cobranças, saldo e ficha da cliente, estoque,
 * lançamentos, caixa do dia e resumo do Início): tudo é buscado de novo.
 */
export function invalidarDinheiro() {
  const chaves = [
    "vendas", "cobrancas", "parcela-historico", "clientes", "cliente-historico",
    "estoque", "estoque-historico", "produtos-da-marca", "lancamentos", "caixa-do-dia", "inicio",
  ];
  for (const chave of chaves) {
    queryClient.invalidateQueries({ queryKey: [chave] });
  }
}
