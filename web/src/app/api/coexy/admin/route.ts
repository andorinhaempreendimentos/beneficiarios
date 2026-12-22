import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedContext } from "@/lib/coexy/auth";

const COEXY_API_BASE = "https://api.coexy.com.br/functions/v1/api";
const COEXY_META_PROXY_BASE = "https://api.coexy.com.br/functions/v1/meta-proxy";

function maskKey(key?: string | null): string | null {
  if (!key || !key.trim()) return null;
  const clean = key.trim();
  if (clean.length <= 12) return "••••••••";
  return `${clean.slice(0, 7)}••••${clean.slice(-4)}`;
}

function sanitizeChannel(ch: Record<string, unknown> | null) {
  if (!ch) return null;
  const safe = { ...ch };
  delete safe.channel_token;
  return safe;
}

function resolveWebhookUrl(req: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (envUrl) return `${envUrl.replace(/\/$/, "")}/api/coexy/webhook`;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  return `${proto}://${host}/api/coexy/webhook`;
}

async function getOrCreateSystemRow(sb: any) {
  const { data } = await sb
    .from("config_whatsapp_sistema")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (data) return data;

  const { data: created, error } = await sb
    .from("config_whatsapp_sistema")
    .insert({ provedor_ativo: "coexy" })
    .select("*")
    .single();
  if (error) throw error;
  return created;
}

async function getOrCreateSecretsRow(sb: any) {
  const { data } = await sb
    .from("config_coexy_secrets")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (data) return data;

  const { data: created, error } = await sb
    .from("config_coexy_secrets")
    .insert({ api_key: null, channel_token: null, hmac_secret: null })
    .select("*")
    .single();
  if (error) throw error;
  return created;
}

async function syncChannelIntoSystemConfig(sb: any, sysId: string, secretId: string, channel: any) {
  if (!channel) return null;

  if (channel.channel_token) {
    await sb
      .from("config_coexy_secrets")
      .update({
        channel_token: channel.channel_token,
        updated_at: new Date().toISOString(),
      })
      .eq("id", secretId);
  }

  const updateData: Record<string, unknown> = {
    coexy_channel_id: channel.id || null,
    coexy_channel_name: channel.name || null,
    coexy_channel_status: channel.status || null,
    coexy_connect_url: channel.connect_url || null,
    coexy_display_phone_number: channel.display_phone_number || null,
    coexy_phone_number_id: channel.phone_number_id || null,
    coexy_waba_id: channel.waba_id || null,
    coexy_channel_token_expires_at: channel.channel_token_expires_at || null,
    coexy_coexistence_enabled: Boolean(channel.coexistence?.enabled),
    coexy_sync_deadline: channel.coexistence?.sync_deadline || null,
    coexy_contacts_sync_requested_at: channel.coexistence?.contacts_sync_requested_at || null,
    coexy_history_sync_requested_at: channel.coexistence?.history_sync_requested_at || null,
    coexy_verification_status: channel.verification?.status || null,
    coexy_verification_url: channel.verification?.url || null,
    coexy_payment_configured:
      channel.payment?.configured !== undefined ? channel.payment.configured : null,
    updated_at: new Date().toISOString(),
  };

  if (channel.channel_token) {
    updateData.coexy_channel_token_configurado = true;
  }

  const { data: updated, error } = await sb
    .from("config_whatsapp_sistema")
    .update(updateData)
    .eq("id", sysId)
    .select("*")
    .single();

  if (error) throw error;
  return updated;
}

