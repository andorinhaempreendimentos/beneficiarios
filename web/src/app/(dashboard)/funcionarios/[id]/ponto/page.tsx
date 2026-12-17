"use client";

import { use, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  LogIn,
  LogOut,
  Printer,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  LinkButton,
  PageHeader,
} from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  funcionariosApi,
  registrosPontoApi,
  type FuncionarioApi,
  type NucleoApi,
} from "@/lib/api/services";
import { getDataHojeBrasil, getHoraAgoraBrasil } from "@/lib/dateUtils";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import type { StatusPonto } from "@/lib/types";
import { baixarCsv, getMensagemErro } from "@/lib/utils";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const DIA_JORNADA: Record<string, number> = {
  Domingo: 0,
  Segunda: 1,
  Terça: 2,
  Quarta: 3,
  Quinta: 4,
  Sexta: 5,
  Sábado: 6,
};

const STATUS_PONTO_CONFIG: Record<
  StatusPonto,
  { label: string; tone: "green" | "red" | "amber" | "zinc" | "sky" }
> = {
  presente: { label: "Presente", tone: "green" },
  falta: { label: "Falta", tone: "red" },
  falta_justificada: { label: "Justificada", tone: "amber" },
  folga: { label: "Folga", tone: "zinc" },
  feriado: { label: "Feriado", tone: "sky" },
};

const STATUS_VALIDOS = new Set<StatusPonto>([
  "presente",
  "falta",
  "falta_justificada",
  "folga",
  "feriado",
]);

interface RegistroDia {
  status?: StatusPonto;
  entradaReal?: string;
  saidaReal?: string;
  observacao?: string;
}

interface EdicaoDia {
  status?: StatusPonto;
  entradaReal?: string;
  saidaReal?: string;
  observacao?: string;
}

type PontoRow = Awaited<ReturnType<typeof registrosPontoApi.listByFuncionarioMes>>[number];

