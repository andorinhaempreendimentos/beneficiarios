"use client";

import React, { useMemo } from "react";
import { CoexyService, type MetaTemplate } from "@/services/coexy";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type {
  CoexyTemplateParamMap,
  CoexyVariavelSource,
  PublicoPesquisaItem,
} from "@/lib/coexy/types";
import { AlertTriangle, CheckCheck, FileText, RefreshCw } from "lucide-react";

interface CoexyTemplateSelectorProps {
  templates: MetaTemplate[];
  carregandoTemplates: boolean;
  onRecarregarTemplates: () => void;
  selectedTemplateName: string;
  selectedTemplateLanguage: string;
  paramsMap: CoexyTemplateParamMap[];
  onSelectTemplate: (tpl: MetaTemplate) => void;
  onChangeParamsMap: (novo: CoexyTemplateParamMap[]) => void;
  destinatarioPreview?: Partial<PublicoPesquisaItem>;
  linkPesquisaPreview: string;
  nomeObjetoPreview: string;
  tituloPesquisaPreview?: string;
}

export function CoexyTemplateSelector({
  templates,
  carregandoTemplates,
  onRecarregarTemplates,
  selectedTemplateName,
  selectedTemplateLanguage,
  paramsMap,
  onSelectTemplate,
  onChangeParamsMap,
  destinatarioPreview,
  linkPesquisaPreview,
  nomeObjetoPreview,
  tituloPesquisaPreview,
}: CoexyTemplateSelectorProps) {
  const { t } = useDicionario();

  const opcoesVariavel = useMemo<Array<{ value: CoexyVariavelSource; label: string }>>(
    () => [
      { value: "primeiro_nome", label: "Primeiro Nome ({{primeiro_nome}})" },
      { value: "nome", label: "Nome Completo ({{nome}})" },
      { value: "objeto", label: `Nome do ${t("objeto", "Objeto")} ({{objeto}})` },
      { value: "local", label: `Nome do ${t("local", "Núcleo")} ({{local}})` },
      { value: "grupo", label: `Nome da ${t("turma", "Turma")} ({{grupo}})` },
      { value: "atividade", label: `Nome da ${t("atividade", "Atividade")} ({{atividade}})` },
      { value: "pesquisa", label: "Título da Pesquisa ({{pesquisa}})" },
      { value: "link", label: "Link da Pesquisa ({{link}})" },
      { value: "matricula", label: "Matrícula ({{matricula}})" },
      { value: "email", label: "E-mail ({{email}})" },
      { value: "telefone", label: "Telefone ({{telefone}})" },
      { value: "fixo", label: "Texto Fixo Personalizado" },
    ],
    [t]
  );

  const aprovados = useMemo(
    () => templates.filter((tpl) => tpl.status === "APPROVED"),
    [templates]
  );

  const templateAtivo = useMemo(
    () =>
      aprovados.find(
        (tpl) =>
          tpl.name === selectedTemplateName &&
          (!selectedTemplateLanguage || tpl.language === selectedTemplateLanguage)
      ) || null,
    [aprovados, selectedTemplateName, selectedTemplateLanguage]
  );

  const variaveis = useMemo(
    () => (templateAtivo ? CoexyService.extrairVariaveisBody(templateAtivo) : []),
    [templateAtivo]
  );

  const exemploDestinatario: Partial<PublicoPesquisaItem> = useMemo(
    () =>
      destinatarioPreview || {
        nome: `${t("beneficiario", "Beneficiário")} Exemplo`,
        objetoNome: nomeObjetoPreview || t("objeto", "Objeto"),
        nucleoNome: `${t("local", "Núcleo")} Central`,
        grupoNomes: [`${t("turma", "Turma")} A`],
        atividadeNomes: [`${t("atividade", "Atividade")} Exemplo`],
        matricula: "000123",
        email: "contato@exemplo.com",
        telefone: "(00) 90000-0000",
      },
    [destinatarioPreview, nomeObjetoPreview, t]
  );

  const previewRenderizado = useMemo(() => {
    if (!templateAtivo) return "";
    return CoexyService.renderizarPreviewTemplate(
      templateAtivo,
      paramsMap,
      exemploDestinatario,
      linkPesquisaPreview,
      nomeObjetoPreview,
      tituloPesquisaPreview
    );
  }, [
    templateAtivo,
    paramsMap,
    exemploDestinatario,
    linkPesquisaPreview,
    nomeObjetoPreview,
    tituloPesquisaPreview,
  ]);

  const handleAlterarParam = (
    index: number,
    parameterName: string | undefined,
    source: CoexyVariavelSource,
    fixedValue?: string
  ) => {
    const semAtual = paramsMap.filter((p) =>
      parameterName ? p.parameterName !== parameterName : p.index !== index
    );
    onChangeParamsMap(
      [...semAtual, { index, parameterName, source, fixedValue }].sort((a, b) => a.index - b.index)
    );
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-sky-600" />
            Modelo Aprovado (Coexy)
          </label>
          <button
            type="button"
            onClick={onRecarregarTemplates}
            disabled={carregandoTemplates}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${carregandoTemplates ? "animate-spin" : ""}`} />
            {carregandoTemplates ? "Atualizando..." : "Atualizar lista"}
          </button>
        </div>

        {aprovados.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Nenhum modelo aprovado encontrado na conta conectada. Cadastre e aprove um modelo no painel da Coexy antes de iniciar campanhas.
            </span>
          </div>
        ) : (
          <select
            value={templateAtivo ? `${templateAtivo.name}::${templateAtivo.language}` : ""}
            onChange={(e) => {
              const [name, lang] = e.target.value.split("::");
              const found = aprovados.find((tpl) => tpl.name === name && tpl.language === lang);
              if (found) onSelectTemplate(found);
            }}
            className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm font-medium focus:border-sky-500 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 cursor-pointer"
          >
            <option value="">Selecione um modelo aprovado...</option>
            {aprovados.map((tpl) => (
              <option key={`${tpl.name}::${tpl.language}`} value={`${tpl.name}::${tpl.language}`}>
                {tpl.name} ({tpl.language} • {tpl.category})
              </option>
            ))}
          </select>
        )}
      </div>

      {templateAtivo && variaveis.length > 0 && (
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <p className="text-[11px] font-bold uppercase text-zinc-500 tracking-wider">
            Preenchimento das variáveis
          </p>
          <div className="space-y-2">
            {variaveis.map((v) => {
              const atual = paramsMap.find((p) =>
                v.parameterName ? p.parameterName === v.parameterName : p.index === v.index
              );
              const currentSource = atual?.source || v.sugestaoSource;

              return (
                <div
                  key={v.token}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800"
                >
                  <span className="sm:col-span-3 font-mono text-xs font-bold text-sky-600 truncate">
                    {v.token}
                  </span>
                  <select
                    value={currentSource}
                    onChange={(e) =>
                      handleAlterarParam(
                        v.index,
                        v.parameterName,
                        e.target.value as CoexyVariavelSource,
                        atual?.fixedValue
                      )
                    }
                    className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium cursor-pointer"
                  >
                    {opcoesVariavel.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                  {currentSource === "fixo" && (
                    <input
                      type="text"
                      value={atual?.fixedValue || ""}
                      onChange={(e) =>
                        handleAlterarParam(v.index, v.parameterName, "fixo", e.target.value)
                      }
                      placeholder="Texto fixo..."
                      className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {templateAtivo && (
        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold border-b border-emerald-200/70 dark:border-emerald-900/50 pb-1.5">
            <span>Para: {exemploDestinatario.nome}</span>
            <span className="font-mono text-[10px]">Modelo • {templateAtivo.category}</span>
          </div>
          <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
            {previewRenderizado}
          </p>
          <div className="flex items-center justify-end gap-1 text-[10px] text-zinc-400 font-mono pt-1">
            <span>
              {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
          </div>
        </div>
      )}
    </div>
  );
}
