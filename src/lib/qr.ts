import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** QR en data URL PNG, généré en haute définition pour l'impression 300 DPI. */
export function qrDataUrl(text: string, size = 600): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: size,
    color: { dark: "#123466", light: "#FFFFFF" },
  });
}

/** QR d'un texte, recalculé quand le texte change ; null tant qu'il n'est pas prêt. */
export function useQrCode(text: string | null | undefined): string | null {
  const [state, setState] = useState<{ text: string; url: string } | null>(null);
  useEffect(() => {
    if (!text) return;
    let alive = true;
    qrDataUrl(text)
      .then((url) => alive && setState({ text, url }))
      .catch(() => alive && setState(null));
    return () => {
      alive = false;
    };
  }, [text]);
  return text && state?.text === text ? state.url : null;
}
