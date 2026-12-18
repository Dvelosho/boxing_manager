import { useEffect, useState, type FormEvent } from "react";
import {
  sendLobbyChat,
  subscribeLobbyChat,
  type LobbyChatMessage,
} from "../../lib/lobbyChat";
import { Button } from "../common/Button";

type Props = {
  lobbyId: string;
  uid: string;
  name: string;
};

export function LobbyChatPanel({ lobbyId, uid, name }: Props) {
  const [messages, setMessages] = useState<LobbyChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeLobbyChat(lobbyId, setMessages);
  }, [lobbyId]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await sendLobbyChat({ lobbyId, uid, name, text });
      setText("");
    } catch {
      setError("No se pudo enviar el mensaje.");
    }
  }

  return (
    <div
      className="flex min-h-[220px] flex-col rounded-md border border-white/10 bg-black/20"
      data-testid="lobby-chat"
    >
      <p className="border-b border-white/10 px-3 py-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
        Chat de peleadores
      </p>
      <ul className="flex max-h-56 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2 text-sm">
        {messages.length === 0 && (
          <li className="text-xs text-[var(--color-muted)]">Nadie escribió todavía.</li>
        )}
        {messages.map((m) => (
          <li key={m.id}>
            <span className="font-semibold text-brand-light">{m.name}: </span>
            {m.text}
          </li>
        ))}
      </ul>
      <form className="flex gap-2 border-t border-white/10 p-2" onSubmit={(e) => void onSend(e)}>
        <input
          className="min-h-touch flex-1 rounded-md border border-white/15 bg-black/30 px-2 text-sm"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe un mensaje"
          data-testid="lobby-chat-input"
        />
        <Button type="submit" className="!min-h-touch text-xs" data-testid="lobby-chat-send">
          Enviar
        </Button>
      </form>
      {error && <p className="px-3 pb-2 text-xs text-red-300">{error}</p>}
    </div>
  );
}
