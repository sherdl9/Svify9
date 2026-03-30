import { useEffect, useRef } from "react";
import { Monitor, Smartphone, Tablet, Wifi, Loader2 } from "lucide-react";
import { useDeviceManager, type Device } from "@/hooks/useDeviceManager";

interface Props {
  onClose: () => void;
  side?: "left" | "right";
  triggerRef?: React.RefObject<HTMLElement | null>;
}

function DeviceIcon({ type, active }: { type: Device["type"]; active?: boolean }) {
  const cls = `w-5 h-5 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`;
  if (type === "phone") return <Smartphone className={cls} />;
  if (type === "tablet") return <Tablet className={cls} />;
  return <Monitor className={cls} />;
}

function SoundBars() {
  return (
    <div className="flex gap-0.5 items-end h-4 flex-shrink-0">
      {[3, 5, 4, 6, 3].map((h, i) => (
        <div
          key={i}
          className="w-0.5 bg-primary rounded-full animate-pulse"
          style={{ height: `${h * 3}px`, animationDelay: `${i * 100}ms` }}
        />
      ))}
    </div>
  );
}

export default function DevicePickerPopover({ onClose, side = "right", triggerRef }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { thisDevice, otherDevices, transferTo, pingDevices } = useDeviceManager();

  useEffect(() => {
    pingDevices();
  }, [pingDevices]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      const insidePopover = ref.current?.contains(target);
      const insideTrigger = triggerRef?.current?.contains(target);
      if (!insidePopover && !insideTrigger) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose, triggerRef]);

  const sideClass = side === "left" ? "left-0" : "right-0";

  const allDevices = [thisDevice, ...otherDevices];

  return (
    <div
      ref={ref}
      className={`absolute bottom-full mb-2 ${sideClass} w-[300px] bg-[#282828] rounded-2xl shadow-2xl border border-white/10 overflow-hidden z-50`}
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2 mb-1">
          <Wifi className="w-3 h-3 text-primary" />
          <p className="text-xs font-bold text-primary uppercase tracking-widest">
            {otherDevices.length > 0 ? "Devices found" : "Listening here"}
          </p>
        </div>
        <p className="text-base font-bold text-foreground">Connect to a device</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Open Svify on any device or browser tab to see it here.
        </p>
      </div>

      {/* Device list */}
      <div className="py-2">
        {allDevices.map(device => (
          <button
            key={device.id}
            onClick={() => {
              if (!device.isThisDevice) {
                transferTo(device.id);
                onClose();
              }
            }}
            disabled={device.isThisDevice}
            className={`w-full flex items-center gap-4 px-5 py-3.5 transition text-left
              ${device.isThisDevice
                ? "opacity-100 cursor-default"
                : "hover:bg-white/10 cursor-pointer"
              }`}
          >
            <DeviceIcon type={device.type} active={device.isThisDevice} />
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold truncate ${device.isThisDevice ? "text-primary" : "text-foreground"}`}>
                {device.name}
              </p>
              <p className={`text-xs truncate ${device.isThisDevice ? "text-primary/80" : "text-muted-foreground"}`}>
                {device.isThisDevice ? "Listening here" : "Click to transfer playback"}
              </p>
            </div>
            {device.isThisDevice && <SoundBars />}
          </button>
        ))}

        {otherDevices.length === 0 && (
          <div className="px-5 py-3 flex items-center gap-3 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            <p className="text-xs">Looking for other open tabs…</p>
          </div>
        )}
      </div>
    </div>
  );
}
