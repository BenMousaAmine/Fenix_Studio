"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

export interface PlayerHandle {
  seek(time: number): void;
}

type PlayerElement = HTMLElement & { currentTime: number };

let loading: Promise<void> | null = null;

function loadPlayer(): Promise<void> {
  if (customElements.get("hyperframes-player")) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/api/player";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("the HyperFrames player did not load"));
    document.head.appendChild(script);
  });
  return loading;
}

export function HfPlayer({ src, onTime, ref }: { src: string; onTime: (time: number) => void; ref?: Ref<PlayerHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const element = useRef<PlayerElement | null>(null);
  const timeRef = useRef(onTime);
  timeRef.current = onTime;

  useImperativeHandle(ref, () => ({
    seek: (time: number) => {
      if (element.current) element.current.currentTime = time;
    },
  }));

  useEffect(() => {
    let cancelled = false;
    let player: PlayerElement | null = null;
    const listener = (): void => {
      if (player) timeRef.current(player.currentTime);
    };
    void loadPlayer().then(() => {
      if (cancelled || !box.current) return;
      player = document.createElement("hyperframes-player") as PlayerElement;
      player.setAttribute("src", src);
      player.setAttribute("controls", "");
      player.style.width = "100%";
      player.style.height = "100%";
      player.style.display = "block";
      player.addEventListener("timeupdate", listener);
      box.current.replaceChildren(player);
      element.current = player;
    });
    return () => {
      cancelled = true;
      player?.removeEventListener("timeupdate", listener);
      player?.remove();
      element.current = null;
    };
  }, [src]);

  return <div ref={box} className="size-full" />;
}
