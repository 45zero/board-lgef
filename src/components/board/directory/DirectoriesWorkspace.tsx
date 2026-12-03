"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, BookUser, Plus } from "lucide-react";
import { createContactList, listContactLists } from "@/app/actions/registration";
import { DirectoryManager, type ContactList } from "@/components/board/directory/DirectoryManager";

/**
 * Gestion des annuaires (Cartographie → Annuaires) : liste des annuaires à gauche, création, et la
 * gestion complète de celui choisi (DirectoryManager). Les mêmes annuaires servent aux invitations
 * d'Inscriptions, à la carte, aux suggestions des mails et aux messages groupés de FIEF.
 */
export function DirectoriesWorkspace({ onListsChanged }: { onListsChanged?: () => void }) {
  const [lists, setLists] = useState<ContactList[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const refetch = async () => {
    setLists(await listContactLists());
    onListsChanged?.();
  };

  useEffect(() => {
    let alive = true;
    listContactLists().then((ls) => alive && setLists(ls));
    return () => {
      alive = false;
    };
  }, []);

  const create = async () => {
    if (!newName.trim()) return;
    const list = await createContactList(newName.trim());
    setNewName("");
    await refetch();
    setSelectedId(list.id);
  };

  const selected = lists?.find((l) => l.id === selectedId);
  const item = (active: boolean) =>
    `flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${active ? "bg-navy text-white" : "text-ink-2 hover:bg-hover"}`;

  return (
    <div className="flex h-full min-h-0">
      <aside className={`${selected ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-line bg-card md:w-64`}>
        <div className="flex items-center gap-1.5 px-3 pb-1 pt-3 text-[10px] font-mono uppercase tracking-[0.1em] text-ink-4">
          <BookUser size={11} /> Annuaires
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!lists && <p className="px-3 py-2 text-xs text-ink-4">Chargement…</p>}
          {lists?.length === 0 && <p className="px-3 py-2 text-[11px] text-ink-4">Aucun annuaire — créez-en un ci-dessous puis importez un fichier Excel.</p>}
          {lists?.map((l) => (
            <button key={l.id} onClick={() => setSelectedId(l.id)} className={item(l.id === selectedId)}>
              <span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span>
              <span className={l.id === selectedId ? "text-white/70" : "text-ink-4"}>{l.memberCount}</span>
            </button>
          ))}
          <div className="flex items-center gap-1 px-3 py-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create()}
              placeholder="Nouvel annuaire…"
              className="min-w-0 flex-1 rounded-btn border border-line px-2 py-1.5 text-xs outline-none"
            />
            <button onClick={create} title="Créer l'annuaire" className="shrink-0 text-ink-3 hover:text-ink">
              <Plus size={14} />
            </button>
          </div>
        </div>
      </aside>

      <main className={`${selected ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
        {selected ? (
          <>
            <button onClick={() => setSelectedId(null)} className="flex w-fit items-center gap-1.5 px-4 pt-3 text-xs font-semibold text-ink-3 hover:text-ink md:hidden">
              <ArrowLeft size={13} /> Retour
            </button>
            <div className="min-h-0 flex-1">
              <DirectoryManager
                key={selected.id}
                list={selected}
                onChanged={refetch}
                onDeleted={() => {
                  setSelectedId(null);
                  void refetch();
                }}
              />
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-ink-4">
            Choisis un annuaire pour gérer ses contacts : import / export Excel, fiches, sélection.
          </div>
        )}
      </main>
    </div>
  );
}
