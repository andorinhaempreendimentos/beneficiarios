"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { dbService, encodeMatricula, type Objeto, type Pesquisa } from "@/services/pesquisasDb";
import { CoexyService, type MetaTemplate, type ConfigWhatsAppSistema } from "@/services/coexy";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { CoexyTemplateSelector } from "@/components/pesquisas/CoexyTemplateSelector";
import { MensagensRapidas24hTab } from "@/components/pesquisas/MensagensRapidas24hTab";
import {
  FiltrosPublicoPanel,
  type CatalogosFiltrosPesquisa,
} from "@/components/pesquisas/FiltrosPublicoPanel";
import type {
  CampanhaDisparo,
  CoexyTemplateParamMap,
  DisparoLog,
  FiltrosPublicoPesquisa,
  MensagemTemplatePesquisa,
  OpcoesFiltrosPublico,
  PublicoPesquisaItem,
} from "@/lib/coexy/types";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  StopCircle,
  Trash2,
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

export default function CampanhasPage() {
  const { t } = useDicionario();

  const [aba, setAba] = useState<"campanhas" | "mensagens">("campanhas");
  const [campanhas, setCampanhas] = useState<CampanhaDisparo[]>([]);
  const [mensagensRapidas, setMensagensRapidas] = useState<MensagemTemplatePesquisa[]>([]);
  const [objetos, setObjetos] = useState<Objeto[]>([]);
  const [pesquisas, setPesquisas] = useState<Pesquisa[]>([]);
  const [catalogos, setCatalogos] = useState<CatalogosFiltrosPesquisa>(EMPTY_CATALOGOS);
  const [opcoesFiltros, setOpcoesFiltros] = useState<OpcoesFiltrosPublico | undefined>();
  const [configSistema, setConfigSistema] = useState<ConfigWhatsAppSistema | null>(null);
  const [metaTemplates, setMetaTemplates] = useState<MetaTemplate[]>([]);
  const [carregandoTemplates, setCarregandoTemplates] = useState(false);
  const [loading, setLoading] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: "erro" | "info" | "ok"; texto: string } | null>(null);

  // Filtros da lista de campanhas
  const [filtroObjeto, setFiltroObjeto] = useState("");
  const [filtroPesquisa, setFiltroPesquisa] = useState("");

  // Campanha selecionada e logs
  const [selecionada, setSelecionada] = useState<CampanhaDisparo | null>(null);
  const [logs, setLogs] = useState<DisparoLog[]>([]);
  const [carregandoLogs, setCarregandoLogs] = useState(false);
  const [buscaLog, setBuscaLog] = useState("");
  const [filtroStatusLog, setFiltroStatusLog] = useState<
    "todos" | "lido" | "entregue" | "enviado" | "respondido" | "erro"
  >("todos");
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  // Modal Nova Campanha
  const [modalNovaOpen, setModalNovaOpen] = useState(false);
  const [nomeNova, setNomeNova] = useState("");
  const [pesquisaNovaId, setPesquisaNovaId] = useState("");
  const [filtrosNova, setFiltrosNova] = useState<FiltrosPublicoPesquisa>({
    tipos: ["beneficiario"],
    comTelefone: "sim",
    statusResposta: "pendente",
  });
  const [tplNameNova, setTplNameNova] = useState("");
  const [tplLangNova, setTplLangNova] = useState("pt_BR");
  const [tplParamsNova, setTplParamsNova] = useState<CoexyTemplateParamMap[]>([]);
  const [publicoPreview, setPublicoPreview] = useState<PublicoPesquisaItem[]>([]);
  const [publicoTotal, setPublicoTotal] = useState(0);
  const [carregandoPreview, setCarregandoPreview] = useState(false);
  const [salvandoNova, setSalvandoNova] = useState(false);
  const [erroNova, setErroNova] = useState<string | null>(null);

  // Modal Confirmação de Disparo
  const [modalConfirmarOpen, setModalConfirmarOpen] = useState(false);
  const [campanhaParaDisparar, setCampanhaParaDisparar] = useState<CampanhaDisparo | null>(null);
  const [destinatariosDisparo, setDestinatariosDisparo] = useState<PublicoPesquisaItem[]>([]);
  const [carregandoDest, setCarregandoDest] = useState(false);

  // Modal Progresso em Lote
  const [modalLoteOpen, setModalLoteOpen] = useState(false);
  const [emLote, setEmLote] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [progresso, setProgresso] = useState({ total: 0, atual: 0, enviados: 0, erros: 0 });

  const pausadoRef = useRef(false);
  const cancelarRef = useRef(false);

  const carregarMetaTemplates = async () => {
    setCarregandoTemplates(true);
    try {
      const lista = await CoexyService.listTemplates();
      setMetaTemplates(lista);
    } catch {
      // ignora silenciosamente se canal ainda não tiver WABA ID
    } finally {
      setCarregandoTemplates(false);
    }
  };

  const carregarInicial = async () => {
    setLoading(true);
    try {
      const [objs, pesqs, cats, tpls, camps, sysCfg] = await Promise.all([
        dbService.getObjetos(),
        dbService.getPesquisas(),
        dbService.getCatalogosFiltros(),
        dbService.getMensagensTemplates(),
        dbService.getCampanhas(),
        CoexyService.getConfig().catch(() => null),
      ]);
      setObjetos(objs);
      setPesquisas(pesqs);
      setCatalogos(cats);
      setMensagensRapidas(tpls);
      setCampanhas(camps);
      if (sysCfg) {
        setConfigSistema(sysCfg);
        if (sysCfg.coexy_waba_id && sysCfg.coexy_channel_token_configurado) {
          carregarMetaTemplates();
        }
      }
      if (camps.length > 0) {
        selecionarCampanha(camps[0]);
      }
    } catch (err: any) {
      setAviso({ tipo: "erro", texto: err?.message || "Erro ao carregar campanhas." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarInicial();
  }, []);

  const selecionarCampanha = async (camp: CampanhaDisparo) => {
    setSelecionada(camp);
    setCarregandoLogs(true);
    try {
      const data = await dbService.getLogsCampanha(camp.id);
      setLogs(data);
    } finally {
      setCarregandoLogs(false);
    }
  };

  // Auto-refresh dos logs a cada 4s para acompanhar status entregue/lido/respondido
  useEffect(() => {
    if (!selecionada) return;
    const timer = setInterval(async () => {
      try {
        const data = await dbService.getLogsCampanha(selecionada.id);
        setLogs(data);
      } catch {
        // ignora erro transitório de polling
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [selecionada?.id]);

  // Atualiza contagem do público no modal de Nova Campanha
  useEffect(() => {
    if (!modalNovaOpen) return;
    const timer = setTimeout(async () => {
      setCarregandoPreview(true);
      try {
        const res = await fetch("/api/pesquisas/publico", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filtros: { ...filtrosNova, pesquisaId: pesquisaNovaId || filtrosNova.pesquisaId },
            limit: 5,
            offset: 0,
            incluirOpcoes: !opcoesFiltros,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setPublicoPreview(data.items || []);
          setPublicoTotal(data.resumo?.total || 0);
          if (data.opcoes) setOpcoesFiltros(data.opcoes);
        }
      } finally {
        setCarregandoPreview(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [modalNovaOpen, filtrosNova, pesquisaNovaId]);

  const campanhasFiltradas = useMemo(() => {
    return campanhas.filter((c) => {
      if (filtroObjeto && c.objeto_id !== filtroObjeto) return false;
      if (filtroPesquisa && c.pesquisa_id !== filtroPesquisa) return false;
      return true;
    });
  }, [campanhas, filtroObjeto, filtroPesquisa]);

  const metricas = useMemo(() => {
    const total = selecionada?.total_destinatarios || logs.length || 0;
    const respondidos = logs.filter((l) => l.respondeu).length;
    const lidos = logs.filter((l) => l.status === "lido" || l.respondeu).length;
    const entregues = logs.filter(
      (l) => l.status === "entregue" || l.status === "lido" || l.respondeu
    ).length;
    const enviados = logs.filter((l) => l.status !== "erro").length;
    const erros = logs.filter((l) => l.status === "erro").length;
    return {
      total,
      enviados,
      entregues,
      lidos,
      respondidos,
      erros,
      pctEntregues: enviados > 0 ? Math.round((entregues / enviados) * 100) : 0,
      pctLidos: entregues > 0 ? Math.round((lidos / entregues) * 100) : 0,
      pctResp: lidos > 0 ? Math.round((respondidos / lidos) * 100) : 0,
    };
  }, [selecionada, logs]);

  const logsFiltrados = useMemo(() => {
    return logs.filter((l) => {
      if (buscaLog.trim()) {
        const q = buscaLog.trim().toLowerCase();
        const dig = q.replace(/\D/g, "");
        const matchNome = (l.destinatario_nome || "").toLowerCase().includes(q);
        const matchTel = dig.length >= 3 && (l.telefone || "").includes(dig);
        if (!matchNome && !matchTel) return false;
      }
      if (filtroStatusLog === "respondido") return Boolean(l.respondeu);
      if (filtroStatusLog === "lido") return l.status === "lido" || Boolean(l.respondeu);
      if (filtroStatusLog === "entregue") {
        return l.status === "entregue" || l.status === "lido" || Boolean(l.respondeu);
      }
      if (filtroStatusLog === "enviado") return l.status === "enviado";
      if (filtroStatusLog === "erro") return l.status === "erro";
      return true;
    });
  }, [logs, buscaLog, filtroStatusLog]);

  const handleAbrirNova = () => {
    setErroNova(null);
    setNomeNova("");
    const firstPesq = pesquisas[0];
    setPesquisaNovaId(firstPesq?.id || "");
    setFiltrosNova({
      tipos: ["beneficiario"],
      objetoId: firstPesq?.objeto_id || "",
      nucleoId: firstPesq?.nucleo_id || "",
      grupoId: firstPesq?.grupo_id || "",
      comTelefone: "sim",
      statusResposta: "pendente",
    });
    setTplNameNova("");
    setTplLangNova("pt_BR");
    setTplParamsNova([]);
    setModalNovaOpen(true);
  };

  const handleCriarCampanha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomeNova.trim() || !pesquisaNovaId) {
      setErroNova("Informe o nome e selecione a pesquisa.");
      return;
    }
    if (!tplNameNova) {
      setErroNova("Selecione um modelo aprovado da Coexy.");
      return;
    }
    if (publicoTotal === 0) {
      setErroNova("Nenhum destinatário corresponde aos filtros atuais.");
      return;
    }

    setSalvandoNova(true);
    setErroNova(null);
    try {
      const pesq = pesquisas.find((p) => p.id === pesquisaNovaId);
      const filtrosSalvos: FiltrosPublicoPesquisa = {
        ...filtrosNova,
        pesquisaId: pesquisaNovaId,
      };
      const nova = await dbService.createCampanha({
        objeto_id: filtrosNova.objetoId || pesq?.objeto_id || null,
        pesquisa_id: pesquisaNovaId,
        nome: nomeNova.trim(),
        mensagem_texto: "",
        filtro_publico: filtrosNova.statusResposta || "todos",
        filtros_json: filtrosSalvos,
        status: "rascunho",
        provedor: "coexy",
        coexy_template_name: tplNameNova,
        coexy_template_language: tplLangNova,
        coexy_template_params: tplParamsNova,
        total_destinatarios: publicoTotal,
      });

      setModalNovaOpen(false);
      const atualizadas = await dbService.getCampanhas();
      setCampanhas(atualizadas);
      selecionarCampanha(nova);
      setAviso({ tipo: "ok", texto: `Campanha "${nova.nome}" criada com ${publicoTotal} destinatário(s).` });
    } catch (err: any) {
      setErroNova(err?.message || "Erro ao criar campanha.");
    } finally {
      setSalvandoNova(false);
    }
  };

  const handlePrepararDisparo = async (camp: CampanhaDisparo) => {
    if (!CoexyService.isCanalPronto(configSistema)) {
      setAviso({
        tipo: "erro",
        texto: "Canal Coexy não está ativo. Conecte seu número em WhatsApp antes de disparar.",
      });
      return;
    }
    setCampanhaParaDisparar(camp);
    setModalConfirmarOpen(true);
    setCarregandoDest(true);
    try {
      const res = await fetch("/api/pesquisas/publico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filtros: {
            ...(camp.filtros_json || {}),
            pesquisaId: camp.pesquisa_id,
            comTelefone: "sim",
          },
          limit: 5000,
          offset: 0,
        }),
      });
      const data = await res.json();
      setDestinatariosDisparo(data.items || []);
    } finally {
      setCarregandoDest(false);
    }
  };

  const handleIniciarDisparo = async () => {
    if (!campanhaParaDisparar || destinatariosDisparo.length === 0) return;

    const tpl = metaTemplates.find(
      (item) =>
        item.name === campanhaParaDisparar.coexy_template_name &&
        item.language === (campanhaParaDisparar.coexy_template_language || "pt_BR")
    );
    if (!tpl) {
      setAviso({
        tipo: "erro",
        texto: "Modelo aprovado não encontrado na conta Coexy. Atualize a lista de modelos.",
      });
      setModalConfirmarOpen(false);
      return;
    }

    setModalConfirmarOpen(false);
    setModalLoteOpen(true);
    setEmLote(true);
    setPausado(false);
    pausadoRef.current = false;
    cancelarRef.current = false;

    const total = destinatariosDisparo.length;
    setProgresso({ total, atual: 0, enviados: 0, erros: 0 });
    await dbService.updateCampanha(campanhaParaDisparar.id, {
      status: "enviando",
      disparado_em: new Date().toISOString(),
      total_destinatarios: total,
    });

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    let enviados = 0;
    let erros = 0;

    for (let i = 0; i < total; i++) {
      if (cancelarRef.current) break;
      while (pausadoRef.current && !cancelarRef.current) {
        await new Promise((r) => setTimeout(r, 400));
      }
      if (cancelarRef.current) break;

      const dest = destinatariosDisparo[i];
      const baseLink = `${origin}/r/${campanhaParaDisparar.pesquisa_token || ""}`;
      const linkPessoa =
        dest.tipo === "beneficiario" && dest.matricula
          ? `${baseLink}?m=${encodeMatricula(dest.matricula)}`
          : baseLink;

      const bodyParameters = CoexyService.montarParametrosTemplate(
        tpl,
        campanhaParaDisparar.coexy_template_params || [],
        dest,
        linkPessoa,
        campanhaParaDisparar.objeto_nome || "",
        campanhaParaDisparar.pesquisa_titulo || ""
      );

      const res = await CoexyService.enviarMensagem({
        telefone: dest.telefone || "",
        modo: "template",
        tipoDestinatario: dest.tipo,
        beneficiarioId: dest.tipo === "beneficiario" ? dest.id : undefined,
        funcionarioId: dest.tipo !== "beneficiario" ? dest.id : undefined,
        destinatarioNome: dest.nome,
        pesquisaId: campanhaParaDisparar.pesquisa_id,
        objetoId: campanhaParaDisparar.objeto_id || undefined,
        campanhaId: campanhaParaDisparar.id,
        template: {
          name: tpl.name,
          language: tpl.language,
          bodyParameters,
        },
        idempotencyKey: `${campanhaParaDisparar.id}-${dest.tipo}-${dest.id}`,
      });

      if (res.sucesso) enviados += 1;
      else erros += 1;

      setProgresso({ total, atual: i + 1, enviados, erros });

      if (res.reconectarNecessario) {
        setAviso({ tipo: "erro", texto: res.erro || "Canal desconectado durante o disparo." });
        cancelarRef.current = true;
        break;
      }

      if (res.rateLimited && res.retryAfter) {
        await new Promise((r) => setTimeout(r, res.retryAfter! * 1000));
      } else {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    const finalStatus = cancelarRef.current ? "cancelado" : "concluido";
    await dbService.updateCampanha(campanhaParaDisparar.id, {
      status: finalStatus,
      enviados_count: enviados,
      erros_count: erros,
    });

    setEmLote(false);
    const atualizadas = await dbService.getCampanhas();
    setCampanhas(atualizadas);
    const recarregada = atualizadas.find((c) => c.id === campanhaParaDisparar.id);
    if (recarregada) selecionarCampanha(recarregada);
  };

  const handleExcluirCampanha = async (id: string) => {
    if (!confirm("Deseja realmente excluir esta campanha?")) return;
    try {
      await dbService.deleteCampanha(id);
      const rest = campanhas.filter((c) => c.id !== id);
      setCampanhas(rest);
      if (selecionada?.id === id) {
        if (rest.length > 0) selecionarCampanha(rest[0]);
        else {
          setSelecionada(null);
          setLogs([]);
        }
      }
    } catch (err: any) {
      setAviso({ tipo: "erro", texto: err?.message || "Erro ao excluir campanha." });
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in text-zinc-900 dark:text-zinc-100">
      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20">
            <Megaphone className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Campanhas de Pesquisas</h1>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-0.5">
              Disparos oficiais via Coexy com filtros completos e acompanhamento em tempo real.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/configuracoes/whatsapp"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold ${
              CoexyService.isCanalPronto(configSistema)
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {CoexyService.isCanalPronto(configSistema) ? "Canal Coexy ativo" : "Configurar Coexy"}
          </Link>

          {aba === "campanhas" && (
            <button
              type="button"
              onClick={handleAbrirNova}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Nova Campanha
            </button>
          )}
        </div>
      </div>

      {/* Abas */}
      <div className="flex gap-2 border-b border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setAba("campanhas")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            aba === "campanhas"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
          }`}
        >
          <Megaphone className="h-4 w-4" />
          Campanhas Coexy
        </button>
        <button
          type="button"
          onClick={() => setAba("mensagens")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            aba === "mensagens"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          Mensagens Rápidas (24h)
        </button>
      </div>

      {aviso && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
            aviso.tipo === "ok"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300"
              : aviso.tipo === "erro"
              ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300"
              : "bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/50 text-sky-700 dark:text-sky-300"
          }`}
        >
          <span>{aviso.texto}</span>
          <button type="button" onClick={() => setAviso(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {aba === "mensagens" ? (
        <MensagensRapidas24hTab
          objetos={objetos}
          pesquisas={pesquisas}
          templates={mensagensRapidas}
          onTemplatesUpdated={setMensagensRapidas}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lista de Campanhas */}
          <div className="lg:col-span-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={filtroObjeto}
                onChange={(e) => setFiltroObjeto(e.target.value)}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
              >
                <option value="">Todos ({t("objeto", "Objeto", true)})</option>
                {objetos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
              <select
                value={filtroPesquisa}
                onChange={(e) => setFiltroPesquisa(e.target.value)}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
              >
                <option value="">Todas pesquisas</option>
                {pesquisas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo}
                  </option>
                ))}
              </select>
            </div>

            {campanhasFiltradas.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50 p-10 text-center space-y-3">
                <Megaphone className="h-9 w-9 mx-auto text-zinc-400" />
                <p className="text-sm font-semibold">Nenhuma campanha criada</p>
                <button
                  type="button"
                  onClick={handleAbrirNova}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Criar primeira campanha
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {campanhasFiltradas.map((camp) => {
                  const active = selecionada?.id === camp.id;
                  return (
                    <button
                      key={camp.id}
                      type="button"
                      onClick={() => selecionarCampanha(camp)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                        active
                          ? "bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800 shadow-xs"
                          : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-sm leading-snug">{camp.nome}</p>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                          {camp.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {camp.pesquisa_titulo || "Pesquisa"}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                        <span>{camp.total_destinatarios} destinatário(s)</span>
                        <span className="font-mono text-[10px]">
                          {camp.coexy_template_name || "—"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detalhes e Logs */}
          <div className="lg:col-span-8 space-y-4">
            {!selecionada ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50 p-16 text-center text-zinc-500 text-sm">
                Selecione uma campanha à esquerda para acompanhar os resultados.
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">{selecionada.nome}</h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {selecionada.pesquisa_titulo} • Modelo:{" "}
                        <span className="font-mono">{selecionada.coexy_template_name || "—"}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePrepararDisparo(selecionada)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Disparar campanha
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluirCampanha(selecionada.id)}
                        className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-red-500/10 text-zinc-500 hover:text-red-600 cursor-pointer"
                        title="Excluir campanha"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Funil KPI */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                      <p className="text-[10px] font-bold uppercase text-zinc-500">Total</p>
                      <p className="text-xl font-black mt-1">{metricas.total}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900/50">
                      <p className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400">
                        Enviados
                      </p>
                      <p className="text-xl font-black mt-1 text-sky-700 dark:text-sky-300">
                        {metricas.enviados}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50">
                      <p className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-400">
                        Entregues
                      </p>
                      <p className="text-xl font-black mt-1 text-indigo-700 dark:text-indigo-300">
                        {metricas.entregues}{" "}
                        <span className="text-[11px] font-semibold">({metricas.pctEntregues}%)</span>
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50">
                      <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                        Lidos
                      </p>
                      <p className="text-xl font-black mt-1 text-emerald-700 dark:text-emerald-300">
                        {metricas.lidos}{" "}
                        <span className="text-[11px] font-semibold">({metricas.pctLidos}%)</span>
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
                      <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                        Respondidos
                      </p>
                      <p className="text-xl font-black mt-1 text-amber-700 dark:text-amber-300">
                        {metricas.respondidos}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tabela de Logs */}
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
                  <div className="p-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-xs">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        placeholder="Buscar nome ou telefone..."
                        value={buscaLog}
                        onChange={(e) => setBuscaLog(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 pl-8 pr-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "todos", label: "Todos" },
                          { id: "enviado", label: "Enviados" },
                          { id: "entregue", label: "Entregues" },
                          { id: "lido", label: "Lidos" },
                          { id: "respondido", label: "Respondidos" },
                          { id: "erro", label: "Erros" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setFiltroStatusLog(st.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            filtroStatusLog === st.id
                              ? "bg-sky-600 text-white"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => selecionarCampanha(selecionada)}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                        title="Atualizar logs"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${carregandoLogs ? "animate-spin" : ""}`} />
                      </button>
                    </div>
                  </div>

                  {logsFiltrados.length === 0 ? (
                    <div className="p-10 text-center text-xs text-zinc-500">
                      Nenhum registro de envio para este filtro.
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {logsFiltrados.map((log) => {
                        const aberto = expandidos.has(log.id);
                        return (
                          <div key={log.id} className="p-3.5 text-xs">
                            <div
                              onClick={() =>
                                setExpandidos((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(log.id)) next.delete(log.id);
                                  else next.add(log.id);
                                  return next;
                                })
                              }
                              className="flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold truncate">
                                  {log.destinatario_nome || log.telefone}
                                </p>
                                <p className="text-[11px] text-zinc-500 font-mono">{log.telefone}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {log.respondeu && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
                                    <CheckCircle2 className="h-3 w-3" /> Respondido
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    log.status === "lido"
                                      ? "bg-sky-500/10 text-sky-700 dark:text-sky-400"
                                      : log.status === "entregue"
                                      ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400"
                                      : log.status === "erro"
                                      ? "bg-red-500/10 text-red-700 dark:text-red-400"
                                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                                  }`}
                                >
                                  {log.status === "lido" ? (
                                    <CheckCheck className="h-3 w-3" />
                                  ) : log.status === "entregue" ? (
                                    <CheckCheck className="h-3 w-3" />
                                  ) : log.status === "erro" ? (
                                    <AlertTriangle className="h-3 w-3" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  {log.status}
                                </span>
                                {aberto ? (
                                  <ChevronUp className="h-4 w-4 text-zinc-400" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-zinc-400" />
                                )}
                              </div>
                            </div>
                            {aberto && (
                              <div className="mt-2.5 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                                <div>
                                  <span className="text-zinc-500">Enviado:</span>{" "}
                                  {log.created_at
                                    ? new Date(log.created_at).toLocaleString("pt-BR")
                                    : "—"}
                                </div>
                                <div>
                                  <span className="text-zinc-500">Entregue:</span>{" "}
                                  {log.entregue_em
                                    ? new Date(log.entregue_em).toLocaleString("pt-BR")
                                    : "—"}
                                </div>
                                <div>
                                  <span className="text-zinc-500">Lido:</span>{" "}
                                  {log.lido_em
                                    ? new Date(log.lido_em).toLocaleString("pt-BR")
                                    : "—"}
                                </div>
                                {log.erro && (
                                  <div className="col-span-full text-red-600 font-medium">
                                    Erro: {log.erro}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal Nova Campanha */}
      {modalNovaOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl my-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h3 className="text-lg font-bold">Nova Campanha Coexy</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Filtre o público direto do sistema e escolha o modelo aprovado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalNovaOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {erroNova && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                {erroNova}
              </div>
            )}

            <form onSubmit={handleCriarCampanha} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Nome da campanha
                  </label>
                  <input
                    type="text"
                    required
                    value={nomeNova}
                    onChange={(e) => setNomeNova(e.target.value)}
                    placeholder="Ex: Lembrete pesquisa trimestral"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Pesquisa vinculada
                  </label>
                  <select
                    required
                    value={pesquisaNovaId}
                    onChange={(e) => setPesquisaNovaId(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm"
                  >
                    <option value="">Selecione...</option>
                    {pesquisas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.titulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Público-alvo (filtros completos)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-400 text-xs font-bold">
                    {carregandoPreview ? "Contando..." : `${publicoTotal} destinatário(s)`}
                  </span>
                </div>
                <FiltrosPublicoPanel
                  filtros={filtrosNova}
                  onChange={setFiltrosNova}
                  catalogos={catalogos}
                  opcoes={opcoesFiltros}
                  mostrarPesquisa={false}
                  compacto
                />
              </div>

              <CoexyTemplateSelector
                templates={metaTemplates}
                carregandoTemplates={carregandoTemplates}
                onRecarregarTemplates={carregarMetaTemplates}
                selectedTemplateName={tplNameNova}
                selectedTemplateLanguage={tplLangNova}
                paramsMap={tplParamsNova}
                onSelectTemplate={(tpl) => {
                  setTplNameNova(tpl.name);
                  setTplLangNova(tpl.language);
                  const vars = CoexyService.extrairVariaveisBody(tpl);
                  setTplParamsNova(
                    vars.map((v) => ({
                      index: v.index,
                      parameterName: v.parameterName,
                      source: v.sugestaoSource,
                    }))
                  );
                }}
                onChangeParamsMap={setTplParamsNova}
                destinatarioPreview={publicoPreview[0]}
                linkPesquisaPreview={`${
                  typeof window !== "undefined" ? window.location.origin : ""
                }/r/${pesquisas.find((p) => p.id === pesquisaNovaId)?.token || "exemplo"}`}
                nomeObjetoPreview={
                  objetos.find((o) => o.id === filtrosNova.objetoId)?.nome || ""
                }
                tituloPesquisaPreview={
                  pesquisas.find((p) => p.id === pesquisaNovaId)?.titulo || ""
                }
              />

              <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setModalNovaOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoNova}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {salvandoNova ? "Criando..." : "Salvar campanha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Disparo */}
      {modalConfirmarOpen && campanhaParaDisparar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">Confirmar Disparo</h3>
            <p className="text-xs text-zinc-500">
              Campanha: <strong>{campanhaParaDisparar.nome}</strong>
            </p>
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm">
              {carregandoDest ? (
                <span className="inline-flex items-center gap-2 text-xs text-zinc-500">
                  <Clock className="h-4 w-4 animate-spin" /> Carregando destinatários...
                </span>
              ) : (
                <span>
                  Pronto para enviar para{" "}
                  <strong className="text-sky-600">{destinatariosDisparo.length}</strong>{" "}
                  contato(s) com telefone válido via <strong>Coexy</strong>.
                </span>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalConfirmarOpen(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={carregandoDest || destinatariosDisparo.length === 0}
                onClick={handleIniciarDisparo}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Iniciar envio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Progresso em Lote */}
      {modalLoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">
              {emLote ? "Disparando campanha..." : "Disparo finalizado"}
            </h3>
            <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-3 overflow-hidden">
              <div
                className="bg-sky-600 h-3 transition-all"
                style={{
                  width: `${
                    progresso.total > 0
                      ? Math.round((progresso.atual / progresso.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950">
                <p className="text-zinc-500">Progresso</p>
                <p className="font-bold text-sm">
                  {progresso.atual}/{progresso.total}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                <p className="text-emerald-700 dark:text-emerald-400">Enviados</p>
                <p className="font-bold text-sm text-emerald-700 dark:text-emerald-300">
                  {progresso.enviados}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/30">
                <p className="text-red-700 dark:text-red-400">Erros</p>
                <p className="font-bold text-sm text-red-700 dark:text-red-300">
                  {progresso.erros}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              {emLote ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !pausadoRef.current;
                      pausadoRef.current = next;
                      setPausado(next);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    {pausado ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {pausado ? "Retomar" : "Pausar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cancelarRef.current = true;
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                    Parar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalLoteOpen(false)}
                  className="px-5 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
