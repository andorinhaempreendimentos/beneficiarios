import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  nucleosApi,
  turmasApi,
  categoriaTurmasApi,
  funcionariosApi,
} from "@/lib/api/services";
import { DetalhesNucleoView } from "@/components/nucleos/DetalhesNucleoView";

export default async function DetalhesNucleoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const nucleo = await nucleosApi.get(id).catch(() => null);
  if (!nucleo) notFound();

  const [
    turmasResult,
    beneficiariosResult,
    categoriasResult,
    funcionariosResult,
    indicadoresResult,
  ] = await Promise.allSettled([
    turmasApi.list({ nucleoId: nucleo.id, limit: 500 }),
    nucleosApi.listBeneficiarios(nucleo.id),
    categoriaTurmasApi.list({ limit: 200 }),
    funcionariosApi.list({ limit: 1000, status: "ativo" }),
    nucleosApi.getIndicadoresCampo(nucleo.id),
  ]);

  const falhas: string[] = [];
  const turmas = turmasResult.status === "fulfilled" ? turmasResult.value.data : (falhas.push("turmas"), []);
  const beneficiarios =
    beneficiariosResult.status === "fulfilled"
      ? beneficiariosResult.value
      : (falhas.push("beneficiários"), []);
  const categorias =
    categoriasResult.status === "fulfilled"
      ? categoriasResult.value.data
      : (falhas.push("categorias"), []);
  const funcionarios =
    funcionariosResult.status === "fulfilled"
      ? funcionariosResult.value.data
      : (falhas.push("funcionários"), []);
  const indicadoresCampo =
    indicadoresResult.status === "fulfilled"
      ? indicadoresResult.value
      : (falhas.push("supervisões"), null);

  const erroCarregamento =
    falhas.length > 0
      ? `Alguns dados não puderam ser carregados completamente (${falhas.join(", ")}).`
      : null;

  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-500">Carregando detalhes do núcleo…</div>}>
      <DetalhesNucleoView
        nucleo={nucleo}
        turmas={turmas}
        beneficiarios={beneficiarios}
        totalBeneficiarios={beneficiarios.length}
        categorias={categorias}
        funcionarios={funcionarios}
        indicadoresCampo={indicadoresCampo}
        erroCarregamento={erroCarregamento}
      />
    </Suspense>
  );
}
