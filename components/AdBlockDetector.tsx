// components/AdBlockDetector.tsx
// Pop-up shown to non-subscribers when ads look blocked. Detection can be wrong
// (e.g. Edge's Tracking prevention, privacy browsers), so it never blocks the
// tool: visitors can close it and keep working. Closed once per browser session.
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import type { ToolState } from "../src/store";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export type adBlockerContentType = {
  title: string;
  description: string;
  reloadPage: string;
  upgradeToPremium: string;
};

type Extra = {
  close: string;
  continueAnyway: string;
  notBlocking: string;
  otherBrowser: string;
  edgeTitle: string;
  edgeIntro: string;
  edgeSteps: string[];
};

const EXTRA: Record<string, Extra> = {
  en: {
    close: "Close",
    continueAnyway: "Continue anyway",
    notBlocking: "Not using an ad blocker?",
    otherBrowser:
      "Some browsers and privacy settings block ads by default. Try another browser, or allow ads for this site.",
    edgeTitle: "Using Microsoft Edge?",
    edgeIntro:
      "Edge's Tracking prevention can block ads even without an ad blocker. To turn it off for this site:",
    edgeSteps: [
      "Click the lock icon {lock} in the address bar.",
      "Turn off “Tracking prevention for this site”.",
      "Reload this page.",
    ],
  },
  ar: {
    close: "إغلاق",
    continueAnyway: "المتابعة على أي حال",
    notBlocking: "لا تستخدم مانع إعلانات؟",
    otherBrowser:
      "بعض المتصفحات وإعدادات الخصوصية تحظر الإعلانات افتراضيًا. جرّب متصفحًا آخر، أو اسمح بالإعلانات لهذا الموقع.",
    edgeTitle: "هل تستخدم Microsoft Edge؟",
    edgeIntro:
      "قد تحظر ميزة منع التتبع في Edge الإعلانات حتى بدون مانع إعلانات. لإيقافها لهذا الموقع:",
    edgeSteps: [
      "انقر على أيقونة القفل {lock} في شريط العنوان.",
      "أوقف «منع التتبع لهذا الموقع».",
      "أعد تحميل هذه الصفحة.",
    ],
  },
  es: {
    close: "Cerrar",
    continueAnyway: "Continuar de todos modos",
    notBlocking: "¿No usas un bloqueador de anuncios?",
    otherBrowser:
      "Algunos navegadores y ajustes de privacidad bloquean los anuncios por defecto. Prueba otro navegador o permite los anuncios en este sitio.",
    edgeTitle: "¿Usas Microsoft Edge?",
    edgeIntro:
      "La prevención de seguimiento de Edge puede bloquear anuncios aunque no uses un bloqueador. Para desactivarla en este sitio:",
    edgeSteps: [
      "Haz clic en el icono del candado {lock} en la barra de direcciones.",
      "Desactiva «Prevención de seguimiento para este sitio».",
      "Vuelve a cargar esta página.",
    ],
  },
  fr: {
    close: "Fermer",
    continueAnyway: "Continuer quand même",
    notBlocking: "Vous n'utilisez pas de bloqueur de publicités ?",
    otherBrowser:
      "Certains navigateurs et réglages de confidentialité bloquent les publicités par défaut. Essayez un autre navigateur ou autorisez les publicités sur ce site.",
    edgeTitle: "Vous utilisez Microsoft Edge ?",
    edgeIntro:
      "La prévention du suivi d'Edge peut bloquer les publicités même sans bloqueur. Pour la désactiver sur ce site :",
    edgeSteps: [
      "Cliquez sur l'icône de cadenas {lock} dans la barre d'adresse.",
      "Désactivez « Prévention du suivi pour ce site ».",
      "Rechargez cette page.",
    ],
  },
  hi: {
    close: "बंद करें",
    continueAnyway: "फिर भी जारी रखें",
    notBlocking: "ऐड ब्लॉकर का उपयोग नहीं कर रहे?",
    otherBrowser:
      "कुछ ब्राउज़र और प्राइवेसी सेटिंग्स डिफ़ॉल्ट रूप से विज्ञापन ब्लॉक करती हैं। कोई दूसरा ब्राउज़र आज़माएँ, या इस साइट के लिए विज्ञापनों की अनुमति दें।",
    edgeTitle: "Microsoft Edge का उपयोग कर रहे हैं?",
    edgeIntro:
      "Edge का ट्रैकिंग प्रिवेंशन ऐड ब्लॉकर के बिना भी विज्ञापन ब्लॉक कर सकता है। इस साइट के लिए इसे बंद करने के लिए:",
    edgeSteps: [
      "एड्रेस बार में ताले के आइकन {lock} पर क्लिक करें।",
      "“इस साइट के लिए ट्रैकिंग प्रिवेंशन” बंद करें।",
      "यह पेज फिर से लोड करें।",
    ],
  },
  zh: {
    close: "关闭",
    continueAnyway: "仍然继续",
    notBlocking: "没有使用广告拦截器？",
    otherBrowser:
      "某些浏览器和隐私设置会默认拦截广告。请尝试其他浏览器，或允许本网站显示广告。",
    edgeTitle: "正在使用 Microsoft Edge？",
    edgeIntro: "即使没有广告拦截器，Edge 的跟踪防护也可能拦截广告。要为本网站关闭它：",
    edgeSteps: [
      "点击地址栏中的锁形图标 {lock}。",
      "关闭“此网站的跟踪防护”。",
      "重新加载此页面。",
    ],
  },
};

