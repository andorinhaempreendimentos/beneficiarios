import { notFound } from "next/navigation";
import { nucleosApi, turmasApi } from "@/lib/api/services";
import {
  BeneficiariosDoNucleoView,
  type AtividadeOpcao,
} from "@/components/nucleos/BeneficiariosDoNucleoView";

export default async function BeneficiariosDoNucleoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const nucleo = await nucleosApi.get(id).catch(() => null);
  if (!nucleo) notFound();

  const [beneficiariosResult, turmasResult, atividadesResult] = await Promise.allSettled([
    nucleosApi.listBeneficiarios(nucleo.id),
    turmasApi.list({ nucleoId: nucleo.id, limit: 200 }),
    nucleosApi.listAtividades(nucleo.id),
  ]);

  const falhas: string[] = [];
  const beneficiarios =
    beneficiariosResult.status === "fulfilled"
      ? beneficiariosResult.value
      : (falhas.push("beneficiários"), []);
  const turmas =
    turmasResult.status === "fulfilled" ? turmasResult.value.data : (falhas.push("turmas"), []);
  const atividadesVinculadas =
    atividadesResult.status === "fulfilled"
      ? atividadesResult.value
      : (falhas.push("atividades"), []);

  const atividadesMap = new Map<string, AtividadeOpcao>();
  for (const a of atividadesVinculadas) {
    atividadesMap.set(a.id, { id: a.id, nome: a.nome });
  }
  for (const t of turmas) {
    if (t.atividadeId && t.atividade?.nome && !atividadesMap.has(t.atividadeId)) {
      atividadesMap.set(t.atividadeId, { id: t.atividadeId, nome: t.atividade.nome });
    }
  }
  for (const b of beneficiarios) {
    for (const v of b.turmasInfo ?? []) {
      if (v.atividadeId && v.atividadeNome && !atividadesMap.has(v.atividadeId)) {
        atividadesMap.set(v.atividadeId, { id: v.atividadeId, nome: v.atividadeNome });
      }
    }
  }

  const atividades = Array.from(atividadesMap.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  );

  const erroCarregamento =
    falhas.length > 0
      ? `Alguns dados não puderam ser carregados completamente (${falhas.join(", ")}).`
      : null;

  return (
    <BeneficiariosDoNucleoView
      nucleo={nucleo}
      beneficiarios={beneficiarios}
      atividades={atividades}
      erroCarregamento={erroCarregamento}
    />
  );
}
