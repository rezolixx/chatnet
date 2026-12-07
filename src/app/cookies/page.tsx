import type { Metadata } from "next";
import { LegalNotice } from "@/components/legal/LegalNotice";

export const metadata: Metadata = { title: "Cookies", description: "Informations sur les cookies et préférences du site Chatnet.", alternates: { canonical: "/cookies" }, robots: { index: false, follow: true } };

export default function CookiesPage() {
  return <LegalNotice title="Cookies et préférences">
    <h2>Préférence d’affichage</h2>
    <p>Le thème choisi est gardé dans le stockage local du navigateur.</p>
    <h2>Publicité sur le blog</h2>
    <p>Si des annonces AdSense sont activées sur le blog, leur chargement attend votre accord. Le gestionnaire de consentement permet de consulter et de modifier vos choix, y compris après avoir donné votre accord.</p>
  </LegalNotice>;
}
