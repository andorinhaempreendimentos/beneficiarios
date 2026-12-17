import { PageHeader } from "@/components/ui";
import { FuncoesManager } from "@/components/funcionarios/FuncoesManager";
import { funcoesApi, type FuncaoApi } from "@/lib/api/services";
import { getMensagemErro } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function FuncoesPage() {
  let funcoes: FuncaoApi[] = [];
  let erroInicial: string | null = null;

  try {
    funcoes = await funcoesApi.list();
  } catch (err: unknown) {
    erroInicial = getMensagemErro(err, "Não foi possível carregar as funções.");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Funções de Pessoal"
        description="Gestão e cadastro de cargos / funções para a equipe de funcionários"
      />
      <FuncoesManager inicialFuncoes={funcoes} erroInicial={erroInicial} />
    </div>
  );
}
