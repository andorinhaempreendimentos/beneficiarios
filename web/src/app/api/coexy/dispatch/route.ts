import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedContext, normalizePhoneDigits } from "@/lib/coexy/auth";

const COEXY_META_PROXY_BASE = "https://api.coexy.com.br/functions/v1/meta-proxy";

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedContext();
    if (!auth) {
      return NextResponse.json({ sucesso: false, erro: "Não autorizado." }, { status: 401 });
    }
    if (!auth.isAdmin && !auth.isCoordenador) {
      return NextResponse.json(
        { sucesso: false, erro: "Sem permissão para disparar mensagens." },
        { status: 403 }
      );
    }

    const sb = createAdminClient() as any;
    const [{ data: sysConfig }, { data: secrets }] = await Promise.all([
      sb.from("config_whatsapp_sistema").select("*").limit(1).maybeSingle(),
      sb.from("config_coexy_secrets").select("*").limit(1).maybeSingle(),
    ]);

    if (!sysConfig) {
      return NextResponse.json(
        {
          sucesso: false,
          erro: "Configuração do WhatsApp não inicializada. Configure o canal em WhatsApp.",
        },
        { status: 400 }
      );
    }

    const channelToken = secrets?.channel_token || process.env.COEXY_CHANNEL_TOKEN || "";
    const phoneNumberId = sysConfig.coexy_phone_number_id || "";

    if (!channelToken || !phoneNumberId) {
      return NextResponse.json(
        {
          sucesso: false,
          erro: "Canal Coexy incompleto. Conclua a conexão do número na tela de WhatsApp.",
        },
        { status: 400 }
      );
    }

    if (sysConfig.coexy_channel_status && sysConfig.coexy_channel_status !== "active") {
      return NextResponse.json(
        {
          sucesso: false,
          reconectarNecessario: true,
          connectUrl: sysConfig.coexy_connect_url,
          erro: `Canal Coexy está com status "${sysConfig.coexy_channel_status}". Reconecte antes de enviar.`,
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const formattedPhone = normalizePhoneDigits(body?.telefone || "");
    if (formattedPhone.length < 12) {
      return NextResponse.json(
        { sucesso: false, erro: "Número de telefone incompleto ou inválido." },
        { status: 400 }
      );
    }

    const modo = body?.modo === "text" ? "text" : "template";
    const metaPayload: Record<string, unknown> = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: formattedPhone,
    };

    if (body?.idempotencyKey) {
      metaPayload.idempotency_key = String(body.idempotencyKey);
    }

    if (modo === "text") {
      const texto = String(body?.textBody || "").trim();
      if (!texto) {
        return NextResponse.json(
          { sucesso: false, erro: "Corpo da mensagem vazio." },
          { status: 400 }
        );
      }
      metaPayload.type = "text";
      metaPayload.text = {
        preview_url: true,
        body: texto,
      };
    } else {
      const tpl = body?.template;
      if (!tpl?.name) {
        return NextResponse.json(
          {
            sucesso: false,
            erro: "Selecione um modelo aprovado para disparos fora da janela de 24h.",
          },
          { status: 400 }
        );
      }

      const components: any[] = [];
      if (Array.isArray(tpl.headerParameters) && tpl.headerParameters.length > 0) {
        components.push({ type: "header", parameters: tpl.headerParameters });
      }
      if (Array.isArray(tpl.bodyParameters) && tpl.bodyParameters.length > 0) {
        components.push({ type: "body", parameters: tpl.bodyParameters });
      }
      if (Array.isArray(tpl.buttonComponents) && tpl.buttonComponents.length > 0) {
        components.push(...tpl.buttonComponents);
      }

      metaPayload.type = "template";
      metaPayload.template = {
        name: tpl.name,
        language: { code: tpl.language || "pt_BR" },
        ...(components.length > 0 ? { components } : {}),
      };
    }

    const url = `${COEXY_META_PROXY_BASE}/${phoneNumberId}/messages`;
    const metaRes = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${channelToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(metaPayload),
    });

    const metaJson = await metaRes.json().catch(() => ({}));
    const tipoDestinatario =
      body?.tipoDestinatario === "funcionario" || body?.tipoDestinatario === "coordenador"
        ? body.tipoDestinatario
        : "beneficiario";

    if (!metaRes.ok) {
      const metaCode = metaJson?.error?.code;
      const coexyCode = metaJson?.code;
      let erroMsg =
        metaJson?.coexy?.message ||
        metaJson?.error?.message ||
        metaJson?.error ||
        `Erro ao enviar pelo WhatsApp [HTTP ${metaRes.status}]`;

      let reconectarNecessario = false;
      let retryAfter: number | undefined;

      if (metaRes.status === 429) {
        retryAfter = Number(metaRes.headers.get("Retry-After") || "10");
        erroMsg = `Limite temporário de envio atingido. Aguarde ${retryAfter}s.`;
      } else if (
        metaRes.status === 503 ||
        coexyCode === "CHANNEL_DISCONNECTED" ||
        metaCode === 133010
      ) {
        reconectarNecessario = true;
        await sb
          .from("config_whatsapp_sistema")
          .update({
            coexy_channel_status: "disconnected",
            updated_at: new Date().toISOString(),
          })
          .eq("id", sysConfig.id);
        erroMsg =
          "Conexão com o WhatsApp caiu (503/133010). Não exclua o canal: reconecte pelo link de conexão.";
      } else if (metaCode === 131047) {
        erroMsg =
          "Contato fora da janela de 24h (#131047). Utilize um modelo de mensagem aprovado.";
      } else if (metaRes.status === 401 && coexyCode === "token_expired") {
        erroMsg = "Token do canal expirado. Gere um novo token na tela de WhatsApp.";
      }

      if (body?.registrarLog !== false) {
        await sb.from("disparo_whatsapp_log").insert({
          campanha_id: body.campanhaId || null,
          pesquisa_id: body.pesquisaId || null,
          objeto_id: body.objetoId || null,
          beneficiario_id: tipoDestinatario === "beneficiario" ? body.beneficiarioId || null : null,
          funcionario_id: tipoDestinatario !== "beneficiario" ? body.funcionarioId || null : null,
          tipo_destinatario: tipoDestinatario,
          destinatario_nome: body.destinatarioNome || null,
          telefone: String(body.telefone).replace(/\D/g, ""),
          status: "erro",
          provedor: "coexy",
          canal_id: phoneNumberId,
          erro: erroMsg,
        });
      }

      return NextResponse.json({
        sucesso: false,
        erro: erroMsg,
        metaCode,
        rateLimited: metaRes.status === 429,
        retryAfter,
        reconectarNecessario,
      });
    }

    const wamid = metaJson?.messages?.[0]?.id || metaJson?.id || null;

    if (body?.registrarLog !== false) {
      await sb.from("disparo_whatsapp_log").insert({
        campanha_id: body.campanhaId || null,
        pesquisa_id: body.pesquisaId || null,
        objeto_id: body.objetoId || null,
        beneficiario_id: tipoDestinatario === "beneficiario" ? body.beneficiarioId || null : null,
        funcionario_id: tipoDestinatario !== "beneficiario" ? body.funcionarioId || null : null,
        tipo_destinatario: tipoDestinatario,
        destinatario_nome: body.destinatarioNome || null,
        telefone: String(body.telefone).replace(/\D/g, ""),
        status: "enviado",
        provedor: "coexy",
        message_id: wamid,
        canal_id: phoneNumberId,
      });
    }

    return NextResponse.json({
      sucesso: true,
      messageId: wamid,
      provedor: "coexy",
    });
  } catch (err: any) {
    console.error("Erro em /api/coexy/dispatch:", err);
    return NextResponse.json(
      { sucesso: false, erro: err?.message || "Falha interna ao enviar mensagem." },
      { status: 500 }
    );
  }
}
