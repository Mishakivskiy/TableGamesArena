"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { SignOutLink } from "@/platform/auth/SignOutButton";
import { BrandMark } from "@/shared/components/BrandMark";
import { LanguageSwitcher, useT } from "@/shared/i18n";

type SiteHeaderClientProps = {
  signedIn: boolean;
  avatar: string;
  name: string;
};

export function SiteHeaderClient({
  signedIn,
  avatar,
  name,
}: SiteHeaderClientProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    document.body.classList.toggle("nav-drawer-open", open);
    return () => document.body.classList.remove("nav-drawer-open");
  }, [open]);

  const close = () => setOpen(false);

  const links = (
    <>
      <LanguageSwitcher />
      {signedIn ? (
        <>
          <Link href="/lobby" onClick={close}>
            {t("nav.lobby")}
          </Link>
          <Link href="/profile" className="nav-profile" onClick={close}>
            <span aria-hidden>{avatar}</span>
            <span>{name}</span>
          </Link>
          <SignOutLink />
        </>
      ) : (
        <Link href="/login" onClick={close}>
          {t("nav.login")}
        </Link>
      )}
    </>
  );

  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand" onClick={close}>
          <BrandMark size={26} />
          <span>{t("brand")}</span>
        </Link>

        <nav className="nav nav-desktop" aria-label={t("nav.menu")}>
          {links}
        </nav>

        <button
          type="button"
          className="nav-burger"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="nav-burger-lines" aria-hidden>
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>

      {open && (
        <button
          type="button"
          className="nav-drawer-backdrop"
          aria-label={t("nav.closeMenu")}
          onClick={close}
        />
      )}

      <div
        id={menuId}
        className={open ? "nav-drawer is-open" : "nav-drawer"}
        hidden={!open}
      >
        <nav className="nav nav-drawer-links" aria-label={t("nav.menu")}>
          {links}
        </nav>
      </div>
    </header>
  );
}
