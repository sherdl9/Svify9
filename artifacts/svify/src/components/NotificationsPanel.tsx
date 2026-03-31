import { useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Bell, Check, X, UserPlus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFriendRequests } from "@/hooks/useSocial";

interface Props {
  open: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLButtonElement>;
}

function Avatar({ url, name }: { url?: string; name: string }) {
  if (url) {
    return <img src={url} alt={name} className="w-10 h-10 rounded-full object-cover flex-shrink-0" />;
  }
  return (
    <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
      <span className="text-black font-bold text-sm">{name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

export default function NotificationsPanel({ open, onClose, anchorRef }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [, navigate] = useLocation();
  const { requests, loading, accept, reject } = useFriendRequests(open);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        anchorRef?.current && !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="absolute top-full right-0 mt-2 w-80 bg-[#282828] rounded-2xl shadow-2xl border border-white/10 z-[60] overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-foreground" />
          <h3 className="font-bold text-sm">Notifications</h3>
        </div>
        <button
          onClick={onClose}
          className="w-6 h-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-[400px] overflow-y-auto">
        {loading && requests.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && requests.length === 0 && (
          <div className="py-8 text-center">
            <Bell className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No new notifications</p>
          </div>
        )}

        {requests.length > 0 && (
          <div>
            <p className="px-4 pt-3 pb-1 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Friend Requests
            </p>
            {requests.map(req => (
              <div key={req.id} className="px-4 py-3 hover:bg-white/5 transition">
                <div className="flex items-center gap-3">
                  <Avatar url={req.requester?.avatarUrl} name={req.requester?.displayName || "?"} />
                  <div className="flex-1 min-w-0">
                    <button
                      onClick={() => { req.requester?.username && navigate(`/${encodeURIComponent(req.requester.username)}`); onClose(); }}
                      className="text-sm font-semibold truncate hover:underline text-left w-full"
                    >
                      {req.requester?.displayName || req.requester?.username}
                    </button>
                    <div className="flex items-center gap-1 mt-0.5">
                      <UserPlus className="w-3 h-3 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">Wants to be your friend</p>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 mt-2.5">
                  <button
                    onClick={() => accept(req.id)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-primary text-black text-xs font-bold rounded-full hover:scale-105 transition"
                  >
                    <Check className="w-3 h-3" /> Accept
                  </button>
                  <button
                    onClick={() => reject(req.id)}
                    className="flex-1 flex items-center justify-center gap-1 py-1.5 border border-white/20 text-muted-foreground text-xs font-semibold rounded-full hover:bg-white/10 hover:text-foreground transition"
                  >
                    <X className="w-3 h-3" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
