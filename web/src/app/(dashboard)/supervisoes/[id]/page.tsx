"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, Trash2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge, Button, Card, LinkButton, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import { supervisoesApi, type NucleoApi, type SupervisaoApi } from "@/lib/api/services";
import { formatarData, getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";
import { SupervisaoFotoUpload } from "@/components/supervisoes/SupervisaoFotoUpload";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const avaliacaoLabel: Record<string, string> = {
  otima: "Ótima",
  boa: "Boa",
  regular: "Regular",
  ruim: "Ruim",
  critica: "Crítica",
};

const avaliacaoTone: Record<string, "green" | "sky" | "amber" | "red" | "zinc"> = {
  otima: "green",
  boa: "sky",
  regular: "amber",
  ruim: "amber",
  critica: "red",
};

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

function AvaliacaoItem({
  label,
  valor,
  obs,
}: {
  label: string;
  valor?: string | null;
  obs?: string | null;
}) {
  if (!valor) return null;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-xs text-zinc-500 w-32 shrink-0">{label}</span>
        <Badge tone={avaliacaoTone[valor] ?? "zinc"}>{avaliacaoLabel[valor] ?? valor}</Badge>
      </div>
      {obs && <p className="text-xs text-zinc-400 ml-32 italic">{obs}</p>}
    </div>
  );
}