const DISMISS_KEY = "adblock-popup-closed";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function detectAdBlock(): Promise<boolean> {
  await wait(2000); // give AdSense time to load

  // 1. the AdSense script never ran
  if (typeof window.adsbygoogle === "undefined") return true;

  // 2. the script URL is blocked at the network level
  try {
    await fetch(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js",
      { method: "HEAD", mode: "no-cors", cache: "no-store" },
    );
  } catch {
    return true;
  }

  // 3. cosmetic filters hide ad-looking elements
  try {
    const bait = document.createElement("div");
    bait.className = "ad ads adsbox doubleclick ad-placement carbon-ads";
    bait.style.cssText =
      "position:absolute!important;left:-999px!important;width:1px!important;height:1px!important;";
    document.body.appendChild(bait);
    await wait(100);
    const hidden =
      bait.offsetHeight === 0 ||
      bait.offsetWidth === 0 ||
      !bait.offsetParent ||
      getComputedStyle(bait).display === "none";
    bait.remove();
    return hidden;
  } catch {
    return true;
  }
}

const Svg = ({ d, className }: { d: string[]; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {d.map((p) => (
      <path key={p} d={p} />
    ))}
  </svg>
);

// Lucide icon paths (ISC licence)
const ICON = {
  shieldOff: [
    "m2 2 20 20",
    "M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.9-3.71",
    "M9.309 3.652A12.252 12.252 0 0 0 11.24 2.28a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1v7a9.784 9.784 0 0 1-.08 1.264",
  ],
  x: ["M18 6 6 18", "m6 6 12 12"],
  info: ["M12 16v-4", "M12 8h.01", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"],
  lock: ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2"],
  refresh: [
    "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8",
    "M21 3v5h-5",
    "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16",
    "M8 16H3v5",
  ],
  crown: [
    "M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z",
    "M5 21h14",
  ],
};

export default function AdBlockDetector({
  content,
  lang,
}: {
  content: adBlockerContentType;
  lang: string;
}) {
  const [open, setOpen] = useState(false);
  const [isEdge, setIsEdge] = useState(false);
  const primaryRef = useRef<HTMLAnchorElement>(null);
  const subscriptionStatus = useSelector(
    (state: { tool: ToolState }) => state.tool.subscriptionStatus,
  );
  const t = EXTRA[lang] ?? EXTRA.en;
  const pricingUrl = lang ? `/${lang}/pricing` : "/pricing";

  useEffect(() => {
    // wait for the subscription check; subscribers see no ads
    if (subscriptionStatus === null || subscriptionStatus) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {}
    let cancelled = false;
    detectAdBlock().then((blocked) => {
      if (cancelled || !blocked) return;
      setIsEdge(/\bEdg\//.test(navigator.userAgent));
      setOpen(true);
    });
    return () => {
      cancelled = true;
    };
  }, [subscriptionStatus]);

  const close = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-9999 flex items-center justify-center bg-gray-900/50 p-4"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="adblock-title"
        aria-describedby="adblock-desc"
        className="relative w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl text-start"
      >
        <button
          type="button"
          onClick={close}
          aria-label={t.close}
          className="absolute top-3 inset-e-3 rounded-full p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        >
          <Svg d={ICON.x} className="h-5 w-5" />
        </button>

        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Svg d={ICON.shieldOff} className="h-6 w-6" />
        </div>

        <p id="adblock-title" className="mb-1! pe-8 text-lg font-semibold text-gray-900">
          {content.title}
        </p>
        <p id="adblock-desc" className="mb-0! text-sm leading-6 text-gray-600">
          {content.description}
        </p>

        <div className="mt-4 flex gap-3 rounded-xl bg-gray-50 p-3 text-sm text-gray-700">
          <Svg d={ICON.info} className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
          <div>
            <p className="mb-0! font-medium text-gray-900">{t.notBlocking}</p>
            <p className="mb-0! mt-0.5 leading-6">{t.otherBrowser}</p>
          </div>
        </div>

        {isEdge && (
          <div className="mt-3 flex gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-gray-700">
            <Svg d={ICON.lock} className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <div>
              <p className="mb-0! font-medium text-gray-900">{t.edgeTitle}</p>
              <p className="mb-0! mt-0.5 leading-6">{t.edgeIntro}</p>
              <ol className="mb-0! mt-1 list-decimal space-y-0.5 ps-5 leading-6">
                {t.edgeSteps.map((s) => (
                  <li key={s}>
                    {s.split("{lock}").map((part, i) =>
                      i === 0 ? (
                        part
                      ) : (
                        <span key={i}>
                          <Svg d={ICON.lock} className="inline-block h-3.5 w-3.5 align-[-2px] text-gray-900" />
                          {part}
                        </span>
                      ),
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <a
            ref={primaryRef}
            href={pricingUrl}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white! no-underline! transition-colors hover:bg-gray-800"
          >
            <Svg d={ICON.crown} className="h-4 w-4" />
            {content.upgradeToPremium}
          </a>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            <Svg d={ICON.refresh} className="h-4 w-4" />
            {content.reloadPage}
          </button>
          <button
            type="button"
            onClick={close}
            className="w-full py-1.5 text-sm font-medium text-gray-500 underline-offset-2 transition-colors hover:text-gray-800 hover:underline"
          >
            {t.continueAnyway}
          </button>
        </div>
      </div>
    </div>
  );
}
