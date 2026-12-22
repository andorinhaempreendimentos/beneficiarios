"use client";

import React, { useEffect, useState } from "react";
import { CoexyService, type CoexyChannel, type MetaTemplate, type ConfigWhatsAppSistema } from "@/services/coexy";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Key,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";

export default function WhatsAppConfigPage() {
  const [config, setConfig] = useState<ConfigWhatsAppSistema | null>(null);
  const [loading, setLoading] = useState(true);

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [mostrarAvancado, setMostrarAvancado] = useState(false);
  const [channelTokenInput, setChannelTokenInput] = useState("");
  const [hmacSecretInput, setHmacSecretInput] = useState("");
  const [phoneNumberIdInput, setPhoneNumberIdInput] = useState("");
  const [wabaIdInput, setWabaIdInput] = useState("");
  const [salvandoCreds, setSalvandoCreds] = useState(false);
  const [confirmandoLimpeza, setConfirmandoLimpeza] = useState(false);

  const [canais, setCanais] = useState<CoexyChannel[]>([]);
  const [carregandoCanais, setCarregandoCanais] = useState(false);
  const [novoCanalNome, setNovoCanalNome] = useState("");
  const [criandoCanal, setCriandoCanal] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [rotacionando, setRotacionando] = useState(false);
  const [syncCoexLoading, setSyncCoexLoading] = useState(false);

  const [configurandoWebhook, setConfigurandoWebhook] = useState(false);
  const [copiadoConnectUrl, setCopiadoConnectUrl] = useState(false);

  const [templatesMeta, setTemplatesMeta] = useState<MetaTemplate[]>([]);
  const [carregandoTemplates, setCarregandoTemplates] = useState(false);

  const [feedback, setFeedback] = useState<{ tipo: "ok" | "erro"; msg: string } | null>(null);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/coexy/webhook`
      : "/api/coexy/webhook";

  const carregarConfig = async () => {
    setLoading(true);
    try {
      const cfg = await CoexyService.getConfig();
      setConfig(cfg);
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao carregar configuração Coexy." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarConfig();
  }, []);

  const handleSalvarCredenciais = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !apiKeyInput.trim() &&
      !channelTokenInput.trim() &&
      !hmacSecretInput.trim() &&
      !phoneNumberIdInput.trim() &&
      !wabaIdInput.trim()
    ) {
      setFeedback({ tipo: "erro", msg: "Informe ao menos a chave de API ou um campo avançado." });
      return;
    }

    setSalvandoCreds(true);
    setFeedback(null);
    try {
      const res = await CoexyService.saveCredentials({
        apiKey: apiKeyInput.trim() || undefined,
        channelToken: channelTokenInput.trim() || undefined,
        hmacSecret: hmacSecretInput.trim() || undefined,
        phoneNumberId: phoneNumberIdInput.trim() || undefined,
        wabaId: wabaIdInput.trim() || undefined,
      });
      setConfig(res.config);
      if (res.channels) setCanais(res.channels);
      setApiKeyInput("");
      setChannelTokenInput("");
      setHmacSecretInput("");
      setPhoneNumberIdInput("");
      setWabaIdInput("");
      setFeedback({
        tipo: "ok",
        msg: res.channels?.length
          ? `Chaves salvas com segurança no servidor. ${res.channels.length} canal(is) encontrado(s).`
          : "Chaves salvas com segurança no servidor.",
      });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao salvar credenciais." });
    } finally {
      setSalvandoCreds(false);
    }
  };

  const handleLimparCredenciais = async () => {
    setSalvandoCreds(true);
    setFeedback(null);
    try {
      const cfg = await CoexyService.clearCredentials();
      setConfig(cfg);
      setCanais([]);
      setTemplatesMeta([]);
      setConfirmandoLimpeza(false);
      setFeedback({ tipo: "ok", msg: "Credenciais e vínculo do canal removidos." });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao limpar credenciais." });
    } finally {
      setSalvandoCreds(false);
    }
  };

  const handleListarCanais = async () => {
    setCarregandoCanais(true);
    setFeedback(null);
    try {
      const lista = await CoexyService.listChannels();
      setCanais(lista);
      if (lista.length === 0) {
        setFeedback({ tipo: "ok", msg: "Nenhum canal criado ainda. Crie um canal abaixo." });
      }
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao listar canais." });
    } finally {
      setCarregandoCanais(false);
    }
  };

  const handleCriarCanal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoCanalNome.trim()) return;
    setCriandoCanal(true);
    setFeedback(null);
    try {
      const res = await CoexyService.createChannel(novoCanalNome.trim(), null);
      setConfig(res.config);
      setCanais((prev) => [res.channel, ...prev]);
      setNovoCanalNome("");
      setFeedback({
        tipo: "ok",
        msg: `Canal "${res.channel.name}" criado. Use o link de conexão para vincular o número.`,
      });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao criar canal." });
    } finally {
      setCriandoCanal(false);
    }
  };

  const handleSelecionarCanal = async (channelId: string) => {
    setCarregandoCanais(true);
    setFeedback(null);
    try {
      const res = await CoexyService.selectChannel(channelId);
      setConfig(res.config);
      setFeedback({
        tipo: "ok",
        msg: `Canal "${res.channel.name}" vinculado com sucesso.`,
      });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao vincular canal." });
    } finally {
      setCarregandoCanais(false);
    }
  };

  const handleSincronizarStatus = async () => {
    setSincronizando(true);
    setFeedback(null);
    try {
      const res = await CoexyService.syncStatus();
      setConfig(res.config);
      setFeedback({ tipo: "ok", msg: "Status do canal e do webhook atualizados." });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao atualizar status." });
    } finally {
      setSincronizando(false);
    }
  };

  const handleRotacionarToken = async () => {
    setRotacionando(true);
    setFeedback(null);
    try {
      const res = await CoexyService.rotateToken(false, null);
      setConfig(res.config);
      setFeedback({ tipo: "ok", msg: "Novo token gerado e atualizado no servidor." });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao gerar novo token." });
    } finally {
      setRotacionando(false);
    }
  };

  const handleAtivarWebhook = async (recreate = false) => {
    setConfigurandoWebhook(true);
    setFeedback(null);
    try {
      const res = await CoexyService.setupWebhook(recreate);
      setConfig(res.config);
      setFeedback({ tipo: "ok", msg: "Webhook ativado e assinatura secreta gravada no servidor." });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao ativar webhook." });
    } finally {
      setConfigurandoWebhook(false);
    }
  };

  const handleSincronizarTemplates = async () => {
    setCarregandoTemplates(true);
    setFeedback(null);
    try {
      const lista = await CoexyService.listTemplates();
      setTemplatesMeta(lista);
      setFeedback({ tipo: "ok", msg: `${lista.length} modelo(s) carregado(s) da conta.` });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao listar modelos." });
    } finally {
      setCarregandoTemplates(false);
    }
  };

  const handleSolicitarSyncCoexistencia = async () => {
    setSyncCoexLoading(true);
    setFeedback(null);
    try {
      await CoexyService.requestCoexistenceSync("both");
      await handleSincronizarStatus();
      setFeedback({
        tipo: "ok",
        msg: "Sincronização de contatos e histórico solicitada.",
      });
    } catch (err: any) {
      setFeedback({ tipo: "erro", msg: err?.message || "Erro ao solicitar sincronização." });
    } finally {
      setSyncCoexLoading(false);
    }
  };

  const statusBadge = () => {
    const st = config?.coexy_channel_status;
    if (st === "active") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Canal Ativo
        </span>
      );
    }
    if (st === "disconnected") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20 text-xs font-semibold">
          <AlertTriangle className="h-3.5 w-3.5" />
          Desconectado
        </span>
      );
    }
    if (st === "pending") {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-xs font-semibold">
          Aguardando conexão
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold">
        Sem canal vinculado
      </span>
    );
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            <Smartphone className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">WhatsApp Oficial (Coexy)</h1>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-0.5">
              Conexão exclusiva via Coexy, webhook automático e modelos aprovados para campanhas.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {statusBadge()}
          <button
            type="button"
            onClick={handleSincronizarStatus}
            disabled={sincronizando || !config?.coexy_api_key_configurada}
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer disabled:opacity-50"
            title="Atualizar status"
          >
            <RefreshCw className={`h-4 w-4 ${sincronizando ? "animate-spin text-sky-600" : ""}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            feedback.tipo === "ok"
              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50"
              : "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50"
          }`}
        >
          {feedback.tipo === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-base font-bold">Canal Conectado</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Vincule o número usando o fluxo oficial de conexão da Coexy.
              </p>
            </div>

            {config?.coexy_channel_id ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Canal:</span>
                    <span className="font-semibold">{config.coexy_channel_name || config.coexy_channel_id}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Número:</span>
                    <span className="font-mono font-semibold">{config.coexy_display_phone_number || "Aguardando"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Phone Number ID:</span>
                    <span className="font-mono">{config.coexy_phone_number_id || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">WABA ID:</span>
                    <span className="font-mono">{config.coexy_waba_id || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="text-zinc-500">Coexistência (App):</span>
                    <span className={config.coexy_coexistence_enabled ? "text-emerald-600 font-semibold" : "text-zinc-500"}>
                      {config.coexy_coexistence_enabled ? "Ativa" : "Padrão"}
                    </span>
                  </div>
                </div>

                {config.coexy_connect_url && (
                  <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 space-y-3">
                    <p className="text-xs text-sky-900 dark:text-sky-200 flex items-start gap-1.5">
                      <Link2 className="h-4 w-4 shrink-0 mt-0.5 text-sky-600" />
                      <span>
                        Abra o link abaixo para conectar ou reconectar o número sem recriar o canal.
                      </span>
                    </p>
                    <div className="flex gap-2">
                      <a
                        href={config.coexy_connect_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {config.coexy_channel_status === "active" ? "Reconectar" : "Conectar WhatsApp"}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(config.coexy_connect_url || "");
                          setCopiadoConnectUrl(true);
                          setTimeout(() => setCopiadoConnectUrl(false), 2000);
                        }}
                        className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiadoConnectUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiadoConnectUrl ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSincronizarStatus}
                    disabled={sincronizando}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-sky-600 ${sincronizando ? "animate-spin" : ""}`} />
                    Atualizar status
                  </button>
                  <button
                    type="button"
                    onClick={handleRotacionarToken}
                    disabled={rotacionando}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${rotacionando ? "animate-spin" : ""}`} />
                    Novo token
                  </button>
                </div>

                {config.coexy_coexistence_enabled && (
                  <button
                    type="button"
                    onClick={handleSolicitarSyncCoexistencia}
                    disabled={syncCoexLoading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                    {syncCoexLoading ? "Solicitando..." : "Sincronizar contatos e histórico (24h)"}
                  </button>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2">
                <Smartphone className="h-9 w-9 mx-auto text-zinc-400" />
                <p className="text-xs text-zinc-500">
                  Informe a chave de API ao lado para listar ou criar seu canal Coexy.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              Saúde, Verificação e Cobrança
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500">Verificação da empresa:</span>
                <span className="font-semibold uppercase">
                  {config?.coexy_verification_status || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" /> Pagamento:
                </span>
                <span className={config?.coexy_payment_configured ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                  {config?.coexy_payment_configured === true
                    ? "Configurado"
                    : config?.coexy_payment_configured === false
                    ? "Pendente"
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500">Qualidade / Tier:</span>
                <span className="font-mono font-semibold">
                  {config?.coexy_quality_rating || "—"} • {config?.coexy_messaging_limit_tier || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Coluna Direita */}
        <div className="lg:col-span-7 space-y-6">
          {/* Credenciais */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-sky-600" />
                  Credenciais Protegidas no Servidor
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  As chaves ficam salvas de forma isolada e nunca são enviadas ao navegador.
                </p>
              </div>
              <a
                href="https://docs.coexy.com.br/"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-sky-600 hover:underline inline-flex items-center gap-1"
              >
                Docs <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <form onSubmit={handleSalvarCredenciais} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Key className="h-3.5 w-3.5" />
                    Chave de API (COEXY_API_KEY)
                  </label>
                  {config?.coexy_api_key_configurada && (
                    <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                      Salva: {config.coexy_api_key_hint || "Configurada"}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={config?.coexy_api_key_configurada ? "•••••••• (digite para trocar)" : "crt_pk_..."}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm font-mono focus:border-sky-500 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <button
                type="button"
                onClick={() => setMostrarAvancado((v) => !v)}
                className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
              >
                {mostrarAvancado ? "Ocultar campos manuais" : "Mostrar campos manuais (opcional)"}
              </button>

              {mostrarAvancado && (
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                      Token do canal {config?.coexy_channel_token_configurado ? "(salvo)" : ""}
                    </label>
                    <input
                      type="password"
                      value={channelTokenInput}
                      onChange={(e) => setChannelTokenInput(e.target.value)}
                      placeholder="Preenchido automaticamente ao vincular o canal"
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                      Segredo HMAC do webhook {config?.coexy_hmac_secret_configurado ? "(salvo)" : ""}
                    </label>
                    <input
                      type="password"
                      value={hmacSecretInput}
                      onChange={(e) => setHmacSecretInput(e.target.value)}
                      placeholder="Salvo automaticamente ao ativar o webhook"
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Phone Number ID</label>
                      <input
                        type="text"
                        value={phoneNumberIdInput}
                        onChange={(e) => setPhoneNumberIdInput(e.target.value)}
                        placeholder={config?.coexy_phone_number_id || "Opcional"}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 mb-1">WABA ID</label>
                      <input
                        type="text"
                        value={wabaIdInput}
                        onChange={(e) => setWabaIdInput(e.target.value)}
                        placeholder={config?.coexy_waba_id || "Opcional"}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="submit"
                  disabled={salvandoCreds}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {salvandoCreds ? "Salvando..." : "Salvar chaves"}
                </button>

                {config?.coexy_api_key_configurada && !confirmandoLimpeza && (
                  <button
                    type="button"
                    onClick={() => setConfirmandoLimpeza(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-500/10 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Limpar chaves
                  </button>
                )}

                {confirmandoLimpeza && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmandoLimpeza(false)}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleLimparCredenciais}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmar
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>

          {/* Canais */}
          {config?.coexy_api_key_configurada && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold">Canais Coexy</h3>
                  <p className="text-xs text-zinc-500">Selecione um canal existente ou crie um novo.</p>
                </div>
                <button
                  type="button"
                  onClick={handleListarCanais}
                  disabled={carregandoCanais}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${carregandoCanais ? "animate-spin" : ""}`} />
                  Listar canais
                </button>
              </div>

              <form onSubmit={handleCriarCanal} className="flex gap-2">
                <input
                  type="text"
                  value={novoCanalNome}
                  onChange={(e) => setNovoCanalNome(e.target.value)}
                  placeholder="Nome do novo canal (ex: WhatsApp Oficial)"
                  className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={criandoCanal || !novoCanalNome.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {criandoCanal ? "Criando..." : "Criar canal"}
                </button>
              </form>

              {canais.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {canais.map((ch) => {
                    const selecionado = ch.id === config.coexy_channel_id;
                    return (
                      <div
                        key={ch.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                          selecionado
                            ? "bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800"
                            : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{ch.name}</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] uppercase bg-zinc-200/70 dark:bg-zinc-800">
                              {ch.status}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {ch.display_phone_number || "Número ainda não conectado"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelecionarCanal(ch.id)}
                          className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer shrink-0 ${
                            selecionado
                              ? "bg-sky-600/15 text-sky-700 dark:text-sky-300"
                              : "bg-sky-600 text-white hover:bg-sky-500"
                          }`}
                        >
                          {selecionado ? "Vinculado" : "Usar canal"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Webhook */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Webhook de Entregas e Leituras</h3>
                <p className="text-xs text-zinc-500">
                  Atualiza automaticamente entregue, lido e a janela de 24h.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  config?.coexy_webhook_ativo
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
                }`}
              >
                {config?.coexy_webhook_ativo ? "Ativo" : "Pendente"}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] text-zinc-600 dark:text-zinc-400 break-all">
              {config?.coexy_webhook_url || webhookUrl}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleAtivarWebhook(false)}
                disabled={configurandoWebhook || !config?.coexy_api_key_configurada}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {configurandoWebhook ? "Ativando..." : config?.coexy_webhook_ativo ? "Sincronizar webhook" : "Ativar webhook"}
              </button>
              {config?.coexy_webhook_ativo && (
                <button
                  type="button"
                  onClick={() => handleAtivarWebhook(true)}
                  disabled={configurandoWebhook}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Recriar segredo
                </button>
              )}
            </div>
          </div>

          {/* Modelos aprovados */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-sky-600" />
                  Modelos de Mensagem (Templates)
                </h3>
                <p className="text-xs text-zinc-500">
                  Necessários para disparar campanhas fora da janela de 24 horas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSincronizarTemplates}
                disabled={carregandoTemplates || !config?.coexy_channel_token_configurado}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${carregandoTemplates ? "animate-spin" : ""}`} />
                Carregar modelos
              </button>
            </div>

            {templatesMeta.length > 0 && (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {templatesMeta.map((tpl) => (
                  <div
                    key={`${tpl.name}-${tpl.language}`}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{tpl.name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {tpl.language} • {tpl.category}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        tpl.status === "APPROVED"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : tpl.status === "PENDING"
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          : "bg-red-500/10 text-red-700 dark:text-red-400"
                      }`}
                    >
                      {tpl.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