export default function DetalhesSupervisaoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);
  const idValido = typeof id === "string" && UUID_REGEX.test(id);

  const [modalAcao, setModalAcao] = useState<"finalizar" | "remover" | null>(null);
  const [processando, setProcessando] = useState(false);

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ listar: boolean; editar: boolean; excluir: boolean }>(
    async () => {
      if (authLoading || !userId) return { listar: false, editar: false, excluir: false };
      const sb = createClient();
      const [resListar, resEditar, resExcluir] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "editar" }),
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "excluir" }),
      ]);
      const erroRpc = [resListar.error, resEditar.error, resExcluir.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        editar: Boolean(resEditar.data),
        excluir: Boolean(resExcluir.data),
      };
    },
    [authLoading, userId],
  );

  const podeListar = !authLoading && !loadingPermissoes && Boolean(permissoes?.listar);
  const podeEditar = podeListar && Boolean(permissoes?.editar);
  const podeExcluir = podeListar && Boolean(permissoes?.excluir);

  const {
    data: meusNucleos,
    loading: loadingEscopoCoord,
    error: erroEscopoCoord,
    refetch: refetchEscopoCoord,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar || !isCoordenador) return [];
      return comMensagemErro(() => coordenadoresApi.getMeusNucleos());
    },
    [podeListar, isCoordenador, userId],
  );

  const prontoParaBuscar =
    podeListar && idValido && (!isCoordenador || (!loadingEscopoCoord && !erroEscopoCoord));

  const {
    data: supResultado,
    loading: loadingSup,
    error: erroSup,
    refetch: refetchSup,
  } = useQuery<{ sup: SupervisaoApi | null; naoEncontrado: boolean }>(
    async () => {
      if (!prontoParaBuscar) return { sup: null, naoEncontrado: false };
      try {
        const encontrado = await supervisoesApi.get(id);
        return { sup: encontrado, naoEncontrado: false };
      } catch (err) {
        if (isErroNaoEncontrado(err)) return { sup: null, naoEncontrado: true };
        throw new Error(getMensagemErro(err));
      }
    },
    [prontoParaBuscar, id],
  );

  const sup = supResultado?.sup ?? null;
  const naoEncontrado = !idValido || Boolean(supResultado?.naoEncontrado);

  const nucleoAutorizadoCoord =
    !isCoordenador ||
    !sup?.nucleoId ||
    (meusNucleos ?? []).some((n) => n.id === sup.nucleoId);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroEscopoCoord) refetchEscopoCoord();
    refetchSup();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroEscopoCoord,
    refetchEscopoCoord,
    refetchSup,
  ]);

  const executarAcaoModal = useCallback(async () => {
    if (!sup || !modalAcao) return;
    setProcessando(true);
    try {
      if (modalAcao === "finalizar") {
        await supervisoesApi.finalizar(sup.id);
        toast.success("Supervisão finalizada.");
        setModalAcao(null);
        refetchSup();
      } else {
        await supervisoesApi.remove(sup.id);
        toast.success("Supervisão removida.");
        setModalAcao(null);
        router.push("/supervisoes");
      }
    } catch (err) {
      toast.error(
        getMensagemErro(
          err,
          modalAcao === "finalizar" ? "Erro ao finalizar supervisão." : "Erro ao remover supervisão.",
        ),
      );
    } finally {
      setProcessando(false);
    }
  }, [sup, modalAcao, toast, refetchSup, router]);

  const erroAtual = erroPermissoes || erroEscopoCoord || erroSup;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeListar &&
      idValido &&
      ((isCoordenador && loadingEscopoCoord) || (prontoParaBuscar && loadingSup)));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Supervisão"
          description="Formulário de supervisão ao núcleo"
          actions={<LinkButton href="/supervisoes" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar supervisões.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (loadingDados) {
    return <div className="py-16 text-center text-sm text-zinc-400">Carregando…</div>;
  }

  if (erroAtual) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Supervisão"
          description="Formulário de supervisão ao núcleo"
          actions={<LinkButton href="/supervisoes" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar supervisão: {erroAtual}</span>
            </div>
            <Button
              variant="secondary"
              onClick={refetchTudo}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (naoEncontrado || !sup) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Supervisão não encontrada"
          description="A supervisão informada não existe ou foi removida."
          actions={<LinkButton href="/supervisoes" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <AlertCircle className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>Não foi possível localizar os dados desta supervisão.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!nucleoAutorizadoCoord) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Detalhes da Supervisão"
          description="Formulário de supervisão ao núcleo"
          actions={<LinkButton href="/supervisoes" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Esta supervisão pertence a um núcleo não vinculado ao seu perfil de coordenação.</span>
          </div>
        </Card>
      </div>
    );
  }

  const isFinalizada = sup.status === "finalizada";

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={`Supervisão — ${formatarData(sup.dataSupervisao)}`}
        description={sup.nucleo?.identificacao ?? ""}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href="/supervisoes" variant="secondary">
              Voltar
            </LinkButton>
            {!isFinalizada && podeEditar && (
              <>
                <LinkButton href={`/supervisoes/${id}/editar`} variant="secondary">
                  Editar
                </LinkButton>
                <button
                  type="button"
                  onClick={() => setModalAcao("finalizar")}
                  className="px-4 py-2 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-700 transition-colors cursor-pointer"
                >
                  Finalizar
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Status */}
      <div className="flex items-center gap-3">
        <Badge tone={isFinalizada ? "green" : "amber"}>
          {isFinalizada ? "Finalizada" : "Rascunho"}
        </Badge>
        <span className="text-sm text-zinc-500">
          Coordenador: <strong className="text-zinc-700">{sup.coordenador?.nome ?? "—"}</strong>
        </span>
      </div>

      {/* Identificação */}
      <Card>
        <div className="px-5 py-4 border-b border-zinc-100">
          <h2 className="text-sm font-semibold text-zinc-800">Identificação</h2>
        </div>
        <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-zinc-400">Data</p>
            <p className="font-medium text-zinc-800">{formatarData(sup.dataSupervisao)}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Entrada</p>
            <p className="font-medium text-zinc-800">{sup.horaEntrada}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Saída</p>
            <p className="font-medium text-zinc-800">{sup.horaSaida ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Núcleo</p>
            <p className="font-medium text-zinc-800">{sup.nucleo?.identificacao ?? "—"}</p>
          </div>
        </div>
      </Card>

      {/* Presenças */}
      <Card>
        <div className="px-5 py-4 border-b border-zinc-100">
          <h2 className="text-sm font-semibold text-zinc-800">Presenças</h2>
        </div>
        <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-zinc-400">Beneficiários presentes</p>
            <p className="font-medium text-zinc-800">{sup.beneficiariosPresentes ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Beneficiários esperados</p>
            <p className="font-medium text-zinc-800">{sup.beneficiariosEsperados ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Professor presente</p>
            <p className="font-medium text-zinc-800">
              {sup.professorPresente == null ? "—" : sup.professorPresente ? "Sim" : "Não"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Grade cumprida</p>
            <p className="font-medium text-zinc-800">
              {sup.gradeCumprida == null ? "—" : sup.gradeCumprida ? "Sim" : "Não"}
            </p>
          </div>
          {sup.gradeObservacoes && (
            <div className="col-span-2 md:col-span-4">
              <p className="text-xs text-zinc-400">Obs. da grade</p>
              <p className="text-zinc-700 text-sm">{sup.gradeObservacoes}</p>
            </div>
          )}
        </div>
      </Card>

      {/* Avaliação */}
      {(sup.estruturaAvaliacao || sup.materiaisAvaliacao || sup.uniformesAvaliacao) && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">Avaliação</h2>
          </div>
          <div className="p-5 flex flex-col gap-4">
            <AvaliacaoItem
              label="Estrutura"
              valor={sup.estruturaAvaliacao}
              obs={sup.estruturaObservacoes}
            />
            <AvaliacaoItem
              label="Materiais"
              valor={sup.materiaisAvaliacao}
              obs={sup.materiaisObservacoes}
            />
            <AvaliacaoItem
              label="Uniformes"
              valor={sup.uniformesAvaliacao}
              obs={sup.uniformesObservacoes}
            />
          </div>
        </Card>
      )}

      {/* Registros Oficiais da Supervisão */}
      {(sup.atividadeDesenvolvida || sup.orientacoesProfessor || sup.providenciasNecessarias) && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">Registros da Supervisão</h2>
          </div>
          <div className="p-5 flex flex-col gap-4 text-xs">
            {sup.atividadeDesenvolvida && (
              <div>
                <p className="font-bold text-zinc-700 uppercase tracking-wide mb-0.5">
                  Atividade acompanhada na aula:
                </p>
                <p className="text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                  {sup.atividadeDesenvolvida}
                </p>
              </div>
            )}
            {sup.orientacoesProfessor && (
              <div>
                <p className="font-bold text-zinc-700 uppercase tracking-wide mb-0.5">
                  Orientações repassadas ao professor:
                </p>
                <p className="text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                  {sup.orientacoesProfessor}
                </p>
              </div>
            )}
            {sup.providenciasNecessarias && (
              <div>
                <p className="font-bold text-zinc-700 uppercase tracking-wide mb-0.5">
                  Providências necessárias:
                </p>
                <p className="text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                  {sup.providenciasNecessarias}
                </p>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Observações gerais */}
      {sup.observacoesGerais && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">Observações Gerais</h2>
          </div>
          <p className="p-5 text-sm text-zinc-700 whitespace-pre-line">{sup.observacoesGerais}</p>
        </Card>
      )}

      {/* Upload de Fotos (se rascunho e usuário com edição) */}
      {!isFinalizada && podeEditar && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">Anexar Fotos à Supervisão</h2>
          </div>
          <div className="p-5">
            <SupervisaoFotoUpload
              supervisaoId={id}
              fotosExistentes={sup.fotos}
              onUpdate={() => refetchSup()}
            />
          </div>
        </Card>
      )}

      {/* Galeria de Fotos */}
      {sup.fotos && sup.fotos.length > 0 && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">
              Fotos Registradas ({sup.fotos.length})
            </h2>
          </div>
          <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            {sup.fotos.map((f) => (
              <div key={f.id} className="flex flex-col gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={f.legenda ?? f.categoria}
                  className="rounded-xl object-cover aspect-square w-full border border-zinc-200"
                />
                {f.legenda && (
                  <p className="text-xs text-zinc-400 text-center">{f.legenda}</p>
                )}
                <Badge tone="zinc">{f.categoria}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Ação de remover (somente rascunho e usuário com exclusão) */}
      {!isFinalizada && podeExcluir && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setModalAcao("remover")}
            className="text-xs text-red-500 hover:underline cursor-pointer"
          >
            Remover supervisão
          </button>
        </div>
      )}

      {modalAcao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full shrink-0 ${
                  modalAcao === "finalizar"
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-red-100 text-red-600"
                }`}
              >
                {modalAcao === "finalizar" ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <Trash2 className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {modalAcao === "finalizar" ? "Finalizar Supervisão" : "Remover Supervisão"}
                </h3>
                <p className="text-xs text-zinc-500">
                  {modalAcao === "finalizar"
                    ? "Não será possível editar os registros depois de finalizar."
                    : "Esta ação moverá o rascunho para a lixeira."}
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              {modalAcao === "finalizar"
                ? "Confirmar a finalização desta supervisão?"
                : "Tem certeza que deseja remover esta supervisão?"}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalAcao(null)}
                disabled={processando}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executarAcaoModal}
                disabled={processando}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                  modalAcao === "finalizar"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {processando
                  ? modalAcao === "finalizar"
                    ? "Finalizando…"
                    : "Removendo…"
                  : modalAcao === "finalizar"
                    ? "Confirmar Finalização"
                    : "Confirmar Remoção"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
