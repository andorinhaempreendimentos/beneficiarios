/**
 * Tela mínima exibida ao acessar um formulário público encerrado.
 * Mantém fundo branco puro e apenas o texto centralizado, sem logo, links ou botões.
 */
export function FormularioEncerradoScreen() {
  return (
    <main
      className="fixed inset-0 z-50 flex min-h-screen w-full items-center justify-center bg-white px-6"
      style={{ backgroundColor: "#ffffff", color: "#18181b" }}
    >
      <p className="text-center text-base font-medium text-zinc-900">
        Formulário encerrado
      </p>
    </main>
  );
}
