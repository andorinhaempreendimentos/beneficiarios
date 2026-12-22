"use client";

import React, { useMemo, useState } from "react";
import { dbService, type Objeto, type Pesquisa } from "@/services/pesquisasDb";
import { CoexyService } from "@/services/coexy";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type { MensagemTemplatePesquisa } from "@/lib/coexy/types";
import {
  Check,
  ClipboardList,
  Copy,
  Edit3,
  ExternalLink,
  FolderGit2,
  MessageSquare,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";

interface MensagensRapidas24hTabProps {
  objetos: Objeto[];
  pesquisas: Pesquisa[];
  templates: MensagemTemplatePesquisa[];
  onTemplatesUpdated: (novos: MensagemTemplatePesquisa[]) => void;
}

export function MensagensRapidas24hTab({
  objetos,
  pesquisas,
  templates,
  onTemplatesUpdated,
}: MensagensRapidas24hTabProps) {
  const { t } = useDicionario();
  const [objetoSelecionado, setObjetoSelecionado] = useState<string>(objetos[0]?.id || "");
  const [pesquisaFiltro, setPesquisaFiltro] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [templateEdicao, setTemplateEdicao] = useState<Partial<MensagemTemplatePesquisa>>({});
  const [salvando, setSalvando] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const objetoAtivoId = useMemo(() => {
    if (objetoSelecionado && objetos.some((o) => o.id === objetoSelecionado)) {
      return objetoSelecionado;
    }
    return objetos[0]?.id || "";
  }, [objetoSelecionado, objetos]);

  const pesquisasDoObjeto = useMemo(() => {
    if (!objetoAtivoId) return pesquisas;
    return pesquisas.filter((p) => p.objeto_id === objetoAtivoId);
  }, [pesquisas, objetoAtivoId]);

  const templatesFiltrados = useMemo(() => {
    return templates.filter((tpl) => {
      if (objetoAtivoId && tpl.objeto_id && tpl.objeto_id !== objetoAtivoId) return false;
      if (pesquisaFiltro) return !tpl.pesquisa_id || tpl.pesquisa_id === pesquisaFiltro;
      return true;
    });
  }, [templates, objetoAtivoId, pesquisaFiltro]);

  const getLinkPorPesquisa = (pesqId?: string | null, objId?: string | null): string => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    if (pesqId) {
      const p = pesquisas.find((item) => item.id === pesqId);
      if (p?.token) return `${origin}/r/${p.token}`;
    }
    if (objId) {
      const p = pesquisas.find((item) => item.objeto_id === objId);
      if (p?.token) return `${origin}/r/${p.token}`;
    }
    return `${origin}/r/exemplo`;
  };

  const handleAbrirNovo = () => {
    const primeiraPesq = pesquisasDoObjeto[0];
    setErroModal(null);
    setTemplateEdicao({
      objeto_id: objetoAtivoId || null,
      pesquisa_id: pesquisaFiltro || primeiraPesq?.id || null,
      titulo: "Resposta Rápida (Janela 24h)",
      mensagem:
        "Olá, {{primeiro_nome}}! Sua opinião sobre {{objeto}} é muito importante. Responda à pesquisa no link: {{link}}",
      ativo: true,
    });
    setModalOpen(true);
  };

  const handleAbrirEditar = (tpl: MensagemTemplatePesquisa) => {
    setErroModal(null);
    setTemplateEdicao({ ...tpl });
    setModalOpen(true);
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateEdicao.titulo?.trim() || !templateEdicao.mensagem?.trim()) {
      setErroModal("Preencha o título e o texto da mensagem.");
      return;
    }
    setSalvando(true);
    setErroModal(null);
    try {
      await dbService.saveMensagemTemplate(templateEdicao);
      const atualizados = await dbService.getMensagensTemplates();
      onTemplatesUpdated(atualizados);
      setModalOpen(false);
    } catch (err: any) {
      setErroModal(err?.message || "Erro ao salvar mensagem rápida.");
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluir = async (id: string) => {
    if (!confirm("Deseja realmente excluir esta mensagem rápida?")) return;
    try {
      await dbService.deleteMensagemTemplate(id);
      onTemplatesUpdated(templates.filter((tpl) => tpl.id !== id));
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleCopiar = (id: string, texto: string) => {
    navigator.clipboard.writeText(texto);
    setCopiadoId(id);
    setTimeout(() => setCopiadoId(null), 2000);
  };

  const inserirTag = (tag: string) => {
    setTemplateEdicao((prev) => ({
      ...prev,
      mensagem: `${prev.mensagem || ""} ${tag}`.trimStart(),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
        <strong>Quando usar:</strong> quando um contato envia mensagem no WhatsApp, abre-se uma janela de texto livre por <strong>24 horas</strong>. As mensagens salvas aqui aparecem prontas para envio individual na aba <strong>Público</strong>.
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full lg:w-auto flex-1">
          <div>
            <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <FolderGit2 className="h-3.5 w-3.5 text-sky-600" />
              {t("objeto", "Objeto")}
            </label>
            <select
              value={objetoAtivoId}
              onChange={(e) => {
                setObjetoSelecionado(e.target.value);
                setPesquisaFiltro("");
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm font-medium cursor-pointer"
            >
              <option value="">Todos</option>
              {objetos.map((obj) => (
                <option key={obj.id} value={obj.id}>
                  {obj.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5 text-emerald-500" />
              Pesquisa vinculada
            </label>
            <select
              value={pesquisaFiltro}
              onChange={(e) => setPesquisaFiltro(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm font-medium cursor-pointer"
            >
              <option value="">Todas</option>
              {pesquisasDoObjeto.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAbrirNovo}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Nova Mensagem (24h)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {templatesFiltrados.length === 0 ? (
          <div className="md:col-span-2 p-12 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50 space-y-3">
            <MessageSquare className="h-10 w-10 mx-auto text-zinc-400" />
            <h4 className="text-base font-bold">Nenhuma mensagem rápida salva</h4>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Cadastre respostas prontas para agilizar o envio individual dentro da janela de 24 horas.
            </p>
            <button
              type="button"
              onClick={handleAbrirNovo}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Criar primeira mensagem
            </button>
          </div>
        ) : (
          templatesFiltrados.map((tpl) => {
            const linkAtivo = getLinkPorPesquisa(tpl.pesquisa_id, tpl.objeto_id);
            const previewExemplo = CoexyService.personalizarMensagem(
              tpl.mensagem,
              {
                nome: `${t("beneficiario", "Beneficiário")} Exemplo`,
                objetoNome: tpl.objeto_nome || t("objeto", "Objeto"),
                nucleoNome: `${t("local", "Núcleo")} Central`,
                grupoNomes: [`${t("turma", "Turma")} A`],
              },
              linkAtivo,
              tpl.objeto_nome || t("objeto", "Objeto"),
              tpl.pesquisa_titulo || undefined
            );

            return (
              <div
                key={tpl.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
                    <div>
                      <h4 className="text-sm font-bold">{tpl.titulo}</h4>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {tpl.objeto_nome && (
                          <span className="text-[11px] text-zinc-500">{tpl.objeto_nome}</span>
                        )}
                        {tpl.pesquisa_titulo && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold">
                            <ClipboardList className="h-3 w-3" />
                            {tpl.pesquisa_titulo}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAbrirEditar(tpl)}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
                        title="Editar"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluir(tpl.id)}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-red-500/10 text-zinc-500 hover:text-red-600 cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs leading-relaxed whitespace-pre-wrap">
                    {previewExemplo}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-[11px] border-t border-zinc-100 dark:border-zinc-800">
                  <a
                    href={linkAtivo}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate max-w-[220px] font-mono text-[10px] text-sky-600 hover:underline inline-flex items-center gap-1"
                  >
                    {linkAtivo}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopiar(tpl.id, previewExemplo)}
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    {copiadoId === tpl.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copiar exemplo
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h3 className="text-lg font-bold">
                  {templateEdicao.id
                    ? "Editar Mensagem Rápida (24h)"
                    : "Nova Mensagem Rápida (24h)"}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Texto livre reutilizável dentro de 24h após resposta do contato.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {erroModal && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                {erroModal}
              </div>
            )}

            <form onSubmit={handleSalvar} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    {t("objeto", "Objeto")}
                  </label>
                  <select
                    value={templateEdicao.objeto_id || ""}
                    onChange={(e) => {
                      const newObj = e.target.value || null;
                      const pesqs = newObj
                        ? pesquisas.filter((p) => p.objeto_id === newObj)
                        : pesquisas;
                      setTemplateEdicao({
                        ...templateEdicao,
                        objeto_id: newObj,
                        pesquisa_id: pesqs[0]?.id || null,
                      });
                    }}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="">Todos</option>
                    {objetos.map((obj) => (
                      <option key={obj.id} value={obj.id}>
                        {obj.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                    Pesquisa vinculada
                  </label>
                  <select
                    value={templateEdicao.pesquisa_id || ""}
                    onChange={(e) =>
                      setTemplateEdicao({
                        ...templateEdicao,
                        pesquisa_id: e.target.value || null,
                      })
                    }
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="">Geral</option>
                    {pesquisas
                      .filter(
                        (p) => !templateEdicao.objeto_id || p.objeto_id === templateEdicao.objeto_id
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.titulo}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                  Título identificador
                </label>
                <input
                  type="text"
                  value={templateEdicao.titulo || ""}
                  onChange={(e) =>
                    setTemplateEdicao({ ...templateEdicao, titulo: e.target.value })
                  }
                  placeholder="Ex: Convite rápido pesquisa"
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">
                  Texto da mensagem
                </label>
                <textarea
                  value={templateEdicao.mensagem || ""}
                  onChange={(e) =>
                    setTemplateEdicao({ ...templateEdicao, mensagem: e.target.value })
                  }
                  rows={4}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm leading-relaxed"
                  required
                />
                <div className="flex flex-wrap gap-1.5 pt-2">
                  <span className="text-[11px] text-zinc-500 self-center mr-1">Variáveis:</span>
                  {[
                    "{{primeiro_nome}}",
                    "{{nome}}",
                    "{{objeto}}",
                    "{{local}}",
                    "{{grupo}}",
                    "{{atividade}}",
                    "{{pesquisa}}",
                    "{{link}}",
                    "{{matricula}}",
                  ].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => inserirTag(tag)}
                      className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[10px] font-mono border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs leading-relaxed whitespace-pre-wrap">
                {CoexyService.personalizarMensagem(
                  templateEdicao.mensagem || "",
                  {
                    nome: `${t("beneficiario", "Beneficiário")} Exemplo`,
                    objetoNome:
                      objetos.find((o) => o.id === templateEdicao.objeto_id)?.nome ||
                      t("objeto", "Objeto"),
                    nucleoNome: `${t("local", "Núcleo")} Central`,
                    grupoNomes: [`${t("turma", "Turma")} A`],
                  },
                  getLinkPorPesquisa(templateEdicao.pesquisa_id, templateEdicao.objeto_id),
                  objetos.find((o) => o.id === templateEdicao.objeto_id)?.nome ||
                    t("objeto", "Objeto"),
                  pesquisas.find((p) => p.id === templateEdicao.pesquisa_id)?.titulo
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {salvando ? "Salvando..." : "Salvar modelo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