function buildIsoMesDia(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function parseHorasMinutos(entrada?: string, saida?: string): number {
  if (!entrada || !saida) return 0;
  const [eh, em] = entrada.split(":").map(Number);
  const [sh, sm] = saida.split(":").map(Number);
  if (Number.isNaN(eh) || Number.isNaN(em) || Number.isNaN(sh) || Number.isNaN(sm)) return 0;
  const minutos = sh * 60 + sm - (eh * 60 + em);
  return minutos > 0 ? minutos : 0;
}

function formatarMinutos(minutos: number): string {
  if (minutos <= 0) return "—";
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${h}h${m > 0 ? String(m).padStart(2, "0") : ""}`;
}

function agruparRegistrosPorData(rows: PontoRow[]): Record<string, RegistroDia> {
  const porData = new Map<string, PontoRow[]>();
  for (const r of rows) {
    const lista = porData.get(r.data) ?? [];
    lista.push(r);
    porData.set(r.data, lista);
  }

  const resultado: Record<string, RegistroDia> = {};
  for (const [data, itens] of porData.entries()) {
    const entradaRow = itens.find((i) => i.tipo === "entrada");
    const saidaRow = itens.find((i) => i.tipo === "saida");

    const rawStatus = (entradaRow?.status || saidaRow?.status || "").trim();
    const statusNorm: StatusPonto =
      rawStatus === "ok" || rawStatus === "presente"
        ? "presente"
        : STATUS_VALIDOS.has(rawStatus as StatusPonto)
          ? (rawStatus as StatusPonto)
          : "presente";

    const entradaReal =
      entradaRow && (entradaRow.hora !== "00:00:00" || statusNorm === "presente")
        ? entradaRow.hora.slice(0, 5)
        : undefined;
    const saidaReal =
      saidaRow && (saidaRow.hora !== "00:00:00" || statusNorm === "presente")
        ? saidaRow.hora.slice(0, 5)
        : undefined;

    const obsUnicas = Array.from(
      new Set(itens.map((i) => i.observacao?.trim()).filter((v): v is string => Boolean(v))),
    );

    const statusFinal: StatusPonto =
      entradaReal || saidaReal
        ? rawStatus === "ok" || rawStatus === ""
          ? "presente"
          : statusNorm
        : statusNorm;

    resultado[data] = {
      status: statusFinal,
      entradaReal,
      saidaReal,
      observacao: obsUnicas.join(" | "),
    };
  }

  return resultado;
}

export default function FolhaPontoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const isCoordenador = Boolean(user?.isCoordenador);

  const hojeIso = getDataHojeBrasil();
  const [anoHojeStr, mesHojeStr] = hojeIso.split("-");
  const anoHoje = Number(anoHojeStr);
  const mesHoje = Number(mesHojeStr);

  const [ano, setAno] = useState(anoHoje);
  const [mes, setMes] = useState(mesHoje);
  const mesKey = `${ano}-${mes}`;

  const [edicoesMes, setEdicoesMes] = useState<{ key: string; map: Record<string, EdicaoDia> }>({
    key: mesKey,
    map: {},
  });
  const [navegacaoPendente, setNavegacaoPendente] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [registrandoBatida, setRegistrandoBatida] = useState(false);
  const [batidaRegistrada, setBatidaRegistrada] = useState<string | null>(null);
  const [salvoMsg, setSalvoMsg] = useState(false);

  const { data: permissoesData, loading: loadingPermissoes } = useQuery<{
    criar: boolean;
    editar: boolean;
  }>(
    async () => {
      if (authLoading || !user) return { criar: false, editar: false };
      const sb = createClient();
      const [resCriar, resEditar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "ponto", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "ponto", p_acao: "editar" }),
      ]);
      return {
        criar: Boolean(resCriar.data),
        editar: Boolean(resEditar.data),
      };
    },
    [authLoading, user],
  );

  const podeCriarPonto = !authLoading && !loadingPermissoes && Boolean(permissoesData?.criar);
  const podeEditarPonto = !authLoading && !loadingPermissoes && Boolean(permissoesData?.editar);

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );

  const {
    data: funcionario,
    loading: loadingFuncionario,
    error: erroFuncionario,
    refetch: refetchFuncionario,
  } = useQuery<FuncionarioApi>(() => funcionariosApi.get(id), [id]);

  const {
    data: registrosRawMes,
    loading: loadingRegistros,
    error: erroRegistros,
    refetch: refetchRegistros,
  } = useQuery<PontoRow[]>(() => registrosPontoApi.listByFuncionarioMes(id, ano, mes), [id, ano, mes]);

  const { data: registrosRawHoje, refetch: refetchHoje } = useQuery<PontoRow[]>(
    () => registrosPontoApi.listByFuncionarioMes(id, anoHoje, mesHoje),
    [id, anoHoje, mesHoje],
  );

  const meusNucleosSet = useMemo(() => new Set((meusNucleos ?? []).map((n) => n.id)), [meusNucleos]);
  const coordenadorSemAcesso =
    !authLoading &&
    isCoordenador &&
    !loadingMeusNucleos &&
    !loadingFuncionario &&
    Boolean(funcionario) &&
    (!funcionario?.nucleoId || !meusNucleosSet.has(funcionario.nucleoId));

  const registrosBancoMes = useMemo(
    () => agruparRegistrosPorData(registrosRawMes ?? []),
    [registrosRawMes],
  );
  const registrosBancoHoje = useMemo(
    () => agruparRegistrosPorData(registrosRawHoje ?? []),
    [registrosRawHoje],
  );

  const edicoesAtuais = useMemo(
    () => (edicoesMes.key === mesKey ? edicoesMes.map : {}),
    [edicoesMes, mesKey],
  );
  const diasEditadosCount = Object.keys(edicoesAtuais).length;

  const totalDiasMes = useMemo(() => new Date(ano, mes, 0).getDate(), [ano, mes]);

  const linhasMes = useMemo(() => {
    const lista = [];
    for (let d = 1; d <= totalDiasMes; d++) {
      const iso = buildIsoMesDia(ano, mes, d);
      const date = new Date(ano, mes - 1, d);
      const diaSemana = date.getDay();
      const abrevDia = DIAS_SEMANA[diaSemana];
      const isFinalSemana = diaSemana === 0 || diaSemana === 6;
      const futuro = iso > hojeIso;

      const diaJornada = funcionario?.jornada?.find((j) => DIA_JORNADA[j.dia] === diaSemana);
      const diaUtil = diaJornada?.trabalha ?? false;

      const banco = registrosBancoMes[iso];
      const rascunho = edicoesAtuais[iso];

      const entradaReal = rascunho?.entradaReal !== undefined ? rascunho.entradaReal : banco?.entradaReal;
      const saidaReal = rascunho?.saidaReal !== undefined ? rascunho.saidaReal : banco?.saidaReal;
      const observacao = rascunho?.observacao !== undefined ? rascunho.observacao : (banco?.observacao ?? "");
      const statusDefault: StatusPonto = diaUtil && !futuro ? "falta" : "folga";
      const status = rascunho?.status ?? banco?.status ?? statusDefault;

      const saidaPendente = status === "presente" && Boolean(entradaReal) && !saidaReal;
      const minutos = status === "presente" ? parseHorasMinutos(entradaReal, saidaReal) : 0;

      lista.push({
        dia: d,
        iso,
        abrevDia,
        isFinalSemana,
        futuro,
        status,
        entradaReal,
        saidaReal,
        observacao,
        saidaPendente,
        minutos,
      });
    }
    return lista;
  }, [ano, mes, totalDiasMes, hojeIso, funcionario, registrosBancoMes, edicoesAtuais]);

  const totais = useMemo(() => {
    let presentes = 0;
    let saidasPendentes = 0;
    let faltas = 0;
    let justificadas = 0;
    let horas = 0;

    for (const item of linhasMes) {
      if (item.futuro) continue;
      if (item.status === "presente") {
        presentes++;
        if (item.saidaPendente) saidasPendentes++;
        horas += item.minutos;
      } else if (item.status === "falta") {
        faltas++;
      } else if (item.status === "falta_justificada") {
        justificadas++;
      }
    }

    return {
      presentes,
      saidasPendentes,
      faltas,
      justificadas,
      totalHorasStr: `${Math.floor(horas / 60)}h${String(horas % 60).padStart(2, "0")}`,
    };
  }, [linhasMes]);

  const regHoje = registrosBancoHoje[hojeIso];
  const tipoBatida: "entrada" | "saida" =
    regHoje?.entradaReal && !regHoje?.saidaReal ? "saida" : "entrada";

  function atualizarEdicaoDia(data: string, patch: EdicaoDia, fallbackItem?: RegistroDia) {
    setSalvoMsg(false);
    setEdicoesMes((prev) => {
      const atualMap = prev.key === mesKey ? prev.map : {};
      const existente = atualMap[data] ?? {};
      const proximo: EdicaoDia = { ...existente, ...patch };

      if (
        (patch.entradaReal || patch.saidaReal) &&
        !patch.status &&
        (existente.status ?? fallbackItem?.status) !== "presente"
      ) {
        proximo.status = "presente";
      }

      return {
        key: mesKey,
        map: {
          ...atualMap,
          [data]: proximo,
        },
      };
    });
  }

  function aplicarMudancaMes(delta: number) {
    setSalvoMsg(false);
    setNavegacaoPendente(null);
    let novoMes = mes + delta;
    let novoAno = ano;
    if (novoMes > 12) {
      novoMes = 1;
      novoAno++;
    }
    if (novoMes < 1) {
      novoMes = 12;
      novoAno--;
    }
    const proximaKey = `${novoAno}-${novoMes}`;
    setMes(novoMes);
    setAno(novoAno);
    setEdicoesMes({ key: proximaKey, map: {} });
  }

  function tentarNavegarMes(delta: number) {
    if (diasEditadosCount > 0) {
      setNavegacaoPendente(delta);
      return;
    }
    aplicarMudancaMes(delta);
  }

  async function baterPonto() {
    if (!podeCriarPonto || registrandoBatida || !funcionario) return;
    const hora = getHoraAgoraBrasil();
    setSalvoMsg(false);
    setRegistrandoBatida(true);
    try {
      await registrosPontoApi.salvar(id, [
        {
          data: hojeIso,
          status: "presente",
          ...(tipoBatida === "entrada" ? { entrada: hora } : { saida: hora }),
        },
      ]);
      setBatidaRegistrada(hora);
      toast.success(`Ponto de ${tipoBatida} registrado: ${hora}`);
      refetchHoje();
      if (ano === anoHoje && mes === mesHoje) {
        refetchRegistros();
      }
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao salvar batida de ponto."));
    } finally {
      setRegistrandoBatida(false);
    }
  }

  async function salvarEdicoes() {
    if (!podeEditarPonto || diasEditadosCount === 0) return;
    setSalvando(true);
    try {
      const registrosParaSalvar = linhasMes
        .filter((item) => Boolean(edicoesAtuais[item.iso]))
        .map((item) => ({
          data: item.iso,
          entrada: item.entradaReal || undefined,
          saida: item.saidaReal || undefined,
          status: item.status,
          observacao: item.observacao,
        }));

      await registrosPontoApi.salvar(id, registrosParaSalvar);
      setSalvoMsg(true);
      setEdicoesMes({ key: mesKey, map: {} });
      toast.success(`${registrosParaSalvar.length} registro(s) salvo(s) com sucesso.`);
      refetchRegistros();
      if (ano === anoHoje && mes === mesHoje) {
        refetchHoje();
      }
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao salvar alterações da folha de ponto."));
    } finally {
      setSalvando(false);
    }
  }

  function exportarCsvFolha() {
    if (!funcionario) return;
    const headers = ["Dia", "Semana", "Status", "Entrada", "Saída", "Total", "Observações"];
    const linhas = linhasMes.map((item) => [
      `${String(item.dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`,
      item.abrevDia,
      item.futuro
        ? "Futuro"
        : item.saidaPendente
          ? "Presente (saída pendente)"
          : STATUS_PONTO_CONFIG[item.status].label,
      item.entradaReal ?? "",
      item.saidaReal ?? "",
      item.saidaPendente ? "Saída pendente" : formatarMinutos(item.minutos),
      item.observacao,
    ]);
    baixarCsv(
      `ponto-${funcionario.matricula || id.slice(0, 8)}-${ano}-${String(mes).padStart(2, "0")}.csv`,
      headers,
      linhas,
    );
    toast.success("Folha de ponto exportada em CSV!");
  }

  if (authLoading || loadingFuncionario || (isCoordenador && loadingMeusNucleos)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Folha de Ponto"
          actions={
            <LinkButton href={`/funcionarios/${id}`} variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-8 text-center text-sm text-zinc-400">Carregando folha de ponto…</Card>
      </div>
    );
  }

  if (erroFuncionario || erroMeusNucleos || !funcionario) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Folha de Ponto"
          actions={
            <LinkButton href="/funcionarios" variant="outline">
              Voltar para funcionários
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {erroFuncionario || erroMeusNucleos || "Funcionário não encontrado ou excluído."}
              </span>
            </div>
            <Button variant="secondary" onClick={refetchFuncionario} className="cursor-pointer">
              <RotateCcw className="h-4 w-4" />
              Tentar novamente
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (coordenadorSemAcesso) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Folha de Ponto"
          actions={
            <LinkButton href="/funcionarios" variant="outline">
              Voltar para funcionários
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Sem permissão para visualizar a folha de ponto deste funcionário.</span>
          </div>
        </Card>
      </div>
    );
  }

  const podeBaterHoje = podeCriarPonto && funcionario.status !== "demitido";
  const [anoH, mesH, diaH] = hojeIso.split("-").map(Number);
  const dataHojeFormatada = new Date(anoH, mesH - 1, diaH).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Folha de Ponto — ${funcionario.nomeCompleto}`}
        description={[funcionario.funcao, funcionario.matricula ? `Mat. ${funcionario.matricula}` : null]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              variant="outline"
              onClick={exportarCsvFolha}
              disabled={loadingRegistros}
              className="cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Exportar CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()} className="cursor-pointer">
              <Printer className="h-4 w-4" />
              Imprimir / PDF
            </Button>
            <LinkButton href={`/funcionarios/${id}`} variant="outline">
              Voltar ao funcionário
            </LinkButton>
          </div>
        }
      />

      {podeBaterHoje && (
        <div className="rounded-3xl bg-gradient-to-br from-sky-900 via-sky-800 to-indigo-900 p-6 text-white shadow-2xl border border-sky-700/40 print:hidden">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-2 w-fit rounded-full bg-sky-400/20 px-3.5 py-1 text-xs font-bold text-sky-200 backdrop-blur-md border border-sky-300/30">
                HOJE — {dataHojeFormatada.toUpperCase()}
              </span>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-2 tracking-tight">
                {tipoBatida === "entrada" && !regHoje?.saidaReal && "Registrar Horário de Entrada"}
                {tipoBatida === "saida" && !regHoje?.saidaReal && "Registrar Horário de Saída"}
                {regHoje?.entradaReal && regHoje?.saidaReal && "Jornada de Hoje Concluída"}
              </h2>

              <p className="text-sm text-sky-100/90 leading-relaxed max-w-xl mt-1">
                {!regHoje?.entradaReal &&
                  "Clique no botão ao lado para confirmar o horário de entrada de hoje."}
                {regHoje?.entradaReal && !regHoje?.saidaReal && (
                  <>
                    Entrada registrada às{" "}
                    <span className="font-mono font-bold text-white bg-white/20 px-2 py-0.5 rounded">
                      {regHoje.entradaReal}
                    </span>
                    . Clique no botão ao lado ao finalizar a jornada para registrar a saída.
                  </>
                )}
                {regHoje?.entradaReal && regHoje?.saidaReal && (
                  <>
                    Entrada (<span className="font-mono font-bold text-white">{regHoje.entradaReal}</span>) e saída (
                    <span className="font-mono font-bold text-white">{regHoje.saidaReal}</span>) registradas para hoje.
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-col items-center md:items-end justify-center shrink-0 gap-2">
              {!regHoje?.saidaReal && (
                <button
                  type="button"
                  onClick={baterPonto}
                  disabled={registrandoBatida}
                  className={`group relative flex items-center justify-center gap-3 rounded-2xl px-8 py-5 text-lg font-extrabold text-white shadow-xl transition-all active:scale-95 disabled:opacity-60 cursor-pointer ${
                    tipoBatida === "entrada"
                      ? "bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 shadow-emerald-950/40 ring-4 ring-emerald-400/30"
                      : "bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-950/40 ring-4 ring-amber-400/30"
                  }`}
                >
                  {tipoBatida === "entrada" ? (
                    <>
                      <LogIn className="h-7 w-7 transition-transform group-hover:scale-110" />
                      <span>{registrandoBatida ? "REGISTRANDO..." : "MARCAR PONTO DE ENTRADA"}</span>
                    </>
                  ) : (
                    <>
                      <LogOut className="h-7 w-7 transition-transform group-hover:scale-110" />
                      <span>{registrandoBatida ? "REGISTRANDO..." : "MARCAR PONTO DE SAÍDA"}</span>
                    </>
                  )}
                </button>
              )}

              {regHoje?.entradaReal && regHoje?.saidaReal && (
                <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 px-6 py-4 text-emerald-200 font-bold backdrop-blur-md">
                  <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  <span>PONTO DE HOJE COMPLETO</span>
                </div>
              )}

              {batidaRegistrada && (
                <span className="text-xs text-emerald-300 font-medium">
                  Última confirmação às {batidaRegistrada}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => tentarNavegarMes(-1)}
              className="rounded p-1 hover:bg-zinc-100 cursor-pointer print:hidden"
              title="Mês anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <p className="min-w-[160px] text-center text-lg font-semibold text-zinc-900">
              {MESES[mes - 1]} {ano}
            </p>
            <button
              type="button"
              onClick={() => tentarNavegarMes(1)}
              disabled={ano === anoHoje && mes === mesHoje}
              className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer print:hidden"
              title="Próximo mês"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-green-600 font-medium">{totais.presentes} dia(s) trabalhado(s)</span>
            {totais.saidasPendentes > 0 && (
              <span className="text-amber-600 font-medium">
                {totais.saidasPendentes} sem saída
              </span>
            )}
            <span className="text-red-500 font-medium">{totais.faltas} falta(s)</span>
            <span className="text-amber-600 font-medium">{totais.justificadas} justif.</span>
            <Badge tone="zinc">{totais.totalHorasStr} trabalhadas</Badge>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-zinc-700">Registro diário</h3>
          {diasEditadosCount > 0 && (
            <span className="text-xs font-medium text-amber-600 print:hidden">
              {diasEditadosCount} dia(s) com alterações não salvas
            </span>
          )}
        </CardHeader>

        {erroRegistros && (
          <div className="mx-5 my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar registros de ponto: {erroRegistros}</span>
            </div>
            <Button variant="secondary" onClick={refetchRegistros} className="cursor-pointer">
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        )}

        {loadingRegistros ? (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando registros…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-3 w-10">#</th>
                  <th className="px-4 py-3">Dia</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Entrada</th>
                  <th className="px-4 py-3">Saída</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Obs.</th>
                </tr>
              </thead>
              <tbody>
                {linhasMes.map((item) => {
                  const cfg = STATUS_PONTO_CONFIG[item.status];
                  const podeEditarDia = podeEditarPonto && !item.futuro;
                  const regDiaAtual = {
                    status: item.status,
                    entradaReal: item.entradaReal,
                    saidaReal: item.saidaReal,
                    observacao: item.observacao,
                  };

                  return (
                    <tr
                      key={item.iso}
                      className={`border-b border-zinc-100 last:border-0 ${
                        item.isFinalSemana ? "bg-zinc-50" : "hover:bg-zinc-50"
                      } ${item.futuro ? "opacity-40" : ""}`}
                    >
                      <td className="px-4 py-2.5 text-zinc-400 tabular-nums">{item.dia}</td>
                      <td className="px-4 py-2.5 font-medium text-zinc-700">{item.abrevDia}</td>
                      <td className="px-4 py-2.5">
                        {podeEditarDia ? (
                          <div className="flex flex-col gap-1">
                            <select
                              value={item.status}
                              onChange={(e) =>
                                atualizarEdicaoDia(
                                  item.iso,
                                  { status: e.target.value as StatusPonto },
                                  regDiaAtual,
                                )
                              }
                              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 focus:border-sky-500 focus:outline-none cursor-pointer"
                            >
                              {(Object.keys(STATUS_PONTO_CONFIG) as StatusPonto[]).map((st) => (
                                <option key={st} value={st}>
                                  {STATUS_PONTO_CONFIG[st].label}
                                </option>
                              ))}
                            </select>
                            {item.saidaPendente && (
                              <span className="text-[10px] font-semibold text-amber-600">
                                Saída pendente
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={cfg.tone}>{cfg.label}</Badge>
                            {item.saidaPendente && (
                              <Badge tone="amber">Saída pendente</Badge>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {podeEditarDia ? (
                          <input
                            type="time"
                            value={item.entradaReal ?? ""}
                            onChange={(e) =>
                              atualizarEdicaoDia(
                                item.iso,
                                { entradaReal: e.target.value },
                                regDiaAtual,
                              )
                            }
                            className="w-28 rounded border border-zinc-200 px-2 py-1 text-xs focus:border-sky-400 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono text-xs text-zinc-700">
                            {item.entradaReal || "—"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {podeEditarDia ? (
                          <input
                            type="time"
                            value={item.saidaReal ?? ""}
                            onChange={(e) =>
                              atualizarEdicaoDia(
                                item.iso,
                                { saidaReal: e.target.value },
                                regDiaAtual,
                              )
                            }
                            className="w-28 rounded border border-zinc-200 px-2 py-1 text-xs focus:border-sky-400 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono text-xs text-zinc-700">
                            {item.saidaReal || "—"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-zinc-600 tabular-nums">
                        {item.saidaPendente ? (
                          <span className="text-xs font-medium text-amber-600">Pendente</span>
                        ) : (
                          formatarMinutos(item.minutos)
                        )}
                      </td>

                      <td className="px-4 py-2.5">
                        {item.observacao.toLowerCase().includes("retroativa") && !podeEditarDia ? (
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex w-fit items-center rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">
                              Aprovação Retroativa
                            </span>
                            <span className="text-xs text-zinc-500">{item.observacao}</span>
                          </div>
                        ) : podeEditarDia ? (
                          <input
                            type="text"
                            value={item.observacao}
                            onChange={(e) =>
                              atualizarEdicaoDia(
                                item.iso,
                                { observacao: e.target.value },
                                regDiaAtual,
                              )
                            }
                            placeholder="—"
                            className="w-56 rounded border border-zinc-200 px-2 py-1 text-xs focus:border-sky-400 focus:outline-none"
                          />
                        ) : (
                          <span className="text-xs text-zinc-600">{item.observacao || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {podeEditarPonto && (
        <div className="flex justify-end gap-3 print:hidden">
          {salvoMsg && (
            <span className="self-center text-sm text-green-600">Ponto salvo com sucesso.</span>
          )}
          <Button
            onClick={salvarEdicoes}
            variant="primary"
            disabled={salvando || diasEditadosCount === 0}
            className="cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {salvando
              ? "Salvando..."
              : `Salvar ponto${diasEditadosCount > 0 ? ` (${diasEditadosCount})` : ""}`}
          </Button>
        </div>
      )}

      {navegacaoPendente !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <h3 className="text-base font-bold text-zinc-900">Alterações não salvas</h3>
            <p className="text-sm text-zinc-600">
              Você editou {diasEditadosCount} dia(s) neste mês. Se mudar de mês agora, essas
              alterações serão descartadas.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setNavegacaoPendente(null)}
                className="cursor-pointer"
              >
                Continuar editando
              </Button>
              <Button
                variant="primary"
                onClick={() => aplicarMudancaMes(navegacaoPendente)}
                className="cursor-pointer"
              >
                Descartar e mudar de mês
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
