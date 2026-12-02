import { NextResponse } from "next/server";

/** Resposta HTTP padrão quando um formulário desabilitado recebe tentativa de envio. */
export function respostaFormularioEncerrado() {
  return NextResponse.json(
    { error: "Formulário encerrado. Novos envios estão desabilitados." },
    { status: 410 }
  );
}