async function coexyManagementRequest(
  path: string,
  apiKey: string,
  method = "GET",
  body?: unknown
) {
  const res = await fetch(`${COEXY_API_BASE}${path}`, {
    method,
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After") || "60";
    throw new Error(`Limite temporário da Coexy atingido. Tente novamente em ${retryAfter}s.`);
  }

  if (res.status === 204) return null;

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || json?.message || `Erro Coexy Management API [HTTP ${res.status}]`);
  }
  return json;
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedContext();
    if (!auth) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    const sb = createAdminClient() as any;
    const sysRow = await getOrCreateSystemRow(sb);
    const secretRow = await getOrCreateSecretsRow(sb);

    const resolvedApiKey = secretRow.api_key || process.env.COEXY_API_KEY || "";
    const resolvedChannelToken = secretRow.channel_token || process.env.COEXY_CHANNEL_TOKEN || "";
    const resolvedHmacSecret = secretRow.hmac_secret || process.env.COEXY_HMAC_SECRET || "";

    // Ações de leitura permitidas também para coordenadores (templates / config operacional sem segredos)
    if (action === "get_config") {
      return NextResponse.json({
        sucesso: true,
        config: {
          ...sysRow,
          coexy_api_key_configurada: Boolean(resolvedApiKey),
          coexy_api_key_hint: sysRow.coexy_api_key_hint || maskKey(resolvedApiKey),
          coexy_channel_token_configurado: Boolean(resolvedChannelToken),
          coexy_hmac_secret_configurado: Boolean(resolvedHmacSecret),
        },
      });
    }

    if (action === "list_templates") {
      const wabaId = String(body?.wabaId || sysRow.coexy_waba_id || "").trim();
      if (!resolvedChannelToken) {
        return NextResponse.json(
          { error: "Token do canal não configurado. Crie ou vincule o canal primeiro." },
          { status: 400 }
        );
      }
      if (!wabaId) {
        return NextResponse.json(
          { error: "WABA ID ainda indisponível. Conecte o número pelo link de conexão." },
          { status: 400 }
        );
      }

      const url = `${COEXY_META_PROXY_BASE}/${wabaId}/message_templates?fields=name,status,category,language,components&limit=100`;
      const res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${resolvedChannelToken}`,
        },
        cache: "no-store",
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json(
          {
            sucesso: false,
            error:
              data?.coexy?.message ||
              data?.error?.message ||
              data?.error ||
              `Erro ao buscar modelos [HTTP ${res.status}]`,
          },
          { status: res.status }
        );
      }

      return NextResponse.json({
        sucesso: true,
        templates: data?.data || [],
      });
    }

    // Demais ações são restritas a administradores
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Apenas administradores podem alterar a configuração do WhatsApp." },
        { status: 403 }
      );
    }

    if (action === "save_credentials") {
      const apiKeyInput = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
      const channelTokenInput = typeof body?.channelToken === "string" ? body.channelToken.trim() : "";
      const hmacSecretInput = typeof body?.hmacSecret === "string" ? body.hmacSecret.trim() : "";
      const phoneNumberIdInput = typeof body?.phoneNumberId === "string" ? body.phoneNumberId.trim() : "";
      const wabaIdInput = typeof body?.wabaId === "string" ? body.wabaId.trim() : "";

      const secretUpdate: Record<string, unknown> = { updated_at: new Date().toISOString() };
      const sysUpdate: Record<string, unknown> = { updated_at: new Date().toISOString() };

      if (apiKeyInput) {
        secretUpdate.api_key = apiKeyInput;
        sysUpdate.coexy_api_key_configurada = true;
        sysUpdate.coexy_api_key_hint = maskKey(apiKeyInput);
      }
      if (channelTokenInput) {
        secretUpdate.channel_token = channelTokenInput;
        sysUpdate.coexy_channel_token_configurado = true;
      }
      if (hmacSecretInput) {
        secretUpdate.hmac_secret = hmacSecretInput;
        sysUpdate.coexy_hmac_secret_configurado = true;
      }
      if (phoneNumberIdInput) {
        sysUpdate.coexy_phone_number_id = phoneNumberIdInput;
      }
      if (wabaIdInput) {
        sysUpdate.coexy_waba_id = wabaIdInput;
      }

      await sb.from("config_coexy_secrets").update(secretUpdate).eq("id", secretRow.id);
      const { data: updatedSys, error: sysErr } = await sb
        .from("config_whatsapp_sistema")
        .update(sysUpdate)
        .eq("id", sysRow.id)
        .select("*")
        .single();
      if (sysErr) throw sysErr;

      const keyParaTeste = apiKeyInput || resolvedApiKey;
      let channels: any[] = [];
      if (keyParaTeste) {
        try {
          const list = await coexyManagementRequest("/channels", keyParaTeste, "GET");
          if (Array.isArray(list)) {
            channels = list.map(sanitizeChannel);
          }
        } catch (err: any) {
          return NextResponse.json(
            {
              sucesso: false,
              error: `Chave salva, mas a Coexy recusou a validação: ${err.message}`,
              config: updatedSys,
            },
            { status: 400 }
          );
        }
      }

      return NextResponse.json({
        sucesso: true,
        config: updatedSys,
        channels,
      });
    }

    if (action === "clear_credentials") {
      await sb
        .from("config_coexy_secrets")
        .update({
          api_key: null,
          channel_token: null,
          hmac_secret: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", secretRow.id);

      const { data: updated, error } = await sb
        .from("config_whatsapp_sistema")
        .update({
          coexy_api_key_configurada: false,
          coexy_api_key_hint: null,
          coexy_channel_token_configurado: false,
          coexy_hmac_secret_configurado: false,
          coexy_channel_id: null,
          coexy_channel_name: null,
          coexy_channel_status: null,
          coexy_connect_url: null,
          coexy_display_phone_number: null,
          coexy_phone_number_id: null,
          coexy_waba_id: null,
          coexy_webhook_id: null,
          coexy_webhook_ativo: false,
          coexy_verification_status: null,
          coexy_verification_url: null,
          coexy_payment_configured: null,
          coexy_coexistence_enabled: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sysRow.id)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ sucesso: true, config: updated });
    }

    if (action === "list_channels") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "Configure a COEXY_API_KEY antes de listar canais." }, { status: 400 });
      }
      const list = await coexyManagementRequest("/channels", resolvedApiKey, "GET");
      const channels = Array.isArray(list) ? list.map(sanitizeChannel) : [];
      return NextResponse.json({ sucesso: true, channels });
    }

    if (action === "create_channel") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "Configure a COEXY_API_KEY antes de criar um canal." }, { status: 400 });
      }
      const name = String(body?.name || "").trim();
      if (!name) {
        return NextResponse.json({ error: "Informe um nome identificador para o canal." }, { status: 400 });
      }

      const payload: Record<string, unknown> = { name };
      if (body?.tokenExpiresInDays !== undefined) {
        payload.token_expires_in_days = body.tokenExpiresInDays;
      }

      const created = await coexyManagementRequest("/channels", resolvedApiKey, "POST", payload);
      const updatedSys = await syncChannelIntoSystemConfig(sb, sysRow.id, secretRow.id, created);

      return NextResponse.json({
        sucesso: true,
        channel: sanitizeChannel(created),
        config: updatedSys,
      });
    }

    if (action === "select_channel") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "Configure a COEXY_API_KEY antes de vincular um canal." }, { status: 400 });
      }
      const channelId = String(body?.channelId || "").trim();
      if (!channelId) {
        return NextResponse.json({ error: "Informe o ID do canal." }, { status: 400 });
      }

      const channel = await coexyManagementRequest(`/channels/${channelId}`, resolvedApiKey, "GET");
      const updatedSys = await syncChannelIntoSystemConfig(sb, sysRow.id, secretRow.id, channel);

      return NextResponse.json({
        sucesso: true,
        channel: sanitizeChannel(channel),
        config: updatedSys,
      });
    }

    if (action === "sync_status") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "COEXY_API_KEY não configurada." }, { status: 400 });
      }

      const targetChannelId = String(body?.channelId || sysRow.coexy_channel_id || "").trim();
      let updatedSys = sysRow;
      let channelSafe = null;

      if (targetChannelId) {
        const channel = await coexyManagementRequest(`/channels/${targetChannelId}`, resolvedApiKey, "GET");
        updatedSys = await syncChannelIntoSystemConfig(sb, sysRow.id, secretRow.id, channel);
        channelSafe = sanitizeChannel(channel);
      }

      const webhookUrlEsperada = resolveWebhookUrl(req);
      const webhooks = await coexyManagementRequest("/webhooks", resolvedApiKey, "GET");
      const hookEncontrado = Array.isArray(webhooks)
        ? webhooks.find((w: any) => w.url === webhookUrlEsperada && w.status === "active")
        : null;

      const { data: finalSys } = await sb
        .from("config_whatsapp_sistema")
        .update({
          coexy_webhook_id: hookEncontrado?.id || updatedSys.coexy_webhook_id || null,
          coexy_webhook_url: hookEncontrado?.url || webhookUrlEsperada,
          coexy_webhook_ativo: Boolean(hookEncontrado && resolvedHmacSecret),
          updated_at: new Date().toISOString(),
        })
        .eq("id", sysRow.id)
        .select("*")
        .single();

      return NextResponse.json({
        sucesso: true,
        channel: channelSafe,
        config: finalSys || updatedSys,
        webhook: hookEncontrado || null,
      });
    }

    if (action === "rotate_token") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "COEXY_API_KEY não configurada." }, { status: 400 });
      }
      const targetChannelId = String(body?.channelId || sysRow.coexy_channel_id || "").trim();
      if (!targetChannelId) {
        return NextResponse.json({ error: "Nenhum canal Coexy vinculado." }, { status: 400 });
      }

      const payload: Record<string, unknown> = {
        rotate_connect_url: Boolean(body?.rotateConnectUrl),
      };
      if (body?.tokenExpiresInDays !== undefined) {
        payload.token_expires_in_days = body.tokenExpiresInDays;
      }

      const rotated = await coexyManagementRequest(
        `/channels/${targetChannelId}/rotate-token`,
        resolvedApiKey,
        "POST",
        payload
      );
      const updatedSys = await syncChannelIntoSystemConfig(sb, sysRow.id, secretRow.id, rotated);

      return NextResponse.json({
        sucesso: true,
        channel: sanitizeChannel(rotated),
        config: updatedSys,
      });
    }

    if (action === "setup_webhook") {
      if (!resolvedApiKey) {
        return NextResponse.json({ error: "COEXY_API_KEY não configurada." }, { status: 400 });
      }

      const webhookUrl = resolveWebhookUrl(req);
      const eventos = [
        "messages",
        "smb_message_echoes",
        "message_template_status_update",
        "message_template_quality_update",
        "phone_number_quality_update",
        "account_alerts",
        "account_update",
        "channel_status_update",
        "channel_health_update",
        "history",
        "smb_app_state_sync",
      ];

      const existingList = await coexyManagementRequest("/webhooks", resolvedApiKey, "GET");
      const existing = Array.isArray(existingList)
        ? existingList.find((w: any) => w.url === webhookUrl)
        : null;

      const needsRecreate = Boolean(body?.recreate) || !resolvedHmacSecret;
      const webhookName = String(
        body?.webhookName || process.env.COEXY_WEBHOOK_NAME || "Sistema Pesquisas Coexy"
      ).trim();

      let hookResult: any = existing;

      if (existing && !needsRecreate) {
        hookResult = await coexyManagementRequest(`/webhooks/${existing.id}`, resolvedApiKey, "PATCH", {
          name: webhookName,
          url: webhookUrl,
          status: "active",
          payload_format: "meta",
          events: eventos,
        });
        if (sysRow.coexy_channel_id) {
          await coexyManagementRequest(
            `/webhooks/${existing.id}/channels/${sysRow.coexy_channel_id}`,
            resolvedApiKey,
            "POST"
          ).catch(() => {});
        }
      } else {
        if (existing) {
          await coexyManagementRequest(`/webhooks/${existing.id}`, resolvedApiKey, "DELETE");
        }

        hookResult = await coexyManagementRequest("/webhooks", resolvedApiKey, "POST", {
          name: webhookName,
          url: webhookUrl,
          payload_format: "meta",
          events: eventos,
        });

        if (hookResult?.hmac_secret) {
          await sb
            .from("config_coexy_secrets")
            .update({
              hmac_secret: hookResult.hmac_secret,
              updated_at: new Date().toISOString(),
            })
            .eq("id", secretRow.id);
        }
      }

      const { data: updatedSys, error } = await sb
        .from("config_whatsapp_sistema")
        .update({
          coexy_webhook_id: hookResult?.id || null,
          coexy_webhook_url: webhookUrl,
          coexy_webhook_ativo: true,
          coexy_hmac_secret_configurado: Boolean(hookResult?.hmac_secret || resolvedHmacSecret),
          updated_at: new Date().toISOString(),
        })
        .eq("id", sysRow.id)
        .select("*")
        .single();
      if (error) throw error;

      return NextResponse.json({
        sucesso: true,
        config: updatedSys,
        webhookId: hookResult?.id,
      });
    }

    if (action === "request_coexistence_sync") {
      const phoneNumberId = sysRow.coexy_phone_number_id;
      if (!resolvedChannelToken || !phoneNumberId) {
        return NextResponse.json(
          { error: "Canal ainda não conectado para solicitar sincronização." },
          { status: 400 }
        );
      }

      const syncType = body?.syncType || "both";
      const types: Array<"smb_app_state_sync" | "history"> =
        syncType === "both" ? ["smb_app_state_sync", "history"] : [syncType];

      const resultados: Record<string, unknown> = {};
      for (const st of types) {
        const res = await fetch(`${COEXY_META_PROXY_BASE}/${phoneNumberId}/smb_app_data`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resolvedChannelToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            sync_type: st,
          }),
        });
        resultados[st] = await res.json().catch(() => ({ status: res.status }));
      }

      return NextResponse.json({ sucesso: true, resultados });
    }

    return NextResponse.json({ error: `Ação desconhecida: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error("Erro em /api/coexy/admin:", err);
    return NextResponse.json(
      { error: err?.message || "Erro interno ao comunicar com a Coexy." },
      { status: 500 }
    );
  }
}
