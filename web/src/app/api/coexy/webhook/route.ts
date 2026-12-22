import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhoneDigits } from "@/lib/coexy/auth";

const STATUS_RANK: Record<string, number> = {
  erro: 0,
  enviado: 1,
  entregue: 2,
  lido: 3,
};

function verifyHmacSignature(rawBody: string, headerValue: string, secret: string): boolean {
  if (!headerValue || !headerValue.startsWith("sha256=") || !secret) return false;
  const receivedHex = headerValue.slice(7);
  if (receivedHex.length === 0 || receivedHex.length % 2 !== 0) return false;

  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const receivedBuf = Buffer.from(receivedHex, "hex");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function readEvents(body: Record<string, unknown>): Array<{ field: string | null; value: Record<string, any> }> {
  if (!Array.isArray(body.entry)) {
    return [{ field: null, value: body as Record<string, any> }];
  }
  return body.entry.flatMap((e: any) =>
    Array.isArray(e?.changes)
      ? e.changes.map((c: any) => ({ field: c?.field ?? null, value: c?.value ?? {} }))
      : []
  );
}

async function processStatusUpdate(sb: any, st: Record<string, any>) {
  const wamid = st.id as string | undefined;
  const metaStatus = st.status as string | undefined;
  if (!wamid || !metaStatus) return;

  let mappedStatus: "enviado" | "entregue" | "lido" | "erro";
  if (metaStatus === "sent") mappedStatus = "enviado";
  else if (metaStatus === "delivered") mappedStatus = "entregue";
  else if (metaStatus === "read") mappedStatus = "lido";
  else if (metaStatus === "failed") mappedStatus = "erro";
  else return;

  const eventTs = st.timestamp
    ? new Date(Number(st.timestamp) * 1000).toISOString()
    : new Date().toISOString();

  const { data: existingLog } = await sb
    .from("disparo_whatsapp_log")
    .select("id, status, entregue_em, lido_em")
    .eq("message_id", wamid)
    .maybeSingle();

  if (!existingLog) return;

  const currentRank = STATUS_RANK[existingLog.status] ?? 1;
  const newRank = STATUS_RANK[mappedStatus] ?? 1;
  const updatePayload: Record<string, unknown> = {};

  if (mappedStatus === "erro") {
    if (currentRank <= 1) updatePayload.status = "erro";
    const err0 = Array.isArray(st.errors) ? st.errors[0] : null;
    if (err0) {
      updatePayload.erro = `[#${err0.code || "META"}] ${err0.title || err0.message || "Falha na entrega"}`;
    }
  } else if (newRank > currentRank) {
    updatePayload.status = mappedStatus;
    updatePayload.event_timestamp = eventTs;
  }

  if ((mappedStatus === "entregue" || mappedStatus === "lido") && !existingLog.entregue_em) {
    updatePayload.entregue_em = eventTs;
  }
  if (mappedStatus === "lido" && !existingLog.lido_em) {
    updatePayload.lido_em = eventTs;
  }

  if (st.pricing) {
    if (st.pricing.category) updatePayload.pricing_category = st.pricing.category;
    if (st.pricing.billable !== undefined) updatePayload.billable = Boolean(st.pricing.billable);
    if (st.pricing.type) updatePayload.pricing_type = st.pricing.type;
  }

  if (Object.keys(updatePayload).length > 0) {
    await sb.from("disparo_whatsapp_log").update(updatePayload).eq("id", existingLog.id);
  }
}

async function processIncomingMessage(sb: any, msg: Record<string, any>, value: Record<string, any>) {
  const phone = normalizePhoneDigits(String(msg.from || ""));
  if (!phone) return;

  const phoneNumberId = (value.metadata as any)?.phone_number_id ?? null;
  const msgTimeMs = msg.timestamp ? Number(msg.timestamp) * 1000 : Date.now();
  const ultimaRecebidaIso = new Date(msgTimeMs).toISOString();
  const janelaAteIso = new Date(msgTimeMs + 24 * 60 * 60 * 1000).toISOString();
  const contacts = Array.isArray(value.contacts) ? value.contacts : [];
  const nomePerfil = contacts[0]?.profile?.name ?? null;

  await sb.from("whatsapp_contatos_janela").upsert(
    {
      telefone: phone,
      phone_number_id: phoneNumberId,
      nome_perfil: nomePerfil,
      ultimo_wamid: msg.id || null,
      ultima_mensagem_recebida_em: ultimaRecebidaIso,
      janela_aberta_ate: janelaAteIso,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "telefone" }
  );
}

async function processSystemEvent(sb: any, value: Record<string, any>) {
  const { data: sysRow } = await sb
    .from("config_whatsapp_sistema")
    .select("id, coexy_channel_id")
    .limit(1)
    .maybeSingle();

  if (!sysRow) return;
  if (sysRow.coexy_channel_id && value.channel_id && value.channel_id !== sysRow.coexy_channel_id) {
    return;
  }

  if (value.event === "channel_status_update") {
    const patch: Record<string, unknown> = {
      coexy_channel_status: value.status || null,
      updated_at: new Date().toISOString(),
    };
    if (value.channel_id) patch.coexy_channel_id = value.channel_id;
    if (value.phone_number_id) patch.coexy_phone_number_id = value.phone_number_id;
    if (value.waba_id) patch.coexy_waba_id = value.waba_id;
    if (value.display_phone_number) patch.coexy_display_phone_number = value.display_phone_number;
    await sb.from("config_whatsapp_sistema").update(patch).eq("id", sysRow.id);
    return;
  }

  if (value.event === "channel_health_update") {
    const patch: Record<string, unknown> = {
      coexy_health_state: value.health_state || null,
      coexy_quality_rating: value.quality_rating || null,
      coexy_messaging_limit_tier: value.messaging_limit_tier || null,
      updated_at: new Date().toISOString(),
    };
    if (value.phone_status === "DISCONNECTED") {
      patch.coexy_channel_status = "disconnected";
    }
    await sb.from("config_whatsapp_sistema").update(patch).eq("id", sysRow.id);
  }
}

export async function GET() {
  return NextResponse.json({ status: "online", message: "Coexy Webhook ativo." });
}

export async function POST(req: Request) {
  const sb = createAdminClient() as any;
  const rawBody = await req.text();
  const signature =
    req.headers.get("x-hub-signature-256") ?? req.headers.get("x-coexy-signature") ?? "";
  const webhookId = req.headers.get("webhook-id");

  const { data: secretRow } = await sb
    .from("config_coexy_secrets")
    .select("hmac_secret")
    .limit(1)
    .maybeSingle();

  const secret = secretRow?.hmac_secret || process.env.COEXY_HMAC_SECRET || "";
  if (!secret) {
    return new NextResponse("Server Misconfigured", { status: 500 });
  }

  if (!verifyHmacSignature(rawBody, signature, secret)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  try {
    if (webhookId) {
      const { data: jaProcessado } = await sb
        .from("coexy_webhook_entregas")
        .select("webhook_id")
        .eq("webhook_id", webhookId)
        .maybeSingle();
      if (jaProcessado) {
        return new NextResponse("OK", { status: 200 });
      }
    }

    for (const { field, value } of readEvents(parsed)) {
      if (
        value.event === "channel_status_update" ||
        value.event === "channel_health_update" ||
        field === "channel_status_update" ||
        field === "channel_health_update"
      ) {
        await processSystemEvent(sb, value);
        continue;
      }

      if (Array.isArray(value.messages)) {
        for (const msg of value.messages) {
          await processIncomingMessage(sb, msg, value);
        }
      }

      if (Array.isArray(value.statuses)) {
        for (const st of value.statuses) {
          await processStatusUpdate(sb, st);
        }
      }
    }

    if (webhookId) {
      await sb
        .from("coexy_webhook_entregas")
        .upsert(
          { webhook_id: webhookId, evento: "processed" },
          { onConflict: "webhook_id", ignoreDuplicates: true }
        );
    }

    return new NextResponse("OK", { status: 200 });
  } catch (err) {
    console.error("Erro ao processar webhook Coexy:", err);
    return new NextResponse("OK", { status: 200 });
  }
}
