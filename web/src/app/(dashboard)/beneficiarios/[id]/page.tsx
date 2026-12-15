import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { DetalhesBeneficiarioView } from "@/components/beneficiarios/DetalhesBeneficiarioView";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import {
  beneficiariosApi,
  inscricoesApi,
  nucleosApi,
  type BeneficiarioApi,
  type InscricaoApi,
} from "@/lib/api/services";
import { createClient } from "@/lib/supabase/server";
import { getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DetalhesBeneficiarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let b: BeneficiarioApi | null = null;
  let erroPrincipal: string | null = null;

  try {
    b = await beneficiariosApi.get(id);
  } catch (err: unknown) {
    if (isErroNaoEncontrado(err)) {
      notFound();
    }
    erroPrincipal = getMensagemErro(err, "Não foi possível carregar os dados.");
  }

  if (!b) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Ficha cadastral"
          actions={
            <LinkButton href="/beneficiarios" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar ficha: {erroPrincipal ?? "Erro desconhecido"}</span>
          </div>
        </Card>
      </div>
    );
  }

  const sb = await createClient();

  const [nucleo, inscricoesRes, podeEditar] = await Promise.all([
    b.nucleoId ? nucleosApi.get(b.nucleoId).catch(() => null) : Promise.resolve(null),
    inscricoesApi
      .list({ beneficiarioId: b.id, limit: 100 })
      .then((res) => ({ data: res.data, erro: null as string | null }))
      .catch((err: unknown) => ({
        data: [] as InscricaoApi[],
        erro: getMensagemErro(err, "Erro ao consultar inscrições."),
      })),
    sb
      .rpc("has_permissao", { p_modulo: "beneficiarios", p_acao: "editar" })
      .then((r) => Boolean(r.data), () => false),
  ]);

  const nucleoNomeFinal =
    nucleo?.identificacao ||
    b.nucleoNome ||
    b.turmasInfo?.[0]?.nucleoNome ||
    "Sem núcleo definido";
  const turmasDiretas = b.turmasInfo ?? [];

  return (
    <DetalhesBeneficiarioView
      beneficiario={b}
      nucleoNomeFinal={nucleoNomeFinal}
      turmasDiretas={turmasDiretas}
      inscricoes={inscricoesRes.data}
      podeEditar={podeEditar}
      erroInscricoes={inscricoesRes.erro}
    />
  );
}
