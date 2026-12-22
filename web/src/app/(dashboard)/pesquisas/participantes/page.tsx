"use client";

import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { dbService, encodeMatricula, type Pesquisa } from "@/services/pesquisasDb";
import { CoexyService, type MetaTemplate } from "@/services/coexy";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import {
  FiltrosPublicoPanel,
  type CatalogosFiltrosPesquisa,
} from "@/components/pesquisas/FiltrosPublicoPanel";
import { CoexyTemplateSelector } from "@/components/pesquisas/CoexyTemplateSelector";
import type {
  CoexyTemplateParamMap,
  FiltrosPublicoPesquisa,
  MensagemTemplatePesquisa,
  OpcoesFiltrosPublico,
  PublicoPesquisaItem,
} from "@/lib/coexy/types";
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  History,
  MessageSquare,
  Send,
  Users,
  X,
} from "lucide-react";

const EMPTY_CATALOGOS: CatalogosFiltrosPesquisa = {
  objetos: [],
  regioes: [],
  nucleos: [],
  atividades: [],
  grupos: [],
  faixasEtarias: [],
  funcoes: [],
  pesquisas: [],
};

export default function ParticipantesPesquisaPage() {
  const { t } = useDicionario();

  const [catalogos, setCatalogos] = useState<CatalogosFiltrosPesquisa>(EMPTY_CATALOGOS);
  const [pesquisas, setPesquisas] = useState<Pesquisa[]>([]);
  const [mensagensRapidas, setMensagensRapidas] = useState<MensagemTemplatePesquisa[]>([]);
  const [metaTemplates, setMetaTemplates] = useState<MetaTemplate[]>([]);
  const [carregandoTemplates, setCarregandoTemplates] = useState(false);

  const [filtros, setFiltros] = useState<FiltrosPublicoPesquisa>({
    tipos: ["beneficiario"],
  });
  const [opcoes, setOpcoes] = useState<OpcoesFiltrosPublico | undefined>();
  const [items, setItems] = useState<PublicoPesquisaItem[]>([]);
  const [resumo, setResumo] = useState({
    total: 0,
    respondidos: 0,
    pendentes: 0,
    comTelefone: 0,
    janela24hAbertas: 0,
    notificados: 0,
    lidos: 0,
    taxaAdesao: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [offset, setOffset] = useState(0);
  const PAGE_SIZE = 50;

  // Histórico individual
  const [timelineItem, setTimelineItem] = useState<PublicoPesquisaItem | null>(null);
  const [eventosTimeline, setEventosTimeline] = useState<any[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  // Envio individual Coexy
  const [envioItem, setEnvioItem] = useState<PublicoPesquisaItem | null>(null);
  const [pesquisaEnvioId, setPesquisaEnvioId] = useState("");
  const [modoEnvio, setModoEnvio] = useState<"template" | "text">("template");
  const [msgLivre, setMsgLivre] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplLang, setTplLang] = useState("pt_BR");
  const [tplParams, setTplParams] = useState<CoexyTemplateParamMap[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [feedbackEnvio, setFeedbackEnvio] = useState<{ ok: boolean; msg: string } | null>(null);

  const carregarMetaTemplates = async () => {
    setCarregandoTemplates(true);
    try {
      const lista = await CoexyService.listTemplates();
      setMetaTemplates(lista);
    } catch {
      // ignora se não configurado
    } finally {
      setCarregandoTemplates(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const [cats, pesqs, tpls] = await Promise.all([
          dbService.getCatalogosFiltros(),
          dbService.getPesquisas(),
          dbService.getMensagensTemplates(),
        ]);
        setCatalogos(cats);
        setPesquisas(pesqs);
        setMensagensRapidas(tpls);
        carregarMetaTemplates();
      } catch (err) {
        console.error(err);
      }
    })();
  }, []);

  const carregarPublico = async (novoOffset = offset, incluirOpcoes = !opcoes) => {
    setLoading(true);
    try {
      const res = await fetch("/api/pesquisas/publico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filtros,
          limit: PAGE_SIZE,
          offset: novoOffset,
          incluirOpcoes,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setItems(data.items || []);
        if (data.resumo) setResumo(data.resumo);
        if (data.opcoes) setOpcoes(data.opcoes);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setOffset(0);
    const timer = setTimeout(() => {
      carregarPublico(0, !opcoes);
    }, 250);
    return () => clearTimeout(timer);
  }, [filtros]);

  const handleExportar = async () => {
    setExportando(true);
    try {
      const res = await fetch("/api/pesquisas/publico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filtros, limit: 5000, offset: 0 }),
      });
      const data = await res.json();
      const rows = (data.items || []).map((i: PublicoPesquisaItem) => ({
        Tipo: i.tipo,
        Nome: i.nome,
        Matricula: i.matricula || "",
        CPF: i.cpf || "",
        Telefone: i.telefone || "",
        Email: i.email || "",
        [t("objeto", "Objeto")]: i.objetoNome || "",
        Regiao: i.regiaoNome || "",
        [t("local", "Núcleo")]: i.nucleoNome || "",
        [t("turma", "Turma", true)]: i.grupoNomes.join(", "),
        [t("atividade", "Atividade", true)]: i.atividadeNomes.join(", "),
        Funcao: i.funcaoNome || "",
        Idade: i.idade ?? "",
        Sexo: i.sexo || "",
        Cidade: i.cidade || "",
        Estado: i.estado || "",
        Respondeu: i.respondeu ? "Sim" : "Não",
        WhatsApp: i.statusWhatsapp,
        Janela24h: i.janela24hAberta ? "Aberta" : "Fechada",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Publico");
      XLSX.writeFile(wb, "publico_pesquisas.xlsx");
    } finally {
      setExportando(false);
    }
  };

  const abrirHistorico = async (item: PublicoPesquisaItem) => {
    setTimelineItem(item);
    setLoadingTimeline(true);
    setEventosTimeline([]);
    try {
      const res = await fetch(
        `/api/pesquisas/publico/historico?id=${encodeURIComponent(item.id)}&tipo=${encodeURIComponent(item.tipo)}`
      );
      const data = await res.json();
      setEventosTimeline(data.eventos || []);
    } finally {
      setLoadingTimeline(false);
    }
  };

  const abrirEnvioIndividual = (item: PublicoPesquisaItem) => {
    setEnvioItem(item);
    setPesquisaEnvioId(filtros.pesquisaId || pesquisas[0]?.id || "");
    setModoEnvio(item.janela24hAberta ? "text" : "template");
    setMsgLivre("");
    setFeedbackEnvio(null);
  };

  const handleEnviarIndividual = async () => {
    if (!envioItem || !envioItem.telefone) {
      setFeedbackEnvio({ ok: false, msg: "Contato sem telefone válido." });
      return;
    }
    const pesq = pesquisas.find((p) => p.id === pesquisaEnvioId);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const linkPessoa = pesq?.token
      ? envioItem.tipo === "beneficiario" && envioItem.matricula
        ? `${origin}/r/${pesq.token}?m=${encodeMatricula(envioItem.matricula)}`
        : `${origin}/r/${pesq.token}`
      : origin;

    setEnviando(true);
    setFeedbackEnvio(null);
    try {
      if (modoEnvio === "text") {
        const res = await CoexyService.enviarMensagem({
          telefone: envioItem.telefone,
          modo: "text",
          tipoDestinatario: envioItem.tipo,
          beneficiarioId: envioItem.tipo === "beneficiario" ? envioItem.id : undefined,
          funcionarioId: envioItem.tipo !== "beneficiario" ? envioItem.id : undefined,
          destinatarioNome: envioItem.nome,
          pesquisaId: pesq?.id,
          objetoId: envioItem.objetoId || pesq?.objeto_id || undefined,
          textBody: msgLivre,
        });
        setFeedbackEnvio({
          ok: res.sucesso,
          msg: res.sucesso ? "Mensagem enviada com sucesso!" : res.erro || "Erro ao enviar.",
        });
      } else {
        const tpl = metaTemplates.find((m) => m.name === tplName && m.language === tplLang);
        if (!tpl) {
          setFeedbackEnvio({ ok: false, msg: "Selecione um modelo aprovado." });
          return;
        }
        const bodyParameters = CoexyService.montarParametrosTemplate(
          tpl,
          tplParams,
          envioItem,
          linkPessoa,
          envioItem.objetoNome || "",
          pesq?.titulo || ""
        );
        const res = await CoexyService.enviarMensagem({
          telefone: envioItem.telefone,
          modo: "template",
          tipoDestinatario: envioItem.tipo,
          beneficiarioId: envioItem.tipo === "beneficiario" ? envioItem.id : undefined,
          funcionarioId: envioItem.tipo !== "beneficiario" ? envioItem.id : undefined,
          destinatarioNome: envioItem.nome,
          pesquisaId: pesq?.id,
          objetoId: envioItem.objetoId || pesq?.objeto_id || undefined,
          template: { name: tpl.name, language: tpl.language, bodyParameters },
        });
        setFeedbackEnvio({
          ok: res.sucesso,
          msg: res.sucesso ? "Modelo enviado com sucesso!" : res.erro || "Erro ao enviar.",
        });
      }
      carregarPublico(offset, false);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Público das Pesquisas</h1>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-0.5">
              Dados ao vivo de {t("beneficiario", "Beneficiário", true).toLowerCase()}, funcionários e coordenadores com filtros completos.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportar}
          disabled={exportando || resumo.total === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Download className="h-4 w-4 text-emerald-600" />
          {exportando ? "Exportando..." : "Exportar Excel"}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-bold uppercase text-zinc-500">Total filtrado</p>
          <p className="text-2xl font-black mt-1">{resumo.total}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-bold uppercase text-emerald-600">Respondidos</p>
          <p className="text-2xl font-black mt-1 text-emerald-600">
            {resumo.respondidos}{" "}
            <span className="text-xs font-semibold">({resumo.taxaAdesao}%)</span>
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-bold uppercase text-amber-600">Pendentes</p>
          <p className="text-2xl font-black mt-1 text-amber-600">{resumo.pendentes}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-bold uppercase text-sky-600">Com telefone</p>
          <p className="text-2xl font-black mt-1 text-sky-600">{resumo.comTelefone}</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-bold uppercase text-indigo-600">Janela 24h aberta</p>
          <p className="text-2xl font-black mt-1 text-indigo-600">{resumo.janela24hAbertas}</p>
        </div>
      </div>

      {/* Painel completo de filtros */}
      <FiltrosPublicoPanel
        filtros={filtros}
        onChange={setFiltros}
        catalogos={catalogos}
        opcoes={opcoes}
      />

      {/* Tabela */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-sm text-zinc-500">
            Nenhum registro encontrado para os filtros aplicados.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <th className="p-3 pl-5">Pessoa</th>
                    <th className="p-3">Tipo / Vínculo</th>
                    <th className="p-3">Contato</th>
                    <th className="p-3">Pesquisa</th>
                    <th className="p-3">WhatsApp</th>
                    <th className="p-3 pr-5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {items.map((item) => (
                    <tr key={item.chave} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">
                      <td className="p-3 pl-5">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{item.nome}</p>
                        <p className="text-[11px] text-zinc-500">
                          {item.matricula ? `Mat.: ${item.matricula}` : item.funcaoNome || "—"}
                        </p>
                      </td>
                      <td className="p-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold uppercase mb-1">
                          {item.tipo === "beneficiario"
                            ? t("beneficiario", "Beneficiário")
                            : item.tipo === "coordenador"
                            ? "Coordenador"
                            : "Funcionário"}
                        </span>
                        <p className="text-[11px] text-zinc-500 truncate max-w-[200px]">
                          {item.nucleoNome || item.objetoNome || "—"}
                        </p>
                      </td>
                      <td className="p-3">
                        {item.telefone ? (
                          <span className="font-mono text-[11px]">
                            {item.telefone}
                            {item.telefoneOrigem === "responsavel" && (
                              <span className="text-[10px] text-zinc-400 ml-1">(Resp.)</span>
                            )}
                          </span>
                        ) : (
                          <span className="italic text-zinc-400">Sem telefone</span>
                        )}
                        {item.janela24hAberta && (
                          <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                            Janela 24h aberta
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {item.respondeu ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
                            <CheckCircle2 className="h-3 w-3" /> Respondido
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-semibold">
                            <Clock className="h-3 w-3" /> Pendente
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            item.statusWhatsapp === "lido"
                              ? "bg-sky-500/10 text-sky-700 dark:text-sky-400"
                              : item.statusWhatsapp === "entregue"
                              ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400"
                              : item.statusWhatsapp === "erro"
                              ? "bg-red-500/10 text-red-700 dark:text-red-400"
                              : item.statusWhatsapp === "enviado"
                              ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                              : "text-zinc-400"
                          }`}
                        >
                          {item.statusWhatsapp === "lido" || item.statusWhatsapp === "entregue" ? (
                            <CheckCheck className="h-3 w-3" />
                          ) : item.statusWhatsapp === "erro" ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : null}
                          {item.statusWhatsapp === "pendente" ? "Não enviado" : item.statusWhatsapp}
                        </span>
                      </td>
                      <td className="p-3 pr-5 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => abrirHistorico(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="Histórico"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!item.telefone}
                          onClick={() => abrirEnvioIndividual(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                          title="Enviar via Coexy"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Enviar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {resumo.total > PAGE_SIZE && (
              <div className="p-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                <span className="text-zinc-500">
                  Mostrando {offset + 1}–{Math.min(offset + PAGE_SIZE, resumo.total)} de {resumo.total}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={offset === 0}
                    onClick={() => {
                      const next = Math.max(0, offset - PAGE_SIZE);
                      setOffset(next);
                      carregarPublico(next, false);
                    }}
                    className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={offset + PAGE_SIZE >= resumo.total}
                    onClick={() => {
                      const next = offset + PAGE_SIZE;
                      setOffset(next);
                      carregarPublico(next, false);
                    }}
                    className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                  >
                    Próxima
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal Histórico */}
      {timelineItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="font-bold text-base">Histórico — {timelineItem.nome}</h3>
                <p className="text-xs text-zinc-500">Envios de WhatsApp e respostas registradas.</p>
              </div>
              <button
                type="button"
                onClick={() => setTimelineItem(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {loadingTimeline ? (
              <div className="py-8 text-center text-xs text-zinc-500">Carregando...</div>
            ) : eventosTimeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">Sem registros ainda.</div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {eventosTimeline.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">{ev.titulo}</span>
                      <span className="text-[10px] uppercase font-bold text-zinc-500">
                        {ev.status}
                      </span>
                    </div>
                    {ev.subtitulo && <p className="text-zinc-500">{ev.subtitulo}</p>}
                    <p className="text-[10px] text-zinc-400">
                      {new Date(ev.data).toLocaleString("pt-BR")}
                    </p>
                    {ev.erro && <p className="text-red-600 text-[11px]">{ev.erro}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Envio Individual */}
      {envioItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-xl my-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h3 className="font-bold text-base">Enviar via WhatsApp (Coexy)</h3>
                <p className="text-xs text-zinc-500">
                  Para: <strong>{envioItem.nome}</strong> ({envioItem.telefone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnvioItem(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">
                Pesquisa
              </label>
              <select
                value={pesquisaEnvioId}
                onChange={(e) => setPesquisaEnvioId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                {pesquisas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModoEnvio("template")}
                className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  modoEnvio === "template"
                    ? "bg-sky-600 text-white border-sky-600"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
                }`}
              >
                Modelo Aprovado
              </button>
              <button
                type="button"
                onClick={() => setModoEnvio("text")}
                className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  modoEnvio === "text"
                    ? "bg-sky-600 text-white border-sky-600"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
                }`}
              >
                Texto Livre (Janela 24h)
              </button>
            </div>

            {modoEnvio === "text" ? (
              <div className="space-y-3">
                {!envioItem.janela24hAberta && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                    Janela de 24h fechada para este contato. O envio de texto livre pode ser recusado pela Meta; prefira um modelo aprovado.
                  </div>
                )}
                {mensagensRapidas.length > 0 && (
                  <select
                    onChange={(e) => {
                      const tpl = mensagensRapidas.find((m) => m.id === e.target.value);
                      if (!tpl) return;
                      const pesq = pesquisas.find((p) => p.id === pesquisaEnvioId);
                      const origin = typeof window !== "undefined" ? window.location.origin : "";
                      const link = pesq?.token ? `${origin}/r/${pesq.token}` : origin;
                      setMsgLivre(
                        CoexyService.personalizarMensagem(
                          tpl.mensagem,
                          envioItem,
                          link,
                          envioItem.objetoNome || "",
                          pesq?.titulo || ""
                        )
                      );
                    }}
                    defaultValue=""
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                  >
                    <option value="">Usar mensagem rápida salva...</option>
                    {mensagensRapidas.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.titulo}
                      </option>
                    ))}
                  </select>
                )}
                <textarea
                  rows={4}
                  value={msgLivre}
                  onChange={(e) => setMsgLivre(e.target.value)}
                  placeholder="Digite a mensagem..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            ) : (
              <CoexyTemplateSelector
                templates={metaTemplates}
                carregandoTemplates={carregandoTemplates}
                onRecarregarTemplates={carregarMetaTemplates}
                selectedTemplateName={tplName}
                selectedTemplateLanguage={tplLang}
                paramsMap={tplParams}
                onSelectTemplate={(tpl) => {
                  setTplName(tpl.name);
                  setTplLang(tpl.language);
                  setTplParams(
                    CoexyService.extrairVariaveisBody(tpl).map((v) => ({
                      index: v.index,
                      parameterName: v.parameterName,
                      source: v.sugestaoSource,
                    }))
                  );
                }}
                onChangeParamsMap={setTplParams}
                destinatarioPreview={envioItem}
                linkPesquisaPreview={`${
                  typeof window !== "undefined" ? window.location.origin : ""
                }/r/${pesquisas.find((p) => p.id === pesquisaEnvioId)?.token || "exemplo"}`}
                nomeObjetoPreview={envioItem.objetoNome || ""}
                tituloPesquisaPreview={pesquisas.find((p) => p.id === pesquisaEnvioId)?.titulo || ""}
              />
            )}

            {feedbackEnvio && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  feedbackEnvio.ok
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-700 dark:text-emerald-300"
                    : "bg-red-50 dark:bg-red-950/30 border-red-200 text-red-700 dark:text-red-300"
                }`}
              >
                {feedbackEnvio.msg}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setEnvioItem(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={enviando}
                onClick={handleEnviarIndividual}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {enviando ? "Enviando..." : "Enviar mensagem"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
