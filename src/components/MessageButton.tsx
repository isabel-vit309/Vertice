// Botão "Enviar mensagem" no perfil de outra pessoa. Com conexão firmada (ou solicitação já aceita),
// abre a conversa; sem conexão, envia uma solicitação — se a pessoa aceita mensagens de quem não é
// conexão (Configurações). A solicitação cai em Mensagens > Solicitações de quem recebe.
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { FiLock, FiMessageSquare, FiSend } from "react-icons/fi";
import { useNavigate } from "react-router-dom";

import { Dialog, outlineButton, primaryButton } from "./ProfileUI";
import { api } from "../services/api";
import type { ContactStatus } from "../services/api";

export default function MessageButton({ userId, name, viewer }: { userId: number; name: string; viewer: "investor" | "startup" }) {
  const navigate = useNavigate();
  const base = viewer === "investor" ? "/investors" : "/startups";
  const [status, setStatus] = useState<ContactStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.mensagensDiretas
      .situacao(userId)
      .then((found) => active && setStatus(found))
      .catch(() => active && setStatus(null));
    return () => {
      active = false;
    };
  }, [userId]);

  if (!status) return null;

  const conversation = status.connectionConversationId ?? status.request?.conversationId ?? null;
  const request = status.request;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const created = await api.mensagensDiretas.solicitar(userId, text.trim());
      setStatus((current) => (current ? { ...current, request: created } : current));
      setOpen(false);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  let content;
  if (conversation) {
    content = (
      <button type="button" onClick={() => navigate(`${base}/mensagens?conversa=${conversation}`)} className={primaryButton("w-full sm:w-auto")}>
        <FiMessageSquare aria-hidden="true" /> Enviar mensagem
      </button>
    );
  } else if (request?.status === "PENDENTE" && request.mine) {
    content = <span className="inline-flex items-center gap-2 rounded-md bg-[#F3F4F6] px-4 py-2 text-xs text-[#666666]"><FiSend aria-hidden="true" /> Solicitação enviada</span>;
  } else if (request?.status === "PENDENTE") {
    content = (
      <button type="button" onClick={() => navigate(`${base}/mensagens?aba=solicitacoes`)} className={primaryButton("w-full sm:w-auto")}>
        <FiMessageSquare aria-hidden="true" /> Responder solicitação
      </button>
    );
  } else if (request?.status === "RECUSADA" && request.mine) {
    content = <span className="inline-flex items-center gap-2 rounded-md bg-[#F3F4F6] px-4 py-2 text-xs text-[#666666]"><FiLock aria-hidden="true" /> Solicitação não aceita</span>;
  } else if (status.acceptsRequests) {
    content = (
      <button type="button" onClick={() => setOpen(true)} className={outlineButton("w-full sm:w-auto")}>
        <FiMessageSquare aria-hidden="true" /> Enviar mensagem
      </button>
    );
  } else {
    content = (
      <span title="Este perfil só recebe mensagens de conexões do matching" className="inline-flex items-center gap-2 rounded-md bg-[#F3F4F6] px-4 py-2 text-xs text-[#666666]">
        <FiLock aria-hidden="true" /> Recebe mensagens só de conexões
      </span>
    );
  }

  return (
    <>
      {content}
      {open && (
        <Dialog title={`Mensagem para ${name}`} onClose={() => setOpen(false)}>
          <form onSubmit={send} className="grid gap-3">
            <p className="text-[11px] leading-relaxed text-[#777777]">
              Vocês ainda não são conexões. A mensagem chega como solicitação: {name} decide se aceita a conversa.
            </p>
            <label htmlFor="primeira-mensagem" className="sr-only">Sua mensagem</label>
            <textarea id="primeira-mensagem" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.currentTarget.value)} placeholder="Apresente-se e diga por que quer conversar..." className="w-full resize-y rounded-md border border-[#D6DADC] px-3 py-2 text-xs outline-none focus:border-[#EF5948] focus:ring-2 focus:ring-[#EF5948]/10" />
            {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={outlineButton()}>Cancelar</button>
              <button type="submit" disabled={sending || !text.trim()} className={primaryButton()}>{sending ? "Enviando..." : "Enviar solicitação"}</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
