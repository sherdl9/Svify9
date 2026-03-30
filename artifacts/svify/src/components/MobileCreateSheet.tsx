import { useEffect, useRef } from "react";
import { Music2, Folder } from "lucide-react";
import { useMobileCreateStore } from "@/store/useMobileCreateStore";

export default function MobileCreateSheet() {
  const { sheetOpen, closeSheet, openNameScreen } = useMobileCreateStore();
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sheetOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => { document.body.style.overflow = ""; };
  }, [sheetOpen]);

  if (!sheetOpen) return null;

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Dim overlay */}
      <div
        ref={overlayRef}
        className="absolute inset-0 bg-black/70"
        onClick={closeSheet}
      />

      {/* Sheet */}
      <div className="absolute bottom-0 left-0 right-0 bg-[#121212] rounded-t-2xl pt-3 pb-10 shadow-2xl animate-in slide-in-from-bottom duration-300">
        {/* Drag handle */}
        <div className="w-9 h-1 bg-white/30 rounded-full mx-auto mb-6" />

        {/* Options */}
        <div className="px-4 flex flex-col gap-1">
          <button
            onClick={() => openNameScreen("playlist")}
            className="flex items-center gap-5 w-full py-4 px-2 rounded-xl hover:bg-white/5 active:bg-white/10 transition text-left"
          >
            <div className="w-14 h-14 bg-[#282828] rounded-full flex items-center justify-center flex-shrink-0">
              <Music2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">Playlist</p>
              <p className="text-sm text-muted-foreground mt-0.5">Create a playlist with songs or episodes</p>
            </div>
          </button>

          <button
            onClick={() => openNameScreen("folder")}
            className="flex items-center gap-5 w-full py-4 px-2 rounded-xl hover:bg-white/5 active:bg-white/10 transition text-left"
          >
            <div className="w-14 h-14 bg-[#282828] rounded-full flex items-center justify-center flex-shrink-0">
              <Folder className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">Folder</p>
              <p className="text-sm text-muted-foreground mt-0.5">Organize your playlists into folders</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
