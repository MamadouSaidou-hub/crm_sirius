import { MessageCircle, Phone } from "lucide-react";
import { telUrl, whatsappUrl } from "@/lib/portfolio";

const LINK =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Call and WhatsApp shortcuts for a phone number; nothing when there is no usable number. */
export function ContactActions({ phone }: { phone: string | null }) {
  const tel = telUrl(phone);
  const wa = whatsappUrl(phone);
  if (!tel || !wa) return null;
  return (
    <span className="inline-flex items-center gap-0.5">
      <a href={tel} className={LINK} aria-label="Appeler" onClick={(e) => e.stopPropagation()}>
        <Phone className="h-4 w-4" />
      </a>
      <a
        href={wa}
        target="_blank"
        rel="noopener noreferrer"
        className={LINK}
        aria-label="Écrire sur WhatsApp"
        onClick={(e) => e.stopPropagation()}
      >
        <MessageCircle className="h-4 w-4" />
      </a>
    </span>
  );
}
