import { useEffect, useRef, useState } from "react";
import {
  FiSend,
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiCopy,
  FiCheck,
} from "react-icons/fi";
import { FaGithub, FaLinkedin, FaWhatsapp } from "react-icons/fa6";
import { usePreferences } from "../context/usePreferences";
import { parseApiJson } from "../lib/httpJson";
import {
  insertContactMessageToSupabase,
  markContactMessageDeliveredInSupabase,
} from "../lib/messageRepository";
import contactWavesImg from "../assets/images/contact_purple_waves_1796223413804.jpg";

const RECIPIENT_EMAIL = "lamoudiisra@gmail.com";
const WHATSAPP_NUMBER = "213782296065";
const WHATSAPP_HREF = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi Isra, I visited your portfolio and would like to get in touch."
)}`;

const initialForm = {
  name: "",
  email: "",
  subject: "",
  message: "",
  website: "",
};

const contactLinks = [
  {
    label: "WhatsApp",
    href: WHATSAPP_HREF,
    icon: FaWhatsapp,
    external: true,
  },
  {
    label: "GitHub",
    href: "https://github.com/isouu",
    icon: FaGithub,
    external: true,
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/lamoudi-isra-109294296?utm_source=share_via&utm_content=profile&utm_medium=member_android",
    icon: FaLinkedin,
    external: true,
  },
];

export default function Contact() {
  const { t } = usePreferences();
  const [formData, setFormData] = useState(initialForm);
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState("idle"); // "idle" | "sent"
  const [errorMessage, setErrorMessage] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [copyState, setCopyState] = useState("idle"); // "idle" | "copied" | "error"
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyEmail() {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    let copied = false;
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(RECIPIENT_EMAIL);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied && typeof document !== "undefined") {
      try {
        const helper = document.createElement("textarea");
        helper.value = RECIPIENT_EMAIL;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand("copy");
        document.body.removeChild(helper);
      } catch {
        copied = false;
      }
    }

    setCopyState(copied ? "copied" : "error");
    copyTimerRef.current = setTimeout(() => {
      setCopyState("idle");
      copyTimerRef.current = null;
    }, 2600);
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errorMessage) {
      setErrorMessage("");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSending(true);
    setErrorMessage("");

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();
    const trimmedSubject = formData.subject.trim();
    const trimmedMessage = formData.message.trim();

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
          website: formData.website,
        }),
      });

      const parsed = await parseApiJson(response, t.contact.defaultError);
      if (!parsed.ok) {
        throw new Error(parsed.error || t.contact.defaultError);
      }

      const result = parsed.data;
      if (!response.ok || result.ok !== true) {
        const statusInfo = response.statusText
          ? `HTTP ${response.status} ${response.statusText}`
          : `HTTP ${response.status}`;
        const serverError =
          typeof result.error === "string" && result.error.trim()
            ? result.error.trim()
            : import.meta.env.DEV
              ? `${t.contact.defaultError} (${statusInfo})`
              : t.contact.defaultError;
        throw new Error(serverError);
      }

      let emailDelivered = Boolean(result.delivered);
      let emailDeliveryMethod = result.deliveryMethod || "none";

      if (!result.delivered && result.emailJsConfig) {
        const { serviceId, templateId, publicKey, toEmail } =
          result.emailJsConfig;
        try {
          const emailJsRes = await fetch(
            "https://api.emailjs.com/api/v1.0/email/send",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                service_id: serviceId,
                template_id: templateId,
                user_id: publicKey,
                template_params: {
                  name: trimmedName,
                  from_name: trimmedName,
                  email: trimmedEmail,
                  from_email: trimmedEmail,
                  reply_to: trimmedEmail,
                  subject: trimmedSubject,
                  title: trimmedSubject,
                  message: trimmedMessage,
                  to_email: toEmail,
                },
              }),
            }
          );

          if (emailJsRes.ok) {
            emailDelivered = true;
            emailDeliveryMethod = "EmailJS";
            if (result.id) {
              void fetch(
                `/api/contact/messages/${encodeURIComponent(result.id)}`,
                {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    delivered: true,
                    deliveryMethod: "EmailJS",
                  }),
                }
              ).catch(() => {});
              void markContactMessageDeliveredInSupabase(result.id, "EmailJS");
            }
          } else {
            const emailJsError = await emailJsRes.text().catch(() => "");
            console.warn(
              "EmailJS browser delivery warning (message safely saved to inbox):",
              emailJsRes.status,
              emailJsError
            );
          }
        } catch (emailJsErr) {
          console.warn(
            "EmailJS browser network warning (message safely saved to inbox):",
            emailJsErr
          );
        }
      }

      if (!result.savedToSupabase) {
        void insertContactMessageToSupabase({
          id: result.id,
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
          delivered: emailDelivered,
          deliveryMethod: emailDeliveryMethod,
        });
      }

      setSubmittedName(trimmedName || "there");
      setStatus("sent");
    } catch (error) {
      console.error("Contact form submission failed:", error);
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : t.contact.defaultError
      );
    } finally {
      setIsSending(false);
    }
  }

  function handleReset() {
    setFormData(initialForm);
    setStatus("idle");
    setErrorMessage("");
  }

  const mailtoHref = `mailto:${RECIPIENT_EMAIL}?subject=${encodeURIComponent(
    formData.subject || "Portfolio Inquiry"
  )}&body=${encodeURIComponent(
    `Hi Isra,\n\n${formData.message}\n\nFrom: ${formData.name} (${formData.email})`
  )}`;

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="relative isolate overflow-hidden px-5 py-24 md:py-32 bg-[var(--bg-black-plum)]"
    >
      {/* Atmospheric gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20"
        style={{ background: "var(--contact-fallback-bg)" }}
      />

      {/* Abstract flowing 3D purple shapes backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <img
          src={contactWavesImg}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-70 scale-105"
        />
        <div
          className="absolute inset-0"
          style={{ background: "var(--contact-backdrop-scrim)" }}
        />
      </div>

      {/* Main glassmorphic container */}
      <div className="mx-auto max-w-3xl">
        <div className="relative overflow-hidden rounded-[24px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card-strong)] p-6 sm:p-10 md:p-12 backdrop-blur-[24px] shadow-[var(--shadow-card)]">
          {/* Subtle top specular glass rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[var(--glow-pale-lavender)]/45 to-transparent"
          />

          {/* Soft ambient corner glow inside the glass */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, var(--glow-soft-violet), transparent 70%)",
            }}
          />

          {/* Header */}
          <div className="relative flex flex-col gap-3 text-center sm:text-start">
            <p className="text-xs font-semibold tracking-[0.24em] text-[color:var(--glow-pale-lavender)]">
              {t.contact.eyebrow}
            </p>
            <h2
              id="contact-heading"
              className="text-3xl sm:text-4xl font-semibold tracking-tight bg-[image:var(--gradient-text)] bg-clip-text text-transparent [text-wrap:balance]"
            >
              {t.contact.title}
            </h2>
            <p className="max-w-xl text-[15px] sm:text-base leading-relaxed text-[color:var(--text-soft-silver)]">
              {t.contact.subtitle}
            </p>
            <p className="inline-flex items-center justify-center sm:justify-start gap-2 text-sm text-[color:var(--glow-pale-lavender)]">
              <FiClock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.contact.responseTime}</span>
            </p>
          </div>

          {/* Contact Form or Sent Confirmation */}
          {status === "sent" ? (
            <div
              role="status"
              aria-live="polite"
              className="relative mx-auto mt-8 flex max-w-lg flex-col items-center justify-center rounded-[18px] border border-[color:var(--border-glass)]/55 bg-[var(--surface-card)] p-8 sm:p-10 text-center shadow-[var(--shadow-card)]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/45 bg-emerald-950/60 text-emerald-300">
                <FiCheckCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-semibold text-[color:var(--text-pure-white)]">
                {t.contact.successTitle}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[color:var(--text-soft-silver)]">
                {t.contact.successBodyPrefix}{" "}
                <span className="font-medium text-[color:var(--text-pure-white)]">
                  {submittedName}
                </span>
                . {t.contact.successBodySuffix}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-control)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-silver-white)] transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] whitespace-nowrap shrink-0"
                >
                  {t.contact.sendAnother}
                </button>
                <a
                  href={WHATSAPP_HREF}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/60 bg-[var(--surface-control)] px-5 py-2.5 text-sm font-medium text-[color:var(--text-silver-white)] transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] whitespace-nowrap shrink-0"
                >
                  <FaWhatsapp
                    className="h-4 w-4 text-[color:var(--glow-pale-lavender)]"
                    aria-hidden="true"
                  />
                  {t.contact.whatsappAction}
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="relative mt-8 flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="contact-name"
                    className="text-sm font-medium text-[color:var(--text-silver-white)]"
                  >
                    {t.contact.nameLabel}
                  </label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder={t.contact.namePlaceholder}
                    className="min-h-[46px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/65 bg-[var(--surface-input)] px-4 py-3 text-[15px] text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)]/70 transition-all duration-200 hover:border-[color:var(--glow-smoky-lavender)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none focus:ring-2 focus:ring-[color:var(--glow-soft-violet)]/25"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="contact-email"
                    className="text-sm font-medium text-[color:var(--text-silver-white)]"
                  >
                    {t.contact.emailLabel}
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    required
                    maxLength={200}
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder={t.contact.emailPlaceholder}
                    className="min-h-[46px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/65 bg-[var(--surface-input)] px-4 py-3 text-[15px] text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)]/70 transition-all duration-200 hover:border-[color:var(--glow-smoky-lavender)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none focus:ring-2 focus:ring-[color:var(--glow-soft-violet)]/25"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="contact-subject"
                  className="text-sm font-medium text-[color:var(--text-silver-white)]"
                >
                  {t.contact.subjectLabel}
                </label>
                <input
                  id="contact-subject"
                  name="subject"
                  type="text"
                  required
                  maxLength={200}
                  value={formData.subject}
                  onChange={handleChange}
                  placeholder={t.contact.subjectPlaceholder}
                  className="min-h-[46px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/65 bg-[var(--surface-input)] px-4 py-3 text-[15px] text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)]/70 transition-all duration-200 hover:border-[color:var(--glow-smoky-lavender)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none focus:ring-2 focus:ring-[color:var(--glow-soft-violet)]/25"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="contact-message"
                  className="text-sm font-medium text-[color:var(--text-silver-white)]"
                >
                  {t.contact.messageLabel}
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  required
                  maxLength={5000}
                  value={formData.message}
                  onChange={handleChange}
                  placeholder={t.contact.messagePlaceholder}
                  className="w-full resize-y min-h-[140px] rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/65 bg-[var(--surface-input)] px-4 py-3 text-[15px] leading-relaxed text-[color:var(--text-silver-white)] placeholder:text-[color:var(--text-muted-silver)]/70 transition-all duration-200 hover:border-[color:var(--glow-smoky-lavender)] focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none focus:ring-2 focus:ring-[color:var(--glow-soft-violet)]/25"
                />
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
              >
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  name="website"
                  type="text"
                  tabIndex="-1"
                  autoComplete="off"
                  value={formData.website}
                  onChange={handleChange}
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-[var(--radius-button)] border border-rose-400/40 bg-rose-950/35 px-4 py-3 text-sm text-rose-200"
                >
                  <div className="flex items-center gap-2">
                    <FiAlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <a
                      href={WHATSAPP_HREF}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4 text-[color:var(--glow-pale-lavender)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap"
                    >
                      WhatsApp
                    </a>
                    <a
                      href={mailtoHref}
                      className="underline underline-offset-4 text-[color:var(--text-pure-white)] whitespace-nowrap"
                    >
                      {t.contact.openEmailApp}
                    </a>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSending}
                className="mt-1 inline-flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-[var(--radius-button)] bg-[image:var(--gradient-primary)] px-6 py-3.5 text-base font-medium text-[color:var(--text-on-accent)] shadow-[0_10px_32px_-6px_rgba(105,52,162,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_40px_-4px_rgba(105,52,162,0.75)] active:translate-y-0 disabled:opacity-65 disabled:cursor-not-allowed disabled:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-pale-lavender)] whitespace-nowrap shrink-0"
              >
                <FiSend className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                {isSending ? t.contact.sendingButton : t.contact.sendButton}
              </button>
            </form>
          )}

          {/* Direct social, WhatsApp & email copy icon */}
          <div className="relative mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[color:var(--border-glass)]/35 pt-6">
            <div className="flex flex-col gap-1 text-center sm:text-start">
              <span className="text-xs text-[color:var(--text-muted-silver)]">
                {t.contact.directChannels}
              </span>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <a
                  href={mailtoHref}
                  className="text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] transition-colors hover:text-[color:var(--glow-pale-lavender)]"
                >
                  {RECIPIENT_EMAIL}
                </a>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  aria-label={
                    copyState === "copied"
                      ? t.contact.emailCopied
                      : `${t.contact.copyEmail}: ${RECIPIENT_EMAIL}`
                  }
                  title={
                    copyState === "copied"
                      ? t.contact.emailCopied
                      : copyState === "error"
                        ? t.contact.copyEmailFailed
                        : t.contact.copyEmail
                  }
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] ${
                    copyState === "copied"
                      ? "border-emerald-400/55 bg-emerald-950/45 text-emerald-300"
                      : copyState === "error"
                        ? "border-rose-400/55 bg-rose-950/45 text-rose-300"
                        : "border-[color:var(--border-glass)]/45 bg-[var(--surface-control)] text-[color:var(--glow-pale-lavender)] hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)]"
                  }`}
                >
                  {copyState === "copied" ? (
                    <FiCheck className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <FiCopy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {copyState === "copied" && (
                  <span className="text-xs font-medium text-emerald-300">
                    {t.contact.emailCopied}
                  </span>
                )}
                {copyState === "error" && (
                  <span className="text-xs font-medium text-rose-300">
                    {t.contact.copyEmailFailed}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 sm:gap-3">
              {contactLinks.map(({ label, href, icon: Icon, external }) => (
                <a
                  key={label}
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="group inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-button)] border border-[color:var(--border-glass)]/45 bg-[var(--surface-control)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[color:var(--text-silver-white)] transition-colors duration-200 hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow-soft-violet)] whitespace-nowrap shrink-0"
                >
                  <Icon
                    className="h-4 w-4 text-[color:var(--glow-pale-lavender)] transition-transform duration-200 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          </div>
          <span className="sr-only" aria-live="polite">
            {copyState === "copied"
              ? `${t.contact.emailCopied} (${RECIPIENT_EMAIL})`
              : copyState === "error"
                ? t.contact.copyEmailFailed
                : ""}
          </span>
        </div>
      </div>
    </section>
  );
}
