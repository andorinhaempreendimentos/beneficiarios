import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedContext } from "@/lib/coexy/auth";

export async function GET(req: Request) {
  try {
    const auth = await getAuthenticatedContext();
    if (!auth) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
    if (!auth.isAdmin && !auth.isCoordenador) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const tipo = searchParams.get("tipo") || "beneficiario";
    if (!id) {
      return NextResponse.json({ error: "Informe o identificador." }, { status: 400 });
    }

    const sb = createAdminClient() as any;

    const col = tipo === "beneficiario" ? "beneficiario_id" : "funcionario_id";

    const [{ data: logs }, { data: respostas }] = await Promise.all([
      sb
        .from("disparo_whatsapp_log")
        .select("*, pesquisa:pesquisa_id(titulo, token), campanha:campanha_id(nome)")
        .eq(col, id)
        .order("created_at", { ascending: false })
        .limit(50),
      sb
        .from("resposta")
        .select("id, pesquisa_id, created_at, pesquisa:pesquisa_id(titulo)")
        .eq(col, id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const eventos = [
      ...(logs || []).map((l: any) => ({
        id: `log-${l.id}`,
        tipoEvento: "disparo" as const,
        data: l.created_at,
        status: l.status,
        titulo: l.campanha?.nome || "Envio individual WhatsApp",
        subtitulo: l.pesquisa?.titulo || null,
        erro: l.erro || null,
        entregueEm: l.entregue_em || null,
        lidoEm: l.lido_em || null,
      })),
      ...(respostas || []).map((r: any) => ({
        id: `resp-${r.id}`,
        tipoEvento: "resposta" as const,
        data: r.created_at,
        status: "respondido",
        titulo: "Resposta enviada",
        subtitulo: r.pesquisa?.titulo || null,
      })),
    ].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

    return NextResponse.json({ eventos });
  } catch (err: any) {
    console.error("Erro em /api/pesquisas/publico/historico:", err);
    return NextResponse.json(
      { error: err?.message || "Erro ao carregar histórico." },
      { status: 500 }
    );
  }
}
